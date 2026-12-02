import ExcelJS, { type Cell, type Row } from "exceljs";

export interface MonthlyAttendance {
  empcloud_user_id: number;
  emp_code: string | null;
  first_name: string | null;
  last_name: string | null;
  total_days: number | string;
  present_days: number | string;
  absent_days: number | string;
  lop_days: number | string;
  overtime_hours: number | string;
  isPayrollOverride?: boolean;
}

export interface AttendanceOverrideRecord {
  employeeId: number;
  employeeCode: string;
  fullName: string;
  totalDays: number;
  presentDays: number;
  absentDays: number;
  lopDays: number;
}

const requiredHeaders = [
  "Year",
  "Month",
  "Employee ID",
  "Employee Code",
  "Full Name",
  "Working Days",
  "Present Days",
  "Absent Days",
  "LOP Days",
] as const;

type Header = (typeof requiredHeaders)[number];

export async function createAttendanceWorkbook(
  rows: MonthlyAttendance[],
  month: number,
  year: number,
): Promise<ArrayBuffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Attendance", { views: [{ state: "frozen", ySplit: 1 }] });
  const widths = [9, 9, 16, 24, 32, 16, 16, 16, 14, 28];
  sheet.columns = [...requiredHeaders, "Overtime Hours (reference)"].map((header, index) => ({
    header,
    width: widths[index],
  }));
  sheet.getRow(1).font = { bold: true };
  sheet.getColumn(4).numFmt = "@";
  for (const row of rows) {
    sheet.addRow([
      year,
      month,
      row.empcloud_user_id,
      row.emp_code ?? "",
      [row.first_name, row.last_name].filter(Boolean).join(" ").trim(),
      Number(row.total_days),
      Number(row.present_days),
      Number(row.absent_days),
      Number(row.lop_days),
      Number(row.overtime_hours),
    ]);
  }
  // ExcelJS returns a Buffer in both Node and the browser. Copy just its bytes.
  return new Uint8Array(await workbook.xlsx.writeBuffer()).buffer;
}

function employeeText(cell: Cell, rowNumber: number, header: Header): string {
  const value = cell.value;
  if (value == null) return "";
  if (typeof value === "number" || typeof value === "string") return String(value).trim();
  if (typeof value === "object" && "richText" in value) {
    return value.richText
      .map((run) => run.text)
      .join("")
      .trim();
  }
  throw new Error(`Row ${rowNumber} needs text for ${header}.`);
}

function numericCell(cell: Cell, rowNumber: number, header: Header): number {
  // Excel saves the calculated result alongside a formula. Reading cell.result
  // directly also retains zero when ExcelJS omits it from cell.value.
  const value = cell.type === ExcelJS.ValueType.Formula ? cell.result : cell.value;
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return value;
  if (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value.trim())) {
    const number = Number(value.trim());
    if (Number.isFinite(number)) return number;
  }
  throw new Error(`Row ${rowNumber} needs a number for ${header}.`);
}

function readHeaders(row: Row) {
  const columns = new Map<Header, number>();
  for (const header of requiredHeaders) {
    row.eachCell((cell, column) => {
      if (typeof cell.value !== "string" || cell.value.trim() !== header) return;
      if (columns.has(header))
        throw new Error(`The workbook has more than one “${header}” column.`);
      columns.set(header, column);
    });
    if (!columns.has(header)) throw new Error(`The workbook is missing the “${header}” column.`);
  }
  return columns;
}

export async function parseAttendanceWorkbook(
  buffer: ArrayBuffer,
  month: number,
  year: number,
): Promise<AttendanceOverrideRecord[]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new Error(
      "Could not open this Excel workbook. Upload the downloaded template as an .xlsx file.",
    );
  }
  const sheet = workbook.getWorksheet("Attendance") ?? workbook.worksheets[0];
  if (!sheet) throw new Error("The workbook needs an attendance worksheet.");
  const columns = readHeaders(sheet.getRow(1));
  const records: AttendanceOverrideRecord[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const cell = (header: Header) => row.getCell(columns.get(header)!);
    const number = (header: Header) => numericCell(cell(header), rowNumber, header);
    if (number("Year") !== year || number("Month") !== month) {
      throw new Error(`Row ${rowNumber} belongs to a different payroll month.`);
    }
    records.push({
      employeeId: number("Employee ID"),
      employeeCode: employeeText(cell("Employee Code"), rowNumber, "Employee Code"),
      fullName: employeeText(cell("Full Name"), rowNumber, "Full Name"),
      totalDays: number("Working Days"),
      presentDays: number("Present Days"),
      absentDays: number("Absent Days"),
      lopDays: number("LOP Days"),
    });
  });
  if (!records.length) throw new Error("The workbook needs at least one employee row.");
  return records;
}

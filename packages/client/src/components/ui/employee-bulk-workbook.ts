import ExcelJS, { type Cell } from "exceljs";

const normalize = (header: string) => header.toLowerCase().replace(/[\s_-]/g, "");
const identifierColumns = new Set([
  "employeecode",
  "empcode",
  "employeeid",
  "phone",
  "contactnumber",
  "mobile",
  "pan",
  "pannumber",
  "accountnumber",
  "accountno",
  "a/c",
  "ifsc",
  "ifsccode",
  "uan",
  "uannumber",
  "pfnumber",
  "pfno",
  "esinumber",
  "esino",
]);
const dateColumns = new Set([
  "dateofjoining",
  "joiningdate",
  "doj",
  "dateofbirth",
  "dob",
  "pfmembershipdate",
  "epsmembershipdate",
]);
const rateColumns = new Set(["pfrate", "contributionrate"]);

export async function createEmployeeBulkWorkbook(
  headers: readonly string[],
  rows: (string | number)[][],
): Promise<ArrayBuffer> {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Employees", {
    views: [{ state: "frozen", xSplit: 1, ySplit: 1 }],
  });
  const keys = headers.map(normalize);
  sheet.columns = headers.map((header, i) => ({
    header,
    width: Math.max(header === "Email" ? 34 : 19, header.length + 4),
    style: identifierColumns.has(keys[i])
      ? { numFmt: "@" }
      : dateColumns.has(keys[i])
        ? { numFmt: "yyyy-mm-dd" }
        : {},
  }));
  sheet.getRow(1).font = { bold: true };
  for (const row of rows) {
    sheet.addRow(
      row.map((value, i) => {
        if (value === "") return null;
        if (identifierColumns.has(keys[i])) return String(value);
        if (
          dateColumns.has(keys[i]) &&
          typeof value === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(value)
        ) {
          const date = new Date(value + "T00:00:00Z");
          if (Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value)
            return date;
        }
        return value;
      }),
    );
  }
  return new Uint8Array(await book.xlsx.writeBuffer()).buffer;
}

function readEmployeeCell(cell: Cell, key: string): string {
  const formula = cell.type === ExcelJS.ValueType.Formula;
  const value = formula ? cell.result : cell.value;
  if (value == null && !formula) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "number" && Number.isFinite(value)) {
    if (identifierColumns.has(key)) {
      // Excel retains at most 15 significant digits when an identifier is entered as a number.
      if (!Number.isSafeInteger(value) || Math.abs(value) >= 1e15) {
        throw new Error(
          `Enter the identifier in cell ${cell.address} as text to preserve its digits.`,
        );
      }
      if (/^0+$/.test(cell.numFmt)) return String(value).padStart(cell.numFmt.length, "0");
    }
    if (rateColumns.has(key) && cell.numFmt?.includes("%")) return String(value * 100);
    return String(value);
  }
  if (value && typeof value === "object") {
    if ("richText" in value)
      return value.richText
        .map((part) => part.text)
        .join("")
        .trim();
    if ("hyperlink" in value) return value.text.trim();
  }
  throw new Error(`Cell ${cell.address} needs a value or a formula with a saved result.`);
}

export async function parseEmployeeBulkWorkbook(
  buffer: ArrayBuffer,
): Promise<Record<string, string>[]> {
  const book = new ExcelJS.Workbook();
  try {
    await book.xlsx.load(buffer);
  } catch {
    throw new Error("Could not open the Excel workbook. Choose a valid .xlsx file.");
  }
  const sheet = book.getWorksheet("Employees") ?? book.worksheets[0];
  if (!sheet) throw new Error("The workbook needs an employee worksheet.");
  const headers: { column: number; name: string; key: string }[] = [];
  const seen = new Set<string>();
  sheet.getRow(1).eachCell((cell, column) => {
    const name = readEmployeeCell(cell, "");
    if (!name) return;
    const key = normalize(name);
    if (seen.has(key)) throw new Error(`The workbook has more than one “${name}” column.`);
    seen.add(key);
    headers.push({ column, name, key });
  });
  if (!headers.length) throw new Error("Place the employee column headers in the first row.");
  const records: Record<string, string>[] = [];
  sheet.eachRow((row, index) => {
    if (index === 1) return;
    const record = Object.fromEntries(
      headers.map(({ column, name, key }) => [name, readEmployeeCell(row.getCell(column), key)]),
    );
    if (Object.values(record).some(Boolean)) records.push(record);
  });
  return records;
}

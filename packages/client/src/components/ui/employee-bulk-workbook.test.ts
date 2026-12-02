import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { createEmployeeBulkWorkbook, parseEmployeeBulkWorkbook } from "./employee-bulk-workbook";

describe("Bulk Update Employees workbook", () => {
  it("round-trips text identifiers, literal names, dates, zero values and blank PF fields", async () => {
    const headers = [
      "Employee Code",
      "First Name",
      "Last Name",
      "Date of Joining",
      "Phone",
      "Account Number",
      "UAN",
      "PF Rate",
      "Recorded PF Exclusion",
      "PF Exclusion Reason",
    ];
    const row = [
      "00014",
      '=June, "J"',
      "O'Neil",
      "2026-11-08",
      "+910001234567",
      "00000000123456789012",
      "000000987654",
      0,
      "No",
      "",
    ];
    const buffer = await createEmployeeBulkWorkbook(headers, [row]);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(buffer);
    const sheet = book.getWorksheet("Employees")!;
    expect(sheet.getCell("A2").value).toBe("00014");
    expect(sheet.getCell("B2").type).toBe(ExcelJS.ValueType.String);
    expect(sheet.getCell("F2").numFmt).toBe("@");
    expect(sheet.getCell("D2").value).toEqual(new Date("2026-11-08T00:00:00Z"));
    expect(await parseEmployeeBulkWorkbook(buffer)).toEqual([
      Object.fromEntries(headers.map((h, i) => [h, String(row[i])])),
    ]);
  });

  it("imports just the supplied columns, keeping typed dates, booleans, percentages and cached zero", async () => {
    const book = new ExcelJS.Workbook();
    book.addWorksheet("Notes").addRow(["Instructions"]);
    const sheet = book.addWorksheet("Employees");
    sheet.addRow([
      "Employee Code",
      "PF Membership Date",
      "Recorded PF Exclusion",
      "PF Rate",
      "PF Eligibility Review Wages",
    ]);
    sheet.addRow([7, new Date("2026-12-01T00:00:00Z"), false, 0.12, { formula: "2-2", result: 0 }]);
    sheet.getCell("A2").numFmt = "00000";
    sheet.getCell("D2").numFmt = "0%";
    sheet.addRow([]);
    expect(await parseEmployeeBulkWorkbook(await book.xlsx.writeBuffer())).toEqual([
      {
        "Employee Code": "00007",
        "PF Membership Date": "2026-12-01",
        "Recorded PF Exclusion": "No",
        "PF Rate": "12",
        "PF Eligibility Review Wages": "0",
      },
    ]);
  });

  it("rejects damaged workbooks, duplicate headers and numeric identifiers Excel cannot preserve", async () => {
    await expect(parseEmployeeBulkWorkbook(new ArrayBuffer(2))).rejects.toThrow("valid .xlsx");
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet("Employee update");
    sheet.addRow(["Employee Code", "employee_code"]);
    await expect(parseEmployeeBulkWorkbook(await book.xlsx.writeBuffer())).rejects.toThrow(
      "more than one",
    );
    sheet.getCell("B1").value = "Account Number";
    sheet.addRow(["EMP01", 1234567890123456]);
    await expect(parseEmployeeBulkWorkbook(await book.xlsx.writeBuffer())).rejects.toThrow(
      "B2 as text",
    );
    sheet.getCell("B2").value = { formula: "3+5" };
    await expect(parseEmployeeBulkWorkbook(await book.xlsx.writeBuffer())).rejects.toThrow(
      "saved result",
    );
  });
});

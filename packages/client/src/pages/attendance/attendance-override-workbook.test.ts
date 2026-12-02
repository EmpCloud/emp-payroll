import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { createAttendanceWorkbook, parseAttendanceWorkbook } from "./attendance-override-workbook";

const roster = [
  {
    empcloud_user_id: 7,
    emp_code: "0007",
    first_name: 'Asha, "A"',
    last_name: "Shah",
    total_days: 21,
    present_days: "19.5",
    absent_days: "0.5",
    lop_days: 0,
    overtime_hours: 2,
  },
  {
    empcloud_user_id: 8,
    emp_code: null,
    first_name: "=Example",
    last_name: null,
    total_days: 21,
    present_days: 0,
    absent_days: 0,
    lop_days: 0,
    overtime_hours: 0,
  },
];

async function openTemplate() {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await createAttendanceWorkbook(roster, 11, 2026));
  return workbook;
}

describe("monthly payroll attendance workbook", () => {
  it("exports an Excel sheet with text identity fields, numeric counts and reference overtime", async () => {
    const workbook = await openTemplate();
    const sheet = workbook.getWorksheet("Attendance")!;
    expect(sheet.getCell("D2").value).toBe("0007");
    expect(sheet.getCell("E3").type).toBe(ExcelJS.ValueType.String);
    expect(sheet.getCell("E3").value).toBe("=Example");
    expect(sheet.getCell("G2").value).toBe(19.5);
    expect(sheet.getCell("J2").value).toBe(2);
    await expect(
      parseAttendanceWorkbook(await workbook.xlsx.writeBuffer(), 11, 2026),
    ).resolves.toEqual([
      {
        employeeId: 7,
        employeeCode: "0007",
        fullName: 'Asha, "A" Shah',
        totalDays: 21,
        presentDays: 19.5,
        absentDays: 0.5,
        lopDays: 0,
      },
      {
        employeeId: 8,
        employeeCode: "",
        fullName: "=Example",
        totalDays: 21,
        presentDays: 0,
        absentDays: 0,
        lopDays: 0,
      },
    ]);
  });

  it("reads edited and zero formula values after saving a one-employee workbook", async () => {
    const workbook = await openTemplate();
    const sheet = workbook.worksheets[0];
    sheet.spliceRows(3, 1);
    sheet.getCell("G2").value = 18.5;
    sheet.getCell("I2").value = { formula: "1-1", result: 0 };
    const records = await parseAttendanceWorkbook(await workbook.xlsx.writeBuffer(), 11, 2026);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ employeeCode: "0007", presentDays: 18.5, lopDays: 0 });
  });

  it("rejects another period, missing counts and formulas without a numeric result", async () => {
    const workbook = await openTemplate();
    const sheet = workbook.worksheets[0];
    await expect(
      parseAttendanceWorkbook(await workbook.xlsx.writeBuffer(), 12, 2026),
    ).rejects.toThrow("different payroll month");
    sheet.getCell("G2").value = null;
    await expect(
      parseAttendanceWorkbook(await workbook.xlsx.writeBuffer(), 11, 2026),
    ).rejects.toThrow("Row 2 needs a number for Present Days");
    sheet.getCell("G2").value = { formula: "10+9" };
    await expect(
      parseAttendanceWorkbook(await workbook.xlsx.writeBuffer(), 11, 2026),
    ).rejects.toThrow("Row 2 needs a number for Present Days");
  });

  it("rejects malformed files, empty sheets and duplicate headers", async () => {
    await expect(parseAttendanceWorkbook(new ArrayBuffer(2), 11, 2026)).rejects.toThrow(
      "Could not open",
    );
    await expect(
      parseAttendanceWorkbook(await createAttendanceWorkbook([], 11, 2026), 11, 2026),
    ).rejects.toThrow("at least one employee row");
    const workbook = await openTemplate();
    workbook.worksheets[0].getCell("J1").value = "LOP Days";
    await expect(
      parseAttendanceWorkbook(await workbook.xlsx.writeBuffer(), 11, 2026),
    ).rejects.toThrow("more than one “LOP Days” column");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { importPayrollAttendanceOverrides } from "./payroll-attendance-overrides.service";

const mocks = vi.hoisted(() => ({
  upsertMany: vi.fn(),
  transaction: vi.fn(async (work: () => Promise<void>) => work()),
  readEmployees: vi.fn(),
  where: vi.fn(),
  whereNot: vi.fn(),
}));
vi.mock("../db/adapters", () => ({ getDB: () => mocks }));
vi.mock("../db/empcloud", () => ({
  getEmpCloudDB: () => (table: string) => {
    if (table !== "users") throw new Error("Unexpected HRMS table");
    return {
      where: mocks.where.mockReturnThis(),
      whereNot: mocks.whereNot.mockReturnThis(),
      select: mocks.readEmployees,
    };
  },
}));

const base = {
  employeeCode: "E/001",
  fullName: "Test Employee",
  totalDays: 21,
  presentDays: 19.5,
  absentDays: 1.5,
  lopDays: 1.5,
};
const file = (records: unknown[], month = 11) => ({ month, year: 2026, records });

describe("monthly payroll attendance override import", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.readEmployees.mockResolvedValue([
      { empcloud_user_id: 7, first_name: "Test", last_name: "Employee", emp_code: "E/001" },
      { empcloud_user_id: 9, first_name: "Single", last_name: null, emp_code: null },
    ]);
  });

  it("matches the scoped roster and resubmits zero LOP to the same payroll row", async () => {
    const uncoded = { ...base, employeeCode: "", employeeId: 9, fullName: "Single" };
    await expect(importPayrollAttendanceOverrides(51, file([uncoded, base]))).resolves.toEqual({
      imported: 2,
    });
    const edited = {
      ...base,
      employeeId: 7,
      employeeCode: "e/001",
      fullName: "Test  Employee",
      lopDays: 0,
    };
    await importPayrollAttendanceOverrides(51, file([edited]));
    expect(mocks.where).toHaveBeenCalledWith("organization_id", 51);
    expect(mocks.transaction).toHaveBeenCalledTimes(2);
    const [table, firstRows] = mocks.upsertMany.mock.calls[0];
    expect(table).toBe("payroll_attendance_overrides");
    expect(firstRows).toHaveLength(2);
    expect(firstRows[0]).toMatchObject({
      org_id: 51,
      month: 11,
      year: 2026,
      empcloud_user_id: 7,
      total_days: 21,
      present_days: 19.5,
      absent_days: 1.5,
      lop_days: 1.5,
    });
    expect(mocks.upsertMany.mock.calls[1][1]).toEqual([{ ...firstRows[0], lop_days: 0 }]);
    await importPayrollAttendanceOverrides(51, file([edited], 12));
    expect(mocks.upsertMany.mock.calls[2][1][0].id).not.toBe(firstRows[0].id);
  });

  it("accepts a November template row with attendance outside the scheduled working days", async () => {
    const november = { ...base, totalDays: 21, presentDays: 20, absentDays: 2, lopDays: 1 };
    await expect(importPayrollAttendanceOverrides(51, file([november]))).resolves.toEqual({
      imported: 1,
    });
    expect(mocks.upsertMany.mock.calls[0][1][0]).toMatchObject({
      total_days: 21,
      present_days: 20,
      absent_days: 2,
      lop_days: 1,
    });
  });

  it.each([
    ["duplicate employee", { ...base, employeeId: 9, employeeCode: "", fullName: "Single" }],
    ["out-of-roster ID", { ...base, employeeId: 8 }],
    ["mismatched code", { ...base, employeeId: 7, employeeCode: "E/009" }],
    ["mismatched name", { ...base, fullName: "Different Employee" }],
    ["period overflow", { ...base, totalDays: 31 }],
    ["attendance beyond the calendar month", { ...base, presentDays: 29, absentDays: 2 }],
    ["LOP overflow", { ...base, lopDays: 22 }],
    ["invalid precision", { ...base, absentDays: 0.25 }],
    ["missing day count", { ...base, lopDays: null }],
  ])("rejects the whole file before any write for %s", async (_label, invalid) => {
    // First row is always valid. A rejected second row must not leave a partial import.
    const first = { ...base, employeeId: 9, employeeCode: "", fullName: "Single" };
    await expect(
      importPayrollAttendanceOverrides(51, file([first, invalid])),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: expect.stringContaining("Row 3"),
    });
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.upsertMany).not.toHaveBeenCalled();
  });
});

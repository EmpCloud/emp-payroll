import { z } from "zod";
import { AppError } from "../api/middleware/error.middleware";
import { getDB } from "../db/adapters";
import { getEmpCloudDB } from "../db/empcloud";

interface RosterEmployee {
  empcloud_user_id: number;
  first_name: string | null;
  last_name: string | null;
  emp_code: string | null;
}

export async function getPayrollAttendanceRoster(
  orgId: number,
  month: number,
  year: number,
): Promise<RosterEmployee[]> {
  const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
  return getEmpCloudDB()("users")
    .where("organization_id", orgId)
    .whereNot("role", "super_admin")
    .where(function () {
      this.where("status", 1).orWhere("date_of_exit", ">=", startDate);
    })
    .select("id as empcloud_user_id", "first_name", "last_name", "emp_code");
}

const days = z.number().min(0).max(31).multipleOf(0.5);
const uploadSchema = z.object({
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2020).max(2100),
  records: z
    .array(
      z.object({
        employeeId: z.number().int().safe().positive().optional(),
        employeeCode: z.string().trim(),
        fullName: z.string().trim(),
        totalDays: z.number().int().min(1).max(31),
        presentDays: days,
        absentDays: days,
        lopDays: days,
      }),
    )
    .min(1),
});

function rowError(index: number, reason: string): AppError {
  return new AppError(400, "VALIDATION_ERROR", `Row ${index + 2}: ${reason}`);
}

function normalizedName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export async function importPayrollAttendanceOverrides(orgId: number, input: unknown) {
  const parsed = uploadSchema.safeParse(input);
  if (!parsed.success) {
    const { path, message } = parsed.error.issues[0];
    if (path[0] === "records" && typeof path[1] === "number") {
      throw rowError(path[1], `${path[2]}: ${message}`);
    }
    throw new AppError(400, "VALIDATION_ERROR", `${path.join(".")}: ${message}`);
  }
  const { month, year, records } = parsed.data;
  const monthLength = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const roster = await getPayrollAttendanceRoster(orgId, month, year);
  const byId = new Map(roster.map((employee) => [Number(employee.empcloud_user_id), employee]));
  // A legacy duplicate code needs the employee ID supplied by the template.
  const byCode = new Map<string, RosterEmployee | null>();
  for (const employee of roster) {
    const code = employee.emp_code?.trim().toLowerCase();
    if (code) byCode.set(code, byCode.has(code) ? null : employee);
  }

  const seen = new Set<number>();
  const rows = records.map((record, index) => {
    const code = record.employeeCode.toLowerCase();
    const employee = record.employeeId ? byId.get(record.employeeId) : byCode.get(code);
    if (!employee || (employee.emp_code || "").trim().toLowerCase() !== code) {
      throw rowError(index, "Employee ID and code must match an employee in this month's roster.");
    }
    const name = [employee.first_name, employee.last_name].filter(Boolean).join(" ");
    if (normalizedName(name) !== normalizedName(record.fullName)) {
      throw rowError(index, "Full name does not match the employee.");
    }
    const employeeId = Number(employee.empcloud_user_id);
    if (seen.has(employeeId)) throw rowError(index, "Employee appears more than once.");
    seen.add(employeeId);
    if (record.totalDays > monthLength) {
      throw rowError(index, `Working days cannot exceed ${monthLength} for this month.`);
    }
    // Attendance may include weekend work outside the scheduled working days.
    if (record.presentDays + record.absentDays > monthLength) {
      throw rowError(
        index,
        `Present days plus absent days cannot exceed ${monthLength} for this month.`,
      );
    }
    // Absent days may also be LOP. Do not add the two counts together.
    if (record.lopDays > record.totalDays) {
      throw rowError(index, "LOP days cannot exceed working days.");
    }
    return {
      id: `${orgId}:${year}:${month}:${employeeId}`,
      org_id: orgId,
      empcloud_user_id: employeeId,
      month,
      year,
      total_days: record.totalDays,
      present_days: record.presentDays,
      absent_days: record.absentDays,
      lop_days: record.lopDays,
    };
  });

  // Take locks in the same order even when two uploads list employees differently.
  rows.sort((a, b) => a.empcloud_user_id - b.empcloud_user_id);
  const payroll = getDB();
  await payroll.transaction(async () => {
    for (let i = 0; i < rows.length; i += 500) {
      await payroll.upsertMany("payroll_attendance_overrides", rows.slice(i, i + 500), [
        "total_days",
        "present_days",
        "absent_days",
        "lop_days",
      ]);
    }
  });
  return { imported: rows.length };
}

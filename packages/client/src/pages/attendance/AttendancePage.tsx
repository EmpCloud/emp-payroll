import { payrollError } from "@/lib/payroll-copy";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { DataTable } from "@/components/ui/DataTable";
import { StatCard } from "@/components/ui/StatCard";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { useEmployees } from "@/api/hooks";
import { apiPost } from "@/api/client";
import { AttendanceOverrideModal, loadMonthlyAttendance } from "./AttendanceOverrideModal";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Upload,
  CalendarDays,
  UserCheck,
  UserX,
  Clock,
  Loader2,
  PlusCircle,
  Search,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import toast from "react-hot-toast";

const MONTH_NUMBERS = Array.from({ length: 12 }, (_, index) => index + 1);

function formatMonth(month: number, language: string): string {
  return new Intl.DateTimeFormat(language, { month: "long" }).format(new Date(2020, month - 1, 1));
}

function formatPeriod(month: number, year: number, language: string): string {
  return new Intl.DateTimeFormat(language, { month: "long", year: "numeric" }).format(
    new Date(year, month - 1, 1),
  );
}

// Default workdays count for a month, used as the prefilled value on the
// Mark All / Mark Attendance modals. Skips weekends; HR can override.
function defaultWorkdays(month: number, year: number): number {
  const daysInMonth = new Date(year, month, 0).getDate();
  let count = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(year, month - 1, d).getDay();
    if (dow !== 0 && dow !== 6) count++;
  }
  return count;
}

export function AttendancePage() {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage || i18n.language;
  const qc = useQueryClient();
  const { data: empRes, isLoading: empLoading } = useEmployees({ limit: 1000 });
  const employees = empRes?.data?.data || [];

  // Period selection — default to "today's" month/year. The previous code
  // pinned the values to module load time, so a user keeping the page open
  // across midnight of month-end would silently shift periods. Picking
  // them in component state makes the filter explicit + survives across
  // months without surprises.
  const _today = new Date();
  const [month, setMonth] = useState<number>(_today.getMonth() + 1);
  const [year, setYear] = useState<number>(_today.getFullYear());

  // Filter state
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState<string>("");
  const [locationFilter, setLocationFilter] = useState<string>("");

  // Mark modals — prefilled with the currently-selected month/year and
  // a fresh "what happens to this set of records" working-days default.
  const [markAllOpen, setMarkAllOpen] = useState(false);
  const [markSingleOpen, setMarkSingleOpen] = useState(false);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [marking, setMarking] = useState(false);

  function shiftMonth(delta: number) {
    let m = month + delta;
    let y = year;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setMonth(m);
    setYear(y);
  }

  // Fetch attendance for all employees in bulk for the SELECTED period.
  const {
    data: attendanceData,
    isLoading: attLoading,
    isError: attendanceFailed,
  } = useQuery({
    queryKey: ["attendance-all", month, year],
    queryFn: () => loadMonthlyAttendance(month, year),
  });

  const attendance = useMemo(() => {
    const empMap = new Map<number, any>(employees.map((e: any) => [Number(e.id), e]));
    return (attendanceData?.data ?? []).map((r) => {
      const emp = empMap.get(Number(r.empcloud_user_id));
      return {
        ...r,
        employee_name:
          [r.first_name, r.last_name].filter(Boolean).join(" ") ||
          t("attendancePage.employeeFallback", { id: r.empcloud_user_id }),
        department: emp?.department || null,
        location: emp?.location || emp?.location_name || null,
      };
    });
  }, [attendanceData, employees, t]);

  // Distinct departments + locations for filter dropdowns -- read off the
  // attendance rows since the dashboard only shows employees who have a
  // record this period. Prevents the dropdown from showing departments
  // that don't have any employee in the current view.
  const departments = useMemo(() => {
    const set = new Set<string>();
    for (const r of attendance) if (r.department) set.add(r.department);
    return [...set].sort();
  }, [attendance]);
  const locations = useMemo(() => {
    const set = new Set<string>();
    for (const r of attendance) if (r.location) set.add(r.location);
    return [...set].sort();
  }, [attendance]);

  // Apply all filters together — search by name OR emp_code (case-
  // insensitive), department, location.
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return attendance.filter((r: any) => {
      if (q) {
        const name = String(r.employee_name || "").toLowerCase();
        const code = String(r.emp_code || "").toLowerCase();
        if (!name.includes(q) && !code.includes(q)) return false;
      }
      if (departmentFilter && r.department !== departmentFilter) return false;
      if (locationFilter && r.location !== locationFilter) return false;
      return true;
    });
  }, [attendance, search, departmentFilter, locationFilter]);

  const isLoading = empLoading || attLoading;

  const totalPresent = filtered.reduce((s: number, a: any) => s + Number(a.present_days || 0), 0);
  const totalAbsent = filtered.reduce((s: number, a: any) => s + Number(a.absent_days || 0), 0);
  const totalLop = filtered.reduce((s: number, a: any) => s + Number(a.lop_days || 0), 0);
  const totalOT = filtered.reduce((s: number, a: any) => s + Number(a.overtime_hours || 0), 0);

  const columns = [
    {
      key: "employee_name",
      header: t("attendancePage.columns.employee"),
      render: (row: any) => (
        <div>
          <p className="font-medium text-gray-900">{row.employee_name}</p>
          {row.isPayrollOverride && <Badge>{t("attendancePage.override.source")}</Badge>}
          {(row.emp_code || row.department || row.location) && (
            <p className="text-xs text-gray-500">
              {[row.emp_code, row.department, row.location].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "total_days",
      header: t("attendancePage.columns.workingDays"),
      render: (row: any) => row.total_days,
    },
    {
      key: "present_days",
      header: t("attendancePage.columns.present"),
      render: (row: any) => <span className="font-medium text-green-600">{row.present_days}</span>,
    },
    {
      key: "absent_days",
      header: t("attendancePage.columns.absent"),
      render: (row: any) => (
        <span
          className={Number(row.absent_days) > 0 ? "font-medium text-red-600" : "text-gray-400"}
        >
          {row.absent_days}
        </span>
      ),
    },
    {
      key: "lop_days",
      header: t("attendancePage.columns.lopDays"),
      render: (row: any) =>
        Number(row.lop_days) > 0 ? (
          <Badge variant="danger">{t("attendancePage.lopValue", { count: row.lop_days })}</Badge>
        ) : (
          <span className="text-gray-400">0</span>
        ),
    },
    {
      key: "overtime_hours",
      header: t("attendancePage.columns.overtimeHours"),
      render: (row: any) =>
        Number(row.overtime_hours) > 0 ? (
          <span className="font-medium text-blue-600">
            {t("attendancePage.hoursValue", { count: row.overtime_hours })}
          </span>
        ) : (
          <span className="text-gray-400">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("attendancePage.title")}
        description={t("attendancePage.summary", {
          period: formatPeriod(month, year, language),
        })}
        actions={
          <div className="flex flex-wrap gap-3">
            {attendanceData?.canUploadOverrides && (
              <Button variant="outline" size="sm" onClick={() => setOverrideOpen(true)}>
                <Upload className="h-4 w-4" /> {t("attendancePage.override.open")}
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setMarkAllOpen(true)}>
              <PlusCircle className="h-4 w-4" /> {t("attendancePage.markAllPresent")}
            </Button>
            <Button size="sm" onClick={() => setMarkSingleOpen(true)}>
              <Upload className="h-4 w-4" /> {t("attendancePage.markAttendance")}
            </Button>
          </div>
        }
      />

      {/* Filter bar — month nav, search, department, location */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => shiftMonth(-1)}
            aria-label={t("attendancePage.previousMonth")}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[140px] text-center text-sm font-medium text-gray-900">
            {formatPeriod(month, year, language)}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => shiftMonth(1)}
            aria-label={t("attendancePage.nextMonth")}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="relative min-w-[200px] max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            placeholder={t("attendancePage.searchPlaceholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="focus:border-brand-500 focus:ring-brand-500 block w-full rounded-md border border-gray-300 py-2 pl-9 pr-3 text-sm shadow-sm focus:outline-none focus:ring-1"
          />
        </div>

        <select
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          className="focus:border-brand-500 focus:ring-brand-500 rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-1"
          aria-label={t("attendancePage.filterDepartment")}
        >
          <option value="">{t("attendancePage.allDepartments")}</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>

        <select
          value={locationFilter}
          onChange={(e) => setLocationFilter(e.target.value)}
          className="focus:border-brand-500 focus:ring-brand-500 rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-1"
          aria-label={t("attendancePage.filterLocation")}
        >
          <option value="">{t("attendancePage.allLocations")}</option>
          {locations.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>

        {(search || departmentFilter || locationFilter) && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSearch("");
              setDepartmentFilter("");
              setLocationFilter("");
            }}
          >
            {t("attendancePage.clearFilters")}
          </Button>
        )}

        <span className="ml-auto text-xs text-gray-500">
          {t("attendancePage.employeesShown", {
            count: attendance.length,
            visible: filtered.length,
            total: attendance.length,
          })}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title={t("attendancePage.totalPresentDays")}
          value={String(totalPresent)}
          icon={UserCheck}
        />
        <StatCard
          title={t("attendancePage.totalAbsentDays")}
          value={String(totalAbsent)}
          icon={UserX}
        />
        <StatCard
          title={t("attendancePage.lopDays")}
          value={String(totalLop)}
          icon={CalendarDays}
        />
        <StatCard
          title={t("attendancePage.overtimeHours")}
          value={t("attendancePage.hoursValue", { count: totalOT })}
          icon={Clock}
        />
      </div>

      {isLoading ? (
        <div className="flex h-32 items-center justify-center">
          <Loader2 className="text-brand-600 h-8 w-8 animate-spin" />
        </div>
      ) : attendanceFailed ? (
        <p role="alert" className="text-sm text-red-600">
          {t("attendancePage.summaryError")}
        </p>
      ) : (
        <DataTable columns={columns} data={filtered} />
      )}

      {/* Mark All Present Modal — bulk marks every active employee as present.
          Now asks for the target month/year explicitly so HR can backfill
          historical periods or pre-fill upcoming ones. Defaults to the
          currently-selected dashboard period. */}
      <Modal
        open={markAllOpen}
        onClose={() => setMarkAllOpen(false)}
        title={t("attendancePage.markAllPresent")}
        description={t("attendancePage.markAllDescription")}
        className="max-w-lg"
      >
        <MarkAllForm
          employees={employees}
          defaultMonth={month}
          defaultYear={year}
          marking={marking}
          setMarking={setMarking}
          onClose={() => setMarkAllOpen(false)}
          onSuccess={() => qc.invalidateQueries({ queryKey: ["attendance-all"] })}
        />
      </Modal>

      {overrideOpen && (
        <AttendanceOverrideModal
          month={month}
          year={year}
          period={formatPeriod(month, year, language)}
          onClose={() => setOverrideOpen(false)}
        />
      )}

      {/* Mark Attendance Modal — record attendance for a single employee. */}
      <Modal
        open={markSingleOpen}
        onClose={() => setMarkSingleOpen(false)}
        title={t("attendancePage.markAttendance")}
        description={t("attendancePage.markSingleDescription")}
        className="max-w-lg"
      >
        <MarkSingleForm
          employees={employees}
          defaultMonth={month}
          defaultYear={year}
          marking={marking}
          setMarking={setMarking}
          onClose={() => setMarkSingleOpen(false)}
          onSuccess={() => qc.invalidateQueries({ queryKey: ["attendance-all"] })}
        />
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Mark All Present form — extracted so the month/year inputs reset on open
// (mounting fresh inside the Modal each time the user clicks the button).
// ---------------------------------------------------------------------------
function MarkAllForm({
  employees,
  defaultMonth,
  defaultYear,
  marking,
  setMarking,
  onClose,
  onSuccess,
}: {
  employees: any[];
  defaultMonth: number;
  defaultYear: number;
  marking: boolean;
  setMarking: (v: boolean) => void;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage || i18n.language;
  const [month, setMonth] = useState(defaultMonth);
  const [year, setYear] = useState(defaultYear);
  // #373 — Hold the working-days field as a STRING, not a number. With a
  // numeric value+onChange pair the input was effectively unusable: typing
  // a digit into "21" appended ("212"), pressing Backspace produced "" →
  // Number("") === 0 → state snapped back to "0", and any non-digit (the
  // selector dropdown's `e.target.value` on stale browsers, the - sign,
  // backspace mid-edit) coerced to NaN which React refused to render and
  // the field froze. Storing the raw string keeps the input fully editable
  // and we coerce + validate at submit time only.
  const [totalDaysStr, setTotalDaysStr] = useState(
    String(defaultWorkdays(defaultMonth, defaultYear)),
  );
  // #404 — Opt-in overwrite (see MarkSingleForm). Off by default so a bulk
  // "Mark All Present" never clobbers days employees already recorded.
  const [overwrite, setOverwrite] = useState(false);

  // Recompute the workdays default whenever month/year changes -- HR
  // explicitly chose a different period, the previous default is stale.
  function setMonthYear(m: number, y: number) {
    setMonth(m);
    setYear(y);
    setTotalDaysStr(String(defaultWorkdays(m, y)));
  }

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const td = Math.floor(Number(totalDaysStr));
        if (!Number.isFinite(td) || td < 1 || td > 31) {
          toast.error(t("attendancePage.workingDaysInvalid"));
          return;
        }
        if (employees.length === 0) {
          toast.error(t("attendancePage.noPayrollEmployees"));
          return;
        }
        setMarking(true);
        try {
          const records = employees.map((emp: any) => ({
            employeeId: emp.id,
            totalDays: td,
            presentDays: td,
            absentDays: 0,
            lopDays: 0,
            overtimeHours: 0,
            holidays: 0,
            weekoffs: 0,
          }));
          // #337 — Surface the bi-directional EmpCloud sync result. When
          // local cache writes succeed but EmpCloud projection fails for
          // every user (e.g. EmpCloud DB is read-only or schema-out-of-sync),
          // the toast was previously a clean "Marked successful" while the
          // dashboard still showed zeros -- looked exactly like a no-op.
          const res = await apiPost<any>("/attendance/import", {
            month,
            year,
            overwrite,
            records,
          });
          const data = res?.data || {};
          const failures = data.empcloudProjectionFailures || [];
          const inserted = Number(data.empcloudInserted || 0);
          const preserved = Number(data.empcloudPreserved || 0);
          if (failures.length > 0) {
            toast.error(
              t("attendancePage.bulkSyncFailed", {
                employeeCount: employees.length,
                failureCount: failures.length,
              }),
              { duration: 8000 },
            );
          } else if (inserted === 0 && preserved > 0) {
            // Informational, not an error — every workday already had a record
            // and overwrite was off, so they were preserved (#404).
            toast(
              t("attendancePage.nothingChangedAll", {
                period: formatPeriod(month, year, language),
                preserved,
              }),
              { icon: "ℹ️", duration: 9000 },
            );
          } else if (overwrite) {
            toast.success(
              t("attendancePage.markedAllOverwrite", {
                count: employees.length,
                period: formatPeriod(month, year, language),
              }),
            );
          } else {
            toast.success(
              t("attendancePage.markedAllSuccess", {
                count: employees.length,
                period: formatPeriod(month, year, language),
                inserted,
                preservedText:
                  preserved > 0 ? t("attendancePage.preservedSuffix", { count: preserved }) : "",
              }),
            );
          }
          onClose();
          onSuccess();
        } catch (err: any) {
          toast.error(payrollError(err, t("attendancePage.markFailed")));
        } finally {
          setMarking(false);
        }
      }}
      className="space-y-4"
    >
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="markAllMonth" className="mb-1 block text-sm font-medium text-gray-700">
            {t("attendancePage.month")}
          </label>
          <select
            id="markAllMonth"
            value={month}
            onChange={(e) => setMonthYear(Number(e.target.value), year)}
            className="focus:border-brand-500 focus:ring-brand-500 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-1"
          >
            {MONTH_NUMBERS.map((monthNumber) => (
              <option key={monthNumber} value={monthNumber}>
                {formatMonth(monthNumber, language)}
              </option>
            ))}
          </select>
        </div>
        <Input
          id="markAllYear"
          label={t("attendancePage.year")}
          type="number"
          value={year}
          min={2000}
          max={2099}
          onChange={(e) => {
            // Year field is bound to a number; treat empty / partial input
            // as "keep the current year" so the user can blank it and retype
            // without the field clamping to 0/NaN mid-edit (#373).
            const raw = e.target.value;
            if (raw === "") return;
            const n = Number(raw);
            if (Number.isFinite(n)) setMonthYear(month, n);
          }}
        />
      </div>
      <Input
        id="totalDays"
        name="totalDays"
        label={t("attendancePage.workingDaysInMonth")}
        type="number"
        min={1}
        max={31}
        step={1}
        value={totalDaysStr}
        onChange={(e) => setTotalDaysStr(e.target.value)}
        // #336 — pre-select on focus so typing replaces the leading 0/value
        // instead of producing "012", "020", etc.
        onFocus={(e) => e.currentTarget.select()}
        required
      />
      <p className="text-sm text-gray-500">
        {t("attendancePage.markAllHelp", {
          count: employees.length,
          days: totalDaysStr || 0,
          period: formatPeriod(month, year, language),
        })}
      </p>
      <label className="flex items-start gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
        <input
          type="checkbox"
          checked={overwrite}
          onChange={(e) => setOverwrite(e.target.checked)}
          className="text-brand-600 focus:ring-brand-500 mt-0.5 h-4 w-4 rounded border-gray-300"
        />
        <span className="text-sm text-gray-700">
          {t("attendancePage.overwriteExisting")}
          <span className="mt-0.5 block text-xs text-gray-500">
            {t("attendancePage.overwriteAllHelp")}
          </span>
        </span>
      </label>
      <div className="flex justify-end gap-3">
        <Button variant="outline" type="button" onClick={onClose}>
          {t("attendancePage.cancel")}
        </Button>
        <Button type="submit" loading={marking}>
          {t("attendancePage.markAllPresent")}
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Mark single-employee form — month/year picker + employee dropdown + counts.
// ---------------------------------------------------------------------------
function MarkSingleForm({
  employees,
  defaultMonth,
  defaultYear,
  marking,
  setMarking,
  onClose,
  onSuccess,
}: {
  employees: any[];
  defaultMonth: number;
  defaultYear: number;
  marking: boolean;
  setMarking: (v: boolean) => void;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage || i18n.language;
  const [month, setMonth] = useState(defaultMonth);
  const [year, setYear] = useState(defaultYear);
  // #373 — String-backed numeric inputs so the user can clear, partially
  // type, or replace values without React snapping the field back to 0/NaN
  // on every keystroke. Coerce + validate at submit time only.
  const [totalDaysStr, setTotalDaysStr] = useState(
    String(defaultWorkdays(defaultMonth, defaultYear)),
  );
  const [presentDaysStr, setPresentDaysStr] = useState(
    String(defaultWorkdays(defaultMonth, defaultYear)),
  );
  // #404 — Opt-in overwrite. By default the import preserves attendance days
  // already on EmpCloud (so it never silently clobbers an employee's own
  // check-ins). When HR deliberately wants to replace an existing month's
  // record, they tick this and the server overwrites the present/absent split.
  const [overwrite, setOverwrite] = useState(false);

  function setMonthYear(m: number, y: number) {
    setMonth(m);
    setYear(y);
    const wd = defaultWorkdays(m, y);
    setTotalDaysStr(String(wd));
    setPresentDaysStr(String(wd));
  }

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const employeeId = String(fd.get("employeeId") || "");
        const td = Math.floor(Number(totalDaysStr));
        const pd = Number(presentDaysStr);
        const absentDays = Number(fd.get("absentDays") || 0);
        const lopDays = Number(fd.get("lopDays") || 0);
        const overtimeHours = Number(fd.get("overtimeHours") || 0);

        if (!employeeId) {
          toast.error(t("attendancePage.selectEmployeeRequired"));
          return;
        }
        if (!Number.isFinite(td) || td < 1 || td > 31) {
          toast.error(t("attendancePage.workingDaysInvalid"));
          return;
        }
        if (!Number.isFinite(pd) || pd < 0 || pd > td) {
          toast.error(t("attendancePage.presentDaysInvalid"));
          return;
        }

        setMarking(true);
        try {
          // #337 — Same bi-directional sync warning as Mark All Present.
          const res = await apiPost<any>("/attendance/import", {
            month,
            year,
            overwrite,
            records: [
              {
                employeeId,
                totalDays: td,
                presentDays: pd,
                absentDays,
                lopDays,
                overtimeHours,
                holidays: 0,
                weekoffs: 0,
              },
            ],
          });
          const data = res?.data || {};
          const failures = data.empcloudProjectionFailures || [];
          const inserted = Number(data.empcloudInserted || 0);
          const preserved = Number(data.empcloudPreserved || 0);
          if (failures.length > 0) {
            toast.error(
              t("attendancePage.singleSyncFailed", {
                error: failures[0]?.message || t("attendancePage.unknownError"),
              }),
              { duration: 8000 },
            );
          } else if (inserted === 0 && preserved > 0) {
            // Not an error — the month already has records and overwrite was
            // off, so we preserved them. Guide the user to the overwrite option
            // instead of showing a red failure (#404).
            toast(
              t("attendancePage.nothingChangedSingle", {
                period: formatPeriod(month, year, language),
                preserved,
              }),
              { icon: "ℹ️", duration: 9000 },
            );
          } else if (overwrite) {
            toast.success(
              t("attendancePage.singleOverwriteSuccess", {
                period: formatPeriod(month, year, language),
                count: inserted,
              }),
            );
          } else {
            toast.success(
              t("attendancePage.singleSuccess", {
                period: formatPeriod(month, year, language),
                inserted,
                preservedText:
                  preserved > 0 ? t("attendancePage.preservedSuffix", { count: preserved }) : "",
              }),
            );
          }
          onClose();
          onSuccess();
        } catch (err: any) {
          toast.error(payrollError(err, t("attendancePage.markFailed")));
        } finally {
          setMarking(false);
        }
      }}
      className="space-y-4"
    >
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="markSingleMonth" className="mb-1 block text-sm font-medium text-gray-700">
            {t("attendancePage.month")}
          </label>
          <select
            id="markSingleMonth"
            value={month}
            onChange={(e) => setMonthYear(Number(e.target.value), year)}
            className="focus:border-brand-500 focus:ring-brand-500 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-1"
          >
            {MONTH_NUMBERS.map((monthNumber) => (
              <option key={monthNumber} value={monthNumber}>
                {formatMonth(monthNumber, language)}
              </option>
            ))}
          </select>
        </div>
        <Input
          id="markSingleYear"
          label={t("attendancePage.year")}
          type="number"
          value={year}
          min={2000}
          max={2099}
          onChange={(e) => {
            // See MarkAllForm for the rationale (#373) — keep the year intact
            // when the user temporarily clears the field mid-edit.
            const raw = e.target.value;
            if (raw === "") return;
            const n = Number(raw);
            if (Number.isFinite(n)) setMonthYear(month, n);
          }}
        />
      </div>
      <div>
        <label htmlFor="employeeId" className="mb-1 block text-sm font-medium text-gray-700">
          {t("attendancePage.employee")}
        </label>
        <select
          id="employeeId"
          name="employeeId"
          required
          defaultValue=""
          className="focus:border-brand-500 focus:ring-brand-500 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-1"
        >
          <option value="" disabled>
            {t("attendancePage.selectEmployee")}
          </option>
          {employees.map((emp: any) => (
            <option key={emp.id} value={emp.id}>
              {emp.first_name} {emp.last_name}
              {emp.emp_code ? ` (${emp.emp_code})` : ""}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Input
          id="totalDays"
          name="totalDays"
          label={t("attendancePage.workingDays")}
          type="number"
          min={1}
          max={31}
          step={1}
          value={totalDaysStr}
          onChange={(e) => setTotalDaysStr(e.target.value)}
          // #336 — pre-select on focus so the leading 0/value clears when
          // the user starts typing (no more "012", "020").
          onFocus={(e) => e.currentTarget.select()}
          required
        />
        <Input
          id="presentDays"
          name="presentDays"
          label={t("attendancePage.presentDays")}
          type="number"
          min={0}
          max={31}
          step={1}
          value={presentDaysStr}
          onChange={(e) => setPresentDaysStr(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          required
        />
        <Input
          id="absentDays"
          name="absentDays"
          label={t("attendancePage.absentDays")}
          type="number"
          min={0}
          max={31}
          step={1}
          defaultValue="0"
          onFocus={(e) => e.currentTarget.select()}
        />
        <Input
          id="lopDays"
          name="lopDays"
          label={t("attendancePage.lopDays")}
          type="number"
          min={0}
          max={31}
          step={1}
          defaultValue="0"
          onFocus={(e) => e.currentTarget.select()}
        />
        <Input
          id="overtimeHours"
          name="overtimeHours"
          label={t("attendancePage.overtimeHours")}
          type="number"
          min={0}
          step="0.1"
          defaultValue="0"
          onFocus={(e) => e.currentTarget.select()}
        />
      </div>
      <label className="flex items-start gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
        <input
          type="checkbox"
          checked={overwrite}
          onChange={(e) => setOverwrite(e.target.checked)}
          className="text-brand-600 focus:ring-brand-500 mt-0.5 h-4 w-4 rounded border-gray-300"
        />
        <span className="text-sm text-gray-700">
          {t("attendancePage.overwriteExisting")}
          <span className="mt-0.5 block text-xs text-gray-500">
            {t("attendancePage.overwriteSingleHelp")}
          </span>
        </span>
      </label>
      <div className="flex justify-end gap-3">
        <Button variant="outline" type="button" onClick={onClose}>
          {t("attendancePage.cancel")}
        </Button>
        <Button type="submit" loading={marking}>
          {t("attendancePage.saveAttendance")}
        </Button>
      </div>
    </form>
  );
}

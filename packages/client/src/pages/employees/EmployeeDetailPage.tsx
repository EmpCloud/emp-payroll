import {
  payrollText,
  usePayrollLanguage,
  payrollLocale,
  payrollEnum,
  payrollError,
} from "@/lib/payroll-copy";
import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { Card, CardHeader, CardContent, CardTitle } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Input } from "@/components/ui/Input";
import { SelectField } from "@/components/ui/SelectField";
import { PFMembershipFields, readPFMembershipFields } from "@/components/ui/PFMembershipFields";
import { Modal } from "@/components/ui/Modal";
import { formatCurrency, formatDate, cn } from "@/lib/utils";
import { computePFPreview } from "@/lib/pf-preview";
import { allocateCtcPreview, previewESI } from "@/lib/salary-ctc-preview";
import {
  useEmployee,
  useEmployeeSalary,
  useUpdateEmployee,
  useSalaryStructures,
  useOrgSettings,
} from "@/api/hooks";
import { getUser } from "@/api/auth";
import { apiGet, apiPost, apiDelete, apiPut } from "@/api/client";
import { useDepartments } from "@/api/hooks";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Mail,
  Phone,
  Building2,
  Calendar,
  CreditCard,
  Shield,
  Loader2,
  Pencil,
  Wallet,
  History,
  Banknote,
  StickyNote,
  Send,
  Trash2,
  FileText,
  Upload,
  CheckCircle,
  UserPlus,
  TrendingUp,
} from "lucide-react";
import { api } from "@/api/client";
import toast from "react-hot-toast";
import {
  resolveSalaryComponents,
  professionalTaxAmount,
  INDIA_PT_STATES,
  type PFDetails,
  type ResolverComponent,
} from "@emp-payroll/shared";

// ---------------------------------------------------------------------------
// Small presentational helpers shared across the page. Purely visual — they
// keep the Salary/Bank/Statutory cards, empty states and section headers on a
// single rhythm instead of each re-rolling the same ad-hoc markup.
// ---------------------------------------------------------------------------

/** Human-readable tenure (e.g. "2y 3m") from a joining date. */
function tenureSince(from?: string): string {
  if (!from) return "—";
  const start = new Date(from);
  if (Number.isNaN(start.getTime())) return "—";
  const now = new Date();
  let months = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
  if (now.getDate() < start.getDate()) months -= 1;
  if (months < 0) months = 0;
  const y = Math.floor(months / 12);
  const m = months % 12;
  return y <= 0
    ? payrollText("{{value0}} months", { value0: m })
    : payrollText("{{value0}} years, {{value1}} months", { value0: y, value1: m });
}

/** Coloured icon chip for card titles (matches the Dashboard/Payslip look). */
function SectionIcon({ icon: Icon, className }: { icon: any; className?: string }) {
  return (
    <span
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-lg",
        className ?? "bg-brand-50 text-brand-600",
      )}
    >
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}

/** Label/value row for the read-only detail cards, right-aligned + tabular. */
function DetailRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  usePayrollLanguage();
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 text-sm">
      <dt className="shrink-0 text-gray-500">{label}</dt>
      <dd
        className={cn(
          "min-w-0 truncate text-right font-medium tabular-nums text-gray-900",
          mono && "font-mono text-xs",
        )}
        title={typeof value === "string" ? value : undefined}
      >
        {value}
      </dd>
    </div>
  );
}

/** Icon-bubble empty state used by the payslips/documents/notes sections. */
function EmptyBlock({ icon: Icon, text }: { icon: any; text: string }) {
  usePayrollLanguage();
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
      <div className="rounded-full bg-gray-50 p-3">
        <Icon className="h-6 w-6 text-gray-300" />
      </div>
      <p className="text-sm text-gray-400">{text}</p>
    </div>
  );
}

/** Contact chip (email / phone / joined) for the profile header. */
function ContactChip({ icon: Icon, text, href }: { icon: any; text: string; href?: string }) {
  usePayrollLanguage();
  const base =
    "inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs text-gray-600";
  const inner = (
    <>
      <Icon className="h-3.5 w-3.5 shrink-0 text-gray-400" />
      <span className="max-w-[240px] truncate">{text}</span>
    </>
  );
  return href ? (
    <a
      href={href}
      className={cn(base, "hover:border-brand-200 hover:text-brand-700 transition-colors")}
    >
      {inner}
    </a>
  ) : (
    <span className={base}>{inner}</span>
  );
}

export function EmployeeDetailPage() {
  usePayrollLanguage();
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: empRes, isLoading } = useEmployee(id!);
  const { data: salaryRes } = useEmployeeSalary(id!);
  const { data: payslipsRes } = useQuery({
    queryKey: ["employee-payslips", id],
    queryFn: () => apiGet<any>(`/payslips/employee/${id}`),
    enabled: !!id,
  });
  const { data: historyRes } = useQuery({
    queryKey: ["salary-history", id],
    queryFn: () => apiGet<any>(`/salary-structures/employee/${id}/history`),
    enabled: !!id,
  });
  // Delete-salary-revision confirmation state. Holds the id of the past
  // revision pending deletion (null = no dialog open).
  const [deleteSalaryId, setDeleteSalaryId] = useState<string | null>(null);
  const [deletingSalary, setDeletingSalary] = useState(false);
  async function confirmDeleteSalary() {
    if (!deleteSalaryId) return;
    setDeletingSalary(true);
    try {
      await apiDelete(`/salary-structures/employee/${id}/salary/${deleteSalaryId}`);
      await qc.invalidateQueries({ queryKey: ["salary-history", id] });
      toast.success(payrollText("Salary revision deleted"));
      setDeleteSalaryId(null);
    } catch (err: any) {
      toast.error(payrollError(err, payrollText("Failed to delete salary revision")));
    } finally {
      setDeletingSalary(false);
    }
  }
  const { data: loansRes } = useQuery({
    queryKey: ["employee-loans", id],
    queryFn: () => apiGet<any>(`/loans/employee/${id}`),
    enabled: !!id,
  });
  const updateMutation = useUpdateEmployee(id!);
  const { data: structuresRes } = useSalaryStructures();
  const { data: deptsData } = useDepartments();
  // #365 — Pull org statutory overrides so the Salary Details card can
  // mirror the cap math used by the payroll engine + SalaryAssignForm
  // preview.
  const _user = getUser();
  const { data: orgSettingsRes } = useOrgSettings(_user?.orgId ? String(_user.orgId) : "");
  const deptOptions = (deptsData?.data?.data || deptsData?.data || []).map((d: any) => ({
    value: d.name,
    label: d.name,
  }));
  const [editOpen, setEditOpen] = useState(false);
  const [salaryOpen, setSalaryOpen] = useState(false);
  const [salaryAssigning, setSalaryAssigning] = useState(false);
  const [statutoryOpen, setStatutoryOpen] = useState(false);
  const [statutorySaving, setStatutorySaving] = useState(false);
  const [bankOpen, setBankOpen] = useState(false);
  const [bankSaving, setBankSaving] = useState(false);

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="text-brand-600 h-8 w-8 animate-spin" />
      </div>
    );
  }

  const emp = empRes?.data;
  if (!emp)
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
        <div className="rounded-full bg-gray-50 p-4">
          <UserPlus className="h-7 w-7 text-gray-300" />
        </div>
        <p className="text-sm text-gray-500">{payrollText("Employee not found.")}</p>
        <Button variant="outline" size="sm" onClick={() => navigate("/employees")}>
          <ArrowLeft className="h-4 w-4" /> {payrollText("Back to Employees")}
        </Button>
      </div>
    );

  const salary = salaryRes?.data;
  const payslips = payslipsRes?.data?.data || [];
  const bankDetails =
    typeof emp.bank_details === "string" ? JSON.parse(emp.bank_details) : emp.bank_details || {};
  const taxInfo = typeof emp.tax_info === "string" ? JSON.parse(emp.tax_info) : emp.tax_info || {};
  // Newest payslip first — drives the header "Latest Net Pay" KPI and the
  // ordering of the Recent Payslips list (the raw list isn't guaranteed to be
  // sorted, so a stray older row could otherwise appear as "recent").
  const sortedPayslips = [...payslips].sort(
    (a: any, b: any) => Number(b.year) - Number(a.year) || Number(b.month) - Number(a.month),
  );
  const latestPayslip = sortedPayslips[0];
  const latestPayslipMonth = latestPayslip
    ? new Date(latestPayslip.year, latestPayslip.month - 1).toLocaleString(payrollLocale(), {
        month: "short",
        year: "numeric",
      })
    : undefined;
  // Profile-completion indicator — % of key onboarding fields populated, plus
  // the list of what's still missing so HR knows exactly what to backfill.
  const completionItems = [
    { label: payrollText("Email"), done: !!emp.email },
    { label: payrollText("Phone"), done: !!emp.phone },
    { label: payrollText("Designation"), done: !!emp.designation },
    { label: payrollText("Department"), done: !!emp.department },
    { label: payrollText("Joining date"), done: !!emp.date_of_joining },
    { label: payrollText("Employee code"), done: !!emp.employee_code },
    { label: payrollText("Bank account"), done: !!bankDetails.accountNumber },
    { label: "IFSC", done: !!bankDetails.ifscCode },
    { label: "PAN", done: !!(taxInfo.pan || taxInfo.panNumber || emp.pan) },
    { label: payrollText("Salary"), done: !!salaryRes?.data },
  ];
  const completionPct = Math.round(
    (completionItems.filter((i) => i.done).length / completionItems.length) * 100,
  );
  const missingFields = completionItems.filter((i) => !i.done).map((i) => i.label);
  const pfDetails =
    typeof emp.pf_details === "string" ? JSON.parse(emp.pf_details) : emp.pf_details || {};
  const esiDetails =
    typeof emp.esi_details === "string" ? JSON.parse(emp.esi_details) : emp.esi_details || {};
  let components = salary?.components
    ? typeof salary.components === "string"
      ? JSON.parse(salary.components)
      : salary.components
    : [];
  const currentPeriod = new Date()
    .toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
    .split("-")
    .map(Number);
  let cardCtcError: string | null = null;
  if (salary && orgSettingsRes?.data?.employerPfInCtc) {
    try {
      const storedOverrides =
        typeof salary.overrides === "string"
          ? JSON.parse(salary.overrides)
          : salary.overrides || {};
      components = allocateCtcPreview(
        components,
        Number(salary.ctc ?? salary.gross_salary) / 12,
        {
          employeeId: id!,
          year: currentPeriod[0],
          month: currentPeriod[1],
          pfDetails,
          orgOverrides: orgSettingsRes?.data,
        },
        esiDetails.isEligible !== false,
        orgSettingsRes?.data?.esiWageCeiling,
        storedOverrides,
      ).components;
    } catch (err) {
      cardCtcError = err instanceof Error ? err.message : "Unable to calculate CTC breakdown.";
      components = [];
    }
  }
  const annualGrossPreview = orgSettingsRes?.data?.employerPfInCtc
    ? components
        .filter((c: any) => c.type === "earning" || !c.type)
        .reduce((sum: number, c: any) => sum + Number(c.monthlyAmount || 0), 0) * 12
    : Number(salary?.gross_salary || 0);
  const monthlyBasic = Number(components.find((c: any) => c.code === "BASIC")?.monthlyAmount) || 0;
  const monthlyHRA = components.find((c: any) => c.code === "HRA")?.monthlyAmount || 0;
  const cardPF = computePFPreview({
    employeeId: id!,
    year: currentPeriod[0],
    month: currentPeriod[1],
    components,
    pfDetails,
    orgOverrides: orgSettingsRes?.data,
    dateOfJoining: emp.date_of_joining?.slice(0, 10),
    dateOfExit: emp.dateOfExit?.slice(0, 10),
  });
  const monthlyEPFForCard = cardPF.employeeEPF;
  const _pfOptedOut = !cardPF.isCovered;

  async function handleEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      await updateMutation.mutateAsync({
        firstName: fd.get("firstName") as string,
        lastName: fd.get("lastName") as string,
        phone: fd.get("phone") as string,
        department: fd.get("department") as string,
        designation: fd.get("designation") as string,
      });
      toast.success(payrollText("Employee updated"));
      setEditOpen(false);
      qc.invalidateQueries({ queryKey: ["employee", id] });
    } catch (err: any) {
      toast.error(payrollError(err, payrollText("Update failed")));
    }
  }

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate("/employees")}
        className="focus-visible:ring-brand-500 -mb-2 inline-flex items-center gap-1.5 rounded text-sm text-gray-500 transition-colors hover:text-gray-700 focus:outline-none focus-visible:ring-2"
      >
        <ArrowLeft className="h-4 w-4" /> {payrollText("Back to Employees")}
      </button>

      {/* Profile header — the page's single identity block / h1 hero. */}
      <Card className="overflow-hidden">
        <div className="from-brand-600 h-1.5 bg-gradient-to-r to-indigo-400" />
        <CardContent className="py-6">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
            <Avatar name={`${emp.first_name} ${emp.last_name}`} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-xl font-bold text-gray-900">
                  {emp.first_name} {emp.last_name}
                </h1>
                <Badge variant={emp.is_active ? "active" : "inactive"}>
                  {emp.is_active ? payrollText("Active") : payrollText("Inactive")}
                </Badge>
                {emp.employee_code && (
                  <span className="rounded-md bg-gray-100 px-2 py-0.5 font-mono text-xs text-gray-500">
                    {emp.employee_code}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-sm text-gray-500">
                {[emp.designation, emp.department].filter(Boolean).join(" · ") || "—"}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {emp.email && (
                  <ContactChip icon={Mail} text={emp.email} href={`mailto:${emp.email}`} />
                )}
                {emp.phone && (
                  <ContactChip icon={Phone} text={emp.phone} href={`tel:${emp.phone}`} />
                )}
                {emp.date_of_joining && (
                  <ContactChip
                    icon={Calendar}
                    text={payrollText("Joined {{date}}", { date: formatDate(emp.date_of_joining) })}
                  />
                )}
              </div>
              {/* Profile completion */}
              <div className="mt-5 max-w-md">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-gray-500">
                    {payrollText("Profile completion")}
                  </span>
                  <span className="font-semibold tabular-nums text-gray-700">{completionPct}%</span>
                </div>
                <div
                  className="h-2 w-full overflow-hidden rounded-full bg-gray-100"
                  role="progressbar"
                  aria-valuenow={completionPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={payrollText("Profile completion")}
                >
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      completionPct === 100
                        ? "bg-green-500"
                        : completionPct < 60
                          ? "bg-amber-500"
                          : "bg-brand-500",
                    )}
                    style={{ width: `${completionPct}%` }}
                  />
                </div>
                {missingFields.length > 0 && (
                  <p className="mt-1.5 text-[11px] text-gray-400">
                    {payrollText("Missing: {{value0}}{{value1}}", {
                      value0: missingFields.slice(0, 4).join(", "),
                      value1:
                        missingFields.length > 4
                          ? payrollText(", +{{count}} more", { count: missingFields.length - 4 })
                          : "",
                    })}
                  </p>
                )}
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditOpen(true)}
              className="shrink-0"
            >
              <Pencil className="h-4 w-4" /> {payrollText("Edit")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Key figures — at-a-glance summary of the most-referenced numbers. */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title={payrollText("Annual CTC")}
          value={salary ? formatCurrency(salary.ctc) : "—"}
          subtitle={salary ? payrollText("Cost to company") : payrollText("Not assigned")}
          icon={Wallet}
          accentClassName="bg-emerald-50 text-emerald-600"
        />
        <StatCard
          title={payrollText("Annual Gross")}
          value={salary && !cardCtcError ? formatCurrency(annualGrossPreview) : "—"}
          subtitle={
            cardCtcError
              ? payrollText("Review CTC allocation")
              : salary
                ? payrollText("Estimated before deductions")
                : payrollText("Not assigned")
          }
          icon={Banknote}
          accentClassName="bg-sky-50 text-sky-600"
        />
        <StatCard
          title={payrollText("Latest Net Pay")}
          value={latestPayslip ? formatCurrency(latestPayslip.net_pay) : "—"}
          subtitle={latestPayslipMonth || payrollText("No payslips yet")}
          icon={CreditCard}
          accentClassName="bg-brand-50 text-brand-600"
        />
        <StatCard
          title={payrollText("Tenure")}
          value={tenureSince(emp.date_of_joining)}
          subtitle={
            emp.date_of_joining
              ? payrollText("Since {{date}}", { date: formatDate(emp.date_of_joining) })
              : "—"
          }
          icon={Calendar}
          accentClassName="bg-amber-50 text-amber-600"
        />
      </div>

      {/* Two-column grid, items-start so short cards don't stretch. The tall
          Statutory card spans full width (below) so it never sits beside a
          short card — that pairing was the source of the big white gap. */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <SectionIcon icon={Building2} /> {payrollText("Salary Details")}
              </CardTitle>
              <Button variant="outline" size="sm" onClick={() => setSalaryOpen(true)}>
                <Wallet className="h-4 w-4" />{" "}
                {salary ? payrollText("Revise") : payrollText("Assign")}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-gray-100">
              {[
                // Annual CTC / Gross are shown in the hero KPI row above; this
                // card focuses on the monthly breakdown to avoid repeating them.
                [payrollText("Monthly Basic"), monthlyBasic ? formatCurrency(monthlyBasic) : "—"],
                [payrollText("HRA"), monthlyHRA ? formatCurrency(monthlyHRA) : "—"],
                // #365 — Show the cap-aware EPF figure HR sees on the
                // payslip and the Assign Salary preview, instead of the
                // raw 12%-of-basic value (which read as "broken" when an
                // org had pf_max_employee_contribution set).
                [
                  payrollText("Monthly EPF (Employee)"),
                  _pfOptedOut
                    ? payrollText("Not covered")
                    : monthlyEPFForCard > 0
                      ? formatCurrency(monthlyEPFForCard)
                      : "—",
                ],
                [payrollText("Monthly VPF (Employee)"), formatCurrency(cardPF.employeeVPF)],
                [payrollText("Employee Code"), emp.employee_code || "—"],
              ].map(([label, value]) => (
                <DetailRow
                  key={label}
                  label={label}
                  value={value}
                  mono={label === payrollText("Employee Code")}
                />
              ))}
            </dl>
            {cardCtcError && (
              <p role="alert" className="mt-2 text-xs text-amber-700">
                {cardCtcError}
              </p>
            )}
            {cardPF.warnings.map((warning) => (
              <p key={warning} role="alert" className="mt-2 text-xs text-amber-700">
                {warning}
              </p>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <SectionIcon icon={CreditCard} className="bg-sky-50 text-sky-600" />{" "}
              {payrollText("Bank Details")}
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setBankOpen(true)}
              aria-label={payrollText("Edit bank details")}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-gray-100">
              {[
                [payrollText("Bank Name"), bankDetails.bankName || "—"],
                [payrollText("Account Number"), bankDetails.accountNumber || "—"],
                [payrollText("IFSC Code"), bankDetails.ifscCode || "—"],
                [payrollText("Account Type"), bankDetails.accountType || payrollText("Savings")],
              ].map(([label, value]) => (
                <DetailRow
                  key={label}
                  label={label}
                  value={value}
                  mono={
                    label === payrollText("Account Number") || label === payrollText("IFSC Code")
                  }
                />
              ))}
            </dl>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <SectionIcon icon={Shield} className="bg-amber-50 text-amber-600" />{" "}
              {payrollText("Statutory")}
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setStatutoryOpen(true)}
              aria-label={payrollText("Edit statutory details")}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 md:grid-cols-3">
            {[
              {
                heading: payrollText("Tax"),
                rows: [
                  [
                    payrollText("Tax Regime"),
                    taxInfo.regime === "old"
                      ? payrollText("Old Regime")
                      : payrollText("New Regime"),
                  ],
                  [payrollText("PAN"), taxInfo.pan || "—"],
                  [
                    payrollText("Deduct TDS"),
                    taxInfo.deductTDS === false ? payrollText("No") : payrollText("Yes"),
                  ],
                  [
                    payrollText("Deduct PT"),
                    taxInfo.deductPT === false ? payrollText("No") : payrollText("Yes"),
                  ],
                  [
                    payrollText("State (PT override)"),
                    taxInfo.state || payrollText("Use org default"),
                  ],
                ],
              },
              {
                heading: payrollText("Provident Fund"),
                rows: [
                  [payrollText("UAN"), taxInfo.uan || "—"],
                  [payrollText("PF Number"), pfDetails.pfNumber || "—"],
                  [payrollText("PF Rate"), `${pfDetails.contributionRate || 12}%`],
                  [
                    payrollText("Recorded PF exclusion"),
                    pfDetails.isOptedOut || pfDetails.exclusionReason
                      ? payrollText("Yes")
                      : payrollText("No"),
                  ],
                  [
                    payrollText("Current PF coverage"),
                    cardPF.isCovered ? payrollText("Covered") : payrollText("Not covered"),
                  ],
                  [
                    payrollText("PF exclusion reason"),
                    pfDetails.exclusionReason
                      ? payrollEnum(pfDetails.exclusionReason)
                      : payrollText("Not recorded"),
                  ],
                  [
                    payrollText("Recorded EPS membership"),
                    pfDetails.isEpsMember == null
                      ? payrollText("Existing rules")
                      : pfDetails.isEpsMember
                        ? payrollText("Member")
                        : payrollText("Excluded"),
                  ],
                  [
                    payrollText("Current EPS coverage"),
                    cardPF.isEpsMember ? payrollText("Covered") : payrollText("Not covered"),
                  ],
                  [
                    payrollText("EPS exclusion reason"),
                    pfDetails.epsExclusionReason
                      ? payrollEnum(pfDetails.epsExclusionReason)
                      : payrollText("Not recorded"),
                  ],
                  [
                    payrollText("PF membership start"),
                    pfDetails.pfMembershipDate || payrollText("Not recorded"),
                  ],
                  [
                    payrollText("EPS membership start"),
                    pfDetails.epsMembershipDate || payrollText("Not recorded"),
                  ],
                  [
                    payrollText("PF eligibility review wages"),
                    pfDetails.membershipWages == null
                      ? payrollText("Not recorded")
                      : formatCurrency(pfDetails.membershipWages),
                  ],
                ],
              },
              {
                heading: "ESI",
                rows: [
                  [
                    payrollText("ESI Eligible"),
                    esiDetails.isEligible === false ? payrollText("No") : payrollText("Yes"),
                  ],
                  [payrollText("ESI Number"), esiDetails.esiNumber || "—"],
                ],
              },
            ].map((group) => (
              <div key={group.heading}>
                <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                  {group.heading}
                </h4>
                <dl className="divide-y divide-gray-100">
                  {group.rows.map(([label, value]) => (
                    <DetailRow
                      key={label}
                      label={label}
                      value={value}
                      mono={
                        label === "PAN" ||
                        label === "UAN" ||
                        label === "PF Number" ||
                        label === payrollText("ESI Number")
                      }
                    />
                  ))}
                </dl>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* YTD Summary */}
        {payslips.length > 0 &&
          (() => {
            const now = new Date();
            const fyStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
            const fyPayslips = payslips.filter(
              (p: any) => p.year > fyStart || (p.year === fyStart && p.month >= 4),
            );
            const ytdGross = fyPayslips.reduce(
              (s: number, p: any) => s + Number(p.gross_earnings || 0),
              0,
            );
            const ytdDed = fyPayslips.reduce(
              (s: number, p: any) => s + Number(p.total_deductions || 0),
              0,
            );
            const ytdNet = fyPayslips.reduce((s: number, p: any) => s + Number(p.net_pay || 0), 0);
            return (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <SectionIcon icon={TrendingUp} className="bg-emerald-50 text-emerald-600" />
                    {payrollText("YTD Summary")}
                    <span className="text-sm font-normal text-gray-400">
                      FY {fyStart}–{fyStart + 1}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-3 divide-x divide-gray-100 text-center">
                    <div className="px-2">
                      <p className="text-xs text-gray-500">{payrollText("Gross Earnings")}</p>
                      <p className="mt-1 text-lg font-bold tabular-nums text-gray-900">
                        {formatCurrency(ytdGross)}
                      </p>
                    </div>
                    <div className="px-2">
                      <p className="text-xs text-gray-500">{payrollText("Total Deductions")}</p>
                      <p className="mt-1 text-lg font-bold tabular-nums text-rose-600">
                        {formatCurrency(ytdDed)}
                      </p>
                    </div>
                    <div className="px-2">
                      <p className="text-xs text-gray-500">{payrollText("Net Pay")}</p>
                      <p className="text-brand-700 mt-1 text-lg font-bold tabular-nums">
                        {formatCurrency(ytdNet)}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-center text-xs text-gray-400">
                    {payrollText("{{value0}} payslips processed", { value0: fyPayslips.length })}
                  </p>
                </CardContent>
              </Card>
            );
          })()}

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <SectionIcon icon={CreditCard} /> {payrollText("Recent Payslips")}
            </CardTitle>
            {sortedPayslips.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => navigate("/payslips")}>
                {payrollText("View all")}
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {sortedPayslips.length === 0 ? (
              <EmptyBlock icon={CreditCard} text={payrollText("No payslips yet")} />
            ) : (
              <div className="space-y-2">
                {sortedPayslips.slice(0, 6).map((p: any) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 p-3 transition-colors hover:border-gray-200 hover:bg-gray-50"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-50 text-gray-400">
                        <Calendar className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-900">
                          {new Date(p.year, p.month - 1).toLocaleString(payrollLocale(), {
                            month: "long",
                            year: "numeric",
                          })}
                        </p>
                        <p className="text-xs tabular-nums text-gray-500">
                          {payrollText("Net {{value0}}", { value0: formatCurrency(p.net_pay) })}
                        </p>
                      </div>
                    </div>
                    <Badge variant={p.status}>{payrollEnum(p.status)}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Salary Revision History */}
      {(historyRes?.data || []).length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <SectionIcon icon={History} /> {payrollText("Salary History")}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-400">
                    <th scope="col" className="px-6 py-3 font-semibold">
                      {payrollText("Effective From")}
                    </th>
                    <th scope="col" className="px-6 py-3 font-semibold">
                      {payrollText("Structure")}
                    </th>
                    <th scope="col" className="px-6 py-3 text-right font-semibold">
                      CTC
                    </th>
                    <th scope="col" className="px-6 py-3 text-right font-semibold">
                      {payrollText("Gross")}
                    </th>
                    <th scope="col" className="px-6 py-3 font-semibold">
                      {payrollText("Status")}
                    </th>
                    <th scope="col" className="px-6 py-3 text-right font-semibold">
                      <span className="sr-only">{payrollText("Actions")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(historyRes?.data || []).map((h: any, i: number) => (
                    <tr
                      key={h.id}
                      className={cn(
                        "transition-colors hover:bg-gray-50/70",
                        i === 0 && "bg-brand-50/30",
                      )}
                    >
                      <td className="whitespace-nowrap px-6 py-3 text-gray-700">
                        {formatDate(h.effective_from)}
                      </td>
                      <td className="px-6 py-3 text-gray-700">{h.structure_name}</td>
                      <td className="whitespace-nowrap px-6 py-3 text-right font-medium tabular-nums text-gray-900">
                        {formatCurrency(h.ctc)}
                      </td>
                      <td className="whitespace-nowrap px-6 py-3 text-right tabular-nums text-gray-700">
                        {formatCurrency(h.gross_salary)}
                      </td>
                      <td className="px-6 py-3">
                        <Badge variant={h.is_active ? "active" : "inactive"}>
                          {h.is_active ? payrollText("Current") : payrollText("Previous")}
                        </Badge>
                      </td>
                      <td className="px-6 py-3 text-right">
                        {/* The current/active salary can't be deleted — revise it
                            instead. Past revisions get a delete to clean up junk. */}
                        {!h.is_active && (
                          <button
                            onClick={() => setDeleteSalaryId(h.id)}
                            className="focus-visible:ring-brand-500 rounded p-1.5 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600 focus:outline-none focus-visible:ring-2"
                            title={payrollText("Delete this salary revision")}
                            aria-label={payrollText("Delete this salary revision")}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Delete-salary-revision confirmation */}
      <Modal
        open={!!deleteSalaryId}
        onClose={() => {
          if (!deletingSalary) setDeleteSalaryId(null);
        }}
        title={payrollText("Delete salary revision?")}
        description={payrollText(
          "This permanently removes this past salary record from the history. Already-computed payslips are not affected. This cannot be undone.",
        )}
        className="max-w-md"
      >
        <div className="flex justify-end gap-3">
          <Button
            variant="outline"
            onClick={() => setDeleteSalaryId(null)}
            disabled={deletingSalary}
          >
            {payrollText("Cancel")}
          </Button>
          <Button variant="danger" onClick={confirmDeleteSalary} loading={deletingSalary}>
            {payrollText("Delete")}
          </Button>
        </div>
      </Modal>

      {/* Active Loans */}
      {(loansRes?.data?.data || []).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <SectionIcon icon={Banknote} className="bg-orange-50 text-orange-600" />{" "}
              {payrollText("Loans & Advances")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {(loansRes?.data?.data || []).map((loan: any) => {
                const paid = Number(loan.installments_paid) || 0;
                const total = Number(loan.tenure_months) || 0;
                const pct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;
                return (
                  <div
                    key={loan.id}
                    className="rounded-lg border border-gray-100 p-4 transition-colors hover:border-gray-200"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-900">
                          {loan.description}
                        </p>
                        <p className="mt-0.5 text-xs capitalize text-gray-500">
                          {payrollEnum(loan.type)} {payrollText("· EMI")}{" "}
                          <span className="tabular-nums">{formatCurrency(loan.emi_amount)}</span>
                          {payrollText(" / month")}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold tabular-nums text-orange-600">
                          {formatCurrency(loan.outstanding_amount)}
                        </p>
                        <p className="text-[11px] text-gray-400">{payrollText("outstanding")}</p>
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className="mb-1 flex items-center justify-between text-[11px] text-gray-400">
                        <span className="capitalize">{payrollEnum(loan.status)}</span>
                        <span className="tabular-nums">
                          {payrollText("{{value0}}/{{value1}} installments", {
                            value0: paid,
                            value1: total,
                          })}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                        <div
                          className="bg-brand-500 h-full rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Timeline */}
      <EmployeeTimeline
        emp={emp}
        payslips={payslips}
        salary={salary}
        history={historyRes?.data || []}
      />

      {/* Documents */}
      <EmployeeDocuments employeeId={id!} />

      {/* Notes */}
      <EmployeeNotes employeeId={id!} />

      {/* Edit Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={payrollText("Edit Employee")}
        className="max-w-lg"
      >
        <form onSubmit={handleEdit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input
              id="firstName"
              name="firstName"
              label={payrollText("First Name")}
              defaultValue={emp.first_name}
              required
            />
            <Input
              id="lastName"
              name="lastName"
              label={payrollText("Last Name")}
              defaultValue={emp.last_name}
              required
            />
          </div>
          <Input
            id="phone"
            name="phone"
            label={payrollText("Phone")}
            defaultValue={emp.phone || ""}
          />
          <div className="grid grid-cols-2 gap-4">
            {deptOptions.length > 0 ? (
              <SelectField
                id="department"
                name="department"
                label={payrollText("Department")}
                defaultValue={emp.department || ""}
                options={[
                  { value: "", label: payrollText("— Select department —") },
                  ...(deptOptions.find((d: any) => d.value === emp.department)
                    ? deptOptions
                    : [
                        {
                          value: emp.department,
                          label: payrollText("{{value0}} (current)", { value0: emp.department }),
                        },
                        ...deptOptions,
                      ]),
                ]}
                required
              />
            ) : (
              <Input
                id="department"
                name="department"
                label={payrollText("Department")}
                defaultValue={emp.department}
                required
              />
            )}
            <Input
              id="designation"
              name="designation"
              label={payrollText("Designation")}
              defaultValue={emp.designation}
              required
            />
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="outline" type="button" onClick={() => setEditOpen(false)}>
              {payrollText("Cancel")}
            </Button>
            <Button type="submit" loading={updateMutation.isPending}>
              {payrollText("Save Changes")}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Salary Assignment Modal */}
      <Modal
        open={salaryOpen}
        onClose={() => setSalaryOpen(false)}
        title={salary ? payrollText("Salary Revision") : payrollText("Assign Salary")}
        className="max-w-lg"
      >
        <SalaryAssignForm
          employeeId={id!}
          structures={(() => {
            // Endpoint returns a paginated envelope; the array is at
            // res.data.data. Tolerate a flat shape too in case the
            // endpoint is ever simplified.
            const p: any = structuresRes?.data;
            return Array.isArray(p) ? p : Array.isArray(p?.data) ? p.data : [];
          })()}
          currentCTC={salary ? Number(salary.ctc) : undefined}
          currentOverrides={(() => {
            const o = (salary as any)?.overrides;
            if (!o) return undefined;
            try {
              return typeof o === "string" ? JSON.parse(o) : o;
            } catch {
              return undefined;
            }
          })()}
          pfDetails={pfDetails}
          esiDetails={esiDetails}
          dateOfJoining={emp.date_of_joining?.slice(0, 10)}
          dateOfExit={emp.dateOfExit?.slice(0, 10)}
          taxInfo={taxInfo}
          gender={emp.gender}
          locationState={
            emp.location_state ||
            (/\b(bangalore|bengaluru)\b/i.test(emp.location_name || "") ? "KA" : undefined)
          }
          loading={salaryAssigning}
          onSubmit={async (data) => {
            setSalaryAssigning(true);
            try {
              await apiPost("/salary-structures/assign", data);
              toast.success(
                salary ? payrollText("Salary revised") : payrollText("Salary assigned"),
              );
              setSalaryOpen(false);
              qc.invalidateQueries({ queryKey: ["employee-salary", id] });
            } catch (err: any) {
              toast.error(payrollError(err, payrollText("Failed")));
            } finally {
              setSalaryAssigning(false);
            }
          }}
          onCancel={() => setSalaryOpen(false)}
        />
      </Modal>

      {/* Bank Details Modal */}
      <Modal
        open={bankOpen}
        onClose={() => setBankOpen(false)}
        title={payrollText("Edit Bank Details")}
        className="max-w-lg"
      >
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const bankName = (fd.get("bankName") as string) || "";
            // Letters (incl. accented), spaces, and . , & -
            const BANK_NAME_REGEX = /^[\p{L}\s.,&-]+$/u;
            if (!BANK_NAME_REGEX.test(bankName)) {
              toast.error(payrollText("Bank name must only contain letters, spaces, and . , & -"));
              return;
            }
            // #354 — IFSC: 11 chars, uppercase, 5th char must be 0.
            // RBI standard: 4 letters + "0" + 6 alphanumeric. Mirrors the
            // server-side validation in bank-file.service so HR sees the
            // problem on submit instead of when the bank file is generated.
            // #374 — IFSC is optional during initial onboarding (HR may
            // capture the account number first and circle back for IFSC
            // once the employee shares it), so only enforce the format
            // when a value was actually entered. Empty saves still go
            // through and the server-side bank-file generator will block
            // bank files for employees with no IFSC, which is the right
            // place to gate disbursal.
            const ifscRaw = (fd.get("ifscCode") as string) || "";
            const ifscCode = ifscRaw.toUpperCase().trim();
            const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
            if (ifscCode && !IFSC_REGEX.test(ifscCode)) {
              toast.error(
                payrollText(
                  "IFSC must be 11 characters: 4 letters + '0' + 6 letters/digits (e.g. HDFC0001234).",
                ),
              );
              return;
            }
            setBankSaving(true);
            try {
              await apiPut(`/employees/${id}/bank-details`, {
                bankName,
                accountNumber: fd.get("accountNumber") as string,
                ifscCode,
                accountType: fd.get("accountType") as string,
              });
              toast.success(payrollText("Bank details updated"));
              setBankOpen(false);
              qc.invalidateQueries({ queryKey: ["employee", id] });
            } catch (err: any) {
              toast.error(payrollError(err, payrollText("Update failed")));
            } finally {
              setBankSaving(false);
            }
          }}
        >
          <Input
            id="bankName"
            name="bankName"
            label={payrollText("Bank Name")}
            defaultValue={bankDetails.bankName || ""}
            placeholder={payrollText("e.g. HDFC Bank")}
            pattern="^[A-Za-z\u00C0-\u024F\s.,&\-]+$"
            title={payrollText("Letters, spaces, and . , & - only (no numbers)")}
            required
          />
          <Input
            id="accountNumber"
            name="accountNumber"
            label={payrollText("Account Number")}
            defaultValue={bankDetails.accountNumber || ""}
            placeholder="e.g. 1234567890"
            required
          />
          <Input
            id="ifscCode"
            name="ifscCode"
            label={payrollText("IFSC Code")}
            defaultValue={bankDetails.ifscCode || ""}
            placeholder={payrollText("e.g. HDFC0001234")}
            // #374 — Three things were quietly breaking IFSC entry that #354
            // shipped:
            //   1. HTML5 `pattern` is implicitly anchored with ^(?:...)$, so
            //      the explicit ^…$ in the regex turned into ^(?:^…$)$ at the
            //      browser level. The trailing $$ never matches, so EVERY
            //      value (including a perfectly valid HDFC0001234) failed
            //      the constraint and the Save button reported a format
            //      error.
            //   2. The lowercase->uppercase coercion ran in onChange AFTER
            //      the browser had already evaluated the pattern against the
            //      lowercase keystroke, so typing "abcd0..." flagged a
            //      pattern mismatch even though the field would have been
            //      valid the moment the user blurred.
            //   3. minLength=11 + required made the field reject "" outright,
            //      but onboarding flows want to save bank rows incrementally
            //      (account number now, IFSC later). Make IFSC optional and
            //      only validate the format when something is actually typed.
            pattern="[A-Za-z]{4}0[A-Za-z0-9]{6}"
            maxLength={11}
            title={payrollText(
              "IFSC must be 11 characters: 4 letters + '0' + 6 letters/digits (e.g. HDFC0001234)",
            )}
            // Use `input` via onInput to coerce uppercase BEFORE the browser
            // re-evaluates validity for the next keystroke. Preserve the
            // caret so the user doesn't get bounced to the end of the field
            // on every keypress.
            onInput={(e) => {
              const el = e.currentTarget;
              const start = el.selectionStart;
              const end = el.selectionEnd;
              const upper = el.value.toUpperCase();
              if (el.value !== upper) {
                el.value = upper;
                if (start !== null && end !== null) {
                  el.setSelectionRange(start, end);
                }
              }
            }}
          />
          <SelectField
            id="accountType"
            name="accountType"
            label={payrollText("Account Type")}
            defaultValue={bankDetails.accountType || "savings"}
            options={[
              { value: "savings", label: payrollText("Savings") },
              { value: "current", label: payrollText("Current") },
              { value: "salary", label: payrollText("Salary Account") },
            ]}
          />
          <div className="flex justify-end gap-3">
            <Button variant="outline" type="button" onClick={() => setBankOpen(false)}>
              {payrollText("Cancel")}
            </Button>
            <Button type="submit" loading={bankSaving}>
              {payrollText("Save Bank Details")}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Statutory Config Modal */}
      <Modal
        open={statutoryOpen}
        onClose={() => setStatutoryOpen(false)}
        title={payrollText("Edit Statutory Details")}
        className="max-w-lg"
      >
        <form
          className="space-y-5"
          onSubmit={async (e) => {
            e.preventDefault();
            setStatutorySaving(true);
            const fd = new FormData(e.currentTarget);
            try {
              await Promise.all([
                apiPut(`/employees/${id}/tax-info`, {
                  pan: (fd.get("pan") as string) || taxInfo.pan,
                  uan: (fd.get("uan") as string) || taxInfo.uan,
                  regime: fd.get("regime") as string,
                  // Per-employee deduction toggles (default true). The
                  // payroll compute reads these and skips the deduction
                  // when false. State override applies only to PT slab
                  // lookup -- empty means "use the org's primary state".
                  deductTDS: fd.get("deductTDS") === "true",
                  deductPT: fd.get("deductPT") === "true",
                  state: ((fd.get("ptState") as string) || "").trim() || null,
                }),
                apiPut(`/employees/${id}/pf-details`, {
                  ...pfDetails,
                  ...readPFMembershipFields(fd),
                  pfNumber: fd.get("pfNumber") as string,
                  contributionRate: fd.get("pfRate") === "" ? 12 : Number(fd.get("pfRate")),
                  isOptedOut: fd.get("pfOptOut") === "true",
                }),
                apiPut(`/employees/${id}/esi-details`, {
                  isEligible: fd.get("esiEligible") === "true",
                  esiNumber: fd.get("esiNumber") as string,
                  dispensary: fd.get("esiDispensary") as string,
                }),
              ]);
              toast.success(payrollText("Statutory details updated"));
              setStatutoryOpen(false);
              qc.invalidateQueries({ queryKey: ["employee", id] });
            } catch (err: any) {
              toast.error(payrollError(err, payrollText("Update failed")));
            } finally {
              setStatutorySaving(false);
            }
          }}
        >
          <div>
            <h3 className="mb-2 text-sm font-semibold text-gray-700">{payrollText("Tax")}</h3>
            <div className="grid grid-cols-2 gap-3">
              <Input
                id="pan"
                name="pan"
                label="PAN"
                defaultValue={taxInfo.pan || ""}
                placeholder={payrollText("ABCDE1234F")}
                maxLength={10}
                pattern="[A-Z]{5}[0-9]{4}[A-Z]{1}"
                title={payrollText(
                  "PAN must be 10 characters: 5 letters, 4 digits, 1 letter (e.g., ABCDE1234F)",
                )}
                onChange={(e) => {
                  e.currentTarget.value = e.currentTarget.value.toUpperCase();
                }}
              />
              <SelectField
                id="regime"
                name="regime"
                label={payrollText("Tax Regime")}
                defaultValue={taxInfo.regime || "new"}
                options={[
                  { value: "new", label: payrollText("New Regime (Default)") },
                  { value: "old", label: payrollText("Old Regime") },
                ]}
              />
              <SelectField
                id="deductTDS"
                name="deductTDS"
                label={payrollText("Deduct TDS?")}
                defaultValue={taxInfo.deductTDS === false ? "false" : "true"}
                options={[
                  { value: "true", label: payrollText("Yes — withhold monthly TDS") },
                  { value: "false", label: payrollText("No — skip TDS for this employee") },
                ]}
              />
              <SelectField
                id="deductPT"
                name="deductPT"
                label={payrollText("Deduct Professional Tax?")}
                defaultValue={taxInfo.deductPT === false ? "false" : "true"}
                options={[
                  { value: "true", label: payrollText("Yes — apply state slab") },
                  { value: "false", label: payrollText("No — no PT (e.g. Delhi/Haryana)") },
                ]}
              />
              <SelectField
                id="ptState"
                name="ptState"
                label={payrollText("State for PT (override)")}
                defaultValue={taxInfo.state || ""}
                options={[
                  { value: "", label: payrollText("Use work location / org default") },
                  ...INDIA_PT_STATES,
                ]}
              />
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-gray-700">
              {payrollText("Provident Fund")}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <Input id="uan" name="uan" label="UAN" defaultValue={taxInfo.uan || ""} />
              <Input
                id="pfNumber"
                name="pfNumber"
                label={payrollText("PF Number")}
                defaultValue={pfDetails.pfNumber || ""}
              />
              <Input
                id="pfRate"
                name="pfRate"
                label={payrollText("PF Rate (%)")}
                type="number"
                min="0"
                max="100"
                step="0.01"
                defaultValue={String(pfDetails.contributionRate ?? 12)}
              />
              <SelectField
                id="pfOptOut"
                name="pfOptOut"
                label={payrollText("Recorded PF exclusion?")}
                defaultValue={pfDetails.isOptedOut || pfDetails.exclusionReason ? "true" : "false"}
                options={[
                  { value: "false", label: payrollText("No recorded exclusion") },
                  { value: "true", label: payrollText("Yes — specify recorded reason") },
                ]}
              />
              <PFMembershipFields details={pfDetails} />
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-gray-700">ESI</h3>
            <div className="grid grid-cols-2 gap-3">
              <SelectField
                id="esiEligible"
                name="esiEligible"
                label={payrollText("ESI Eligible?")}
                defaultValue={esiDetails.isEligible === false ? "false" : "true"}
                options={[
                  { value: "true", label: payrollText("Yes") },
                  { value: "false", label: payrollText("No") },
                ]}
              />
              <Input
                id="esiNumber"
                name="esiNumber"
                label={payrollText("ESI Number")}
                defaultValue={esiDetails.esiNumber || ""}
              />
              <Input
                id="esiDispensary"
                name="esiDispensary"
                label={payrollText("Dispensary")}
                defaultValue={esiDetails.dispensary || ""}
              />
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="outline" type="button" onClick={() => setStatutoryOpen(false)}>
              {payrollText("Cancel")}
            </Button>
            <Button type="submit" loading={statutorySaving}>
              {payrollText("Save Statutory Details")}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function EmployeeDocuments({ employeeId }: { employeeId: string }) {
  usePayrollLanguage();
  const [uploading, setUploading] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const qc = useQueryClient();

  const { data: docsRes, isLoading } = useQuery({
    queryKey: ["employee-documents", employeeId],
    queryFn: () => apiGet<any>(`/uploads/employees/${employeeId}/documents`),
    enabled: !!employeeId,
  });
  const docs = docsRes?.data?.data || [];

  const DOC_TYPES = [
    { value: "aadhaar", label: payrollText("Aadhaar Card") },
    { value: "pan", label: payrollText("PAN Card") },
    { value: "offer_letter", label: payrollText("Offer Letter") },
    { value: "id_proof", label: payrollText("ID Proof") },
    { value: "address_proof", label: payrollText("Address Proof") },
    { value: "education", label: payrollText("Education Certificate") },
    { value: "experience", label: payrollText("Experience Letter") },
    { value: "other", label: payrollText("Other") },
  ];

  async function handleUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const file = fd.get("file") as File;
    if (!file || !file.size) {
      toast.error(payrollText("Select a file"));
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("name", (fd.get("docName") as string) || file.name);
      formData.append("type", fd.get("docType") as string);
      await api.post(`/uploads/employees/${employeeId}/documents`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success(payrollText("Document uploaded"));
      setShowUpload(false);
      qc.invalidateQueries({ queryKey: ["employee-documents", employeeId] });
    } catch (err: any) {
      toast.error(payrollError(err, payrollText("Upload failed")));
    } finally {
      setUploading(false);
    }
  }

  async function handleVerify(docId: string) {
    try {
      await apiPost(`/uploads/employees/${employeeId}/documents/${docId}/verify`);
      toast.success(payrollText("Document verified"));
      qc.invalidateQueries({ queryKey: ["employee-documents", employeeId] });
    } catch {
      toast.error(payrollText("Failed to verify"));
    }
  }

  async function handleDelete(docId: string) {
    try {
      await apiDelete(`/uploads/employees/${employeeId}/documents/${docId}`);
      toast.success(payrollText("Document deleted"));
      qc.invalidateQueries({ queryKey: ["employee-documents", employeeId] });
    } catch {
      toast.error(payrollText("Failed to delete"));
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <SectionIcon icon={FileText} className="bg-sky-50 text-sky-600" />{" "}
            {payrollText("Documents")}
          </CardTitle>
          <Button variant="outline" size="sm" onClick={() => setShowUpload(true)}>
            <Upload className="h-4 w-4" /> {payrollText("Upload")}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-4">
            <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
          </div>
        ) : docs.length === 0 ? (
          <EmptyBlock icon={FileText} text={payrollText("No documents uploaded yet")} />
        ) : (
          <div className="space-y-2">
            {docs.map((doc: any) => (
              <div
                key={doc.id}
                className="group flex items-center justify-between rounded-lg border border-gray-100 p-3"
              >
                <div className="flex items-center gap-3">
                  <FileText className="h-5 w-5 text-gray-400" />
                  <div>
                    <a
                      // #355 — Build the document URL robustly. The previous
                      // version stripped only "/api/v1" from VITE_API_URL,
                      // which produced "/uploads/<file>" when the env var
                      // was unset (dev) and the host:port-prefixed URL when
                      // it pointed at an absolute API host (prod). Both
                      // worked when the SPA and API shared a host, but
                      // when the API is on a different subdomain (or the
                      // SPA is being viewed from a CDN that lacks a static
                      // /uploads route), opening the link landed on the
                      // SPA's catch-all 404. Rebuild the absolute URL when
                      // VITE_API_URL is absolute, otherwise use the
                      // current origin — matches what `apiGet` does for
                      // every other request.
                      href={(() => {
                        const apiBase = (import.meta.env.VITE_API_URL || "/api/v1").replace(
                          /\/api\/v1\/?$/,
                          "",
                        );
                        const fileUrl = String(doc.file_url || "");
                        if (/^https?:\/\//i.test(fileUrl)) return fileUrl;
                        if (/^https?:\/\//i.test(apiBase)) return `${apiBase}${fileUrl}`;
                        // Relative API base — fall back to current origin so
                        // the new tab navigates somewhere that can serve the
                        // file (or at least returns a real 404, not the
                        // SPA's catch-all "page not found").
                        return `${window.location.origin}${fileUrl}`;
                      })()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-brand-600 text-sm font-medium hover:underline"
                    >
                      {doc.name}
                    </a>
                    <p className="text-xs capitalize text-gray-400">
                      {payrollEnum(doc.type)} &middot; {formatDate(doc.created_at)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {doc.is_verified ? (
                    <Badge variant="approved">
                      <CheckCircle className="mr-1 h-3 w-3" /> {payrollText("Verified")}
                    </Badge>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleVerify(doc.id)}
                      className="text-green-600"
                      aria-label={payrollText("Verify {{value0}}", { value0: doc.name })}
                    >
                      <CheckCircle className="h-4 w-4" />
                    </Button>
                  )}
                  <button
                    onClick={() => handleDelete(doc.id)}
                    aria-label={payrollText("Delete {{value0}}", { value0: doc.name })}
                    className="focus-visible:ring-brand-500 rounded p-1 text-gray-400 opacity-0 transition hover:text-red-500 focus:opacity-100 focus:outline-none focus-visible:opacity-100 focus-visible:ring-2 group-hover:opacity-100"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <Modal
          open={showUpload}
          onClose={() => setShowUpload(false)}
          title={payrollText("Upload Document")}
          className="max-w-md"
        >
          <form onSubmit={handleUpload} className="space-y-4">
            <SelectField
              id="docType"
              name="docType"
              label={payrollText("Document Type")}
              options={DOC_TYPES}
            />
            <Input
              id="docName"
              name="docName"
              label={payrollText("Document Name")}
              placeholder={payrollText("e.g. Aadhaar front")}
            />
            <div>
              <label htmlFor="docFile" className="mb-1 block text-sm font-medium text-gray-700">
                {payrollText("File")}
              </label>
              <input
                id="docFile"
                type="file"
                name="file"
                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                required
                aria-describedby="docFileHint"
                className="file:bg-brand-50 file:text-brand-700 w-full rounded-lg border border-gray-200 p-2 text-sm file:mr-3 file:rounded file:border-0 file:px-3 file:py-1 file:text-sm file:font-medium"
              />
              <p id="docFileHint" className="mt-1 text-xs text-gray-400">
                {payrollText("PDF, JPG, PNG, DOC up to 10MB")}
              </p>
            </div>
            <div className="flex justify-end gap-3">
              <Button variant="outline" type="button" onClick={() => setShowUpload(false)}>
                {payrollText("Cancel")}
              </Button>
              <Button type="submit" loading={uploading}>
                {payrollText("Upload")}
              </Button>
            </div>
          </form>
        </Modal>
      </CardContent>
    </Card>
  );
}

function EmployeeTimeline({
  emp,
  payslips,
  salary,
  history,
}: {
  emp: any;
  payslips: any[];
  salary: any;
  history: any[];
}) {
  usePayrollLanguage();
  const events: {
    date: string;
    label: string;
    type: "join" | "salary" | "payslip" | "revision";
  }[] = [];

  // Joining event
  events.push({
    date: emp.date_of_joining,
    label: payrollText("Joined as {{value0}} in {{value1}}", {
      value0: emp.designation,
      value1: emp.department,
    }),
    type: "join",
  });

  // Salary revisions
  for (const h of history) {
    events.push({
      date: h.effective_from,
      label: payrollText("Salary revised to {{value0}}/yr ({{value1}})", {
        value0: formatCurrency(h.ctc),
        value1: h.structure_name,
      }),
      type: "revision",
    });
  }

  // Recent payslips
  for (const p of payslips.slice(0, 3)) {
    const d = new Date(p.year, p.month - 1, 28).toISOString();
    events.push({
      date: d,
      label: payrollText("Payslip: {{value0}} net ({{value1}})", {
        value0: formatCurrency(p.net_pay),
        value1: new Date(p.year, p.month - 1).toLocaleString(payrollLocale(), {
          month: "short",
          year: "numeric",
        }),
      }),
      type: "payslip",
    });
  }

  events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  if (events.length <= 1) return null;

  const typeStyle: Record<string, { icon: any; chip: string }> = {
    join: { icon: UserPlus, chip: "bg-emerald-50 text-emerald-600" },
    salary: { icon: Wallet, chip: "bg-brand-50 text-brand-600" },
    payslip: { icon: CreditCard, chip: "bg-sky-50 text-sky-600" },
    revision: { icon: TrendingUp, chip: "bg-amber-50 text-amber-600" },
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <SectionIcon icon={Calendar} /> {payrollText("Timeline")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="relative">
          {events.slice(0, 10).map((event, i, arr) => {
            const style = typeStyle[event.type] || typeStyle.join;
            const Icon = style.icon;
            const isLast = i === arr.length - 1;
            return (
              <li key={i} className="relative flex gap-3 pb-5 last:pb-0">
                {/* Rail connecting the event bubbles. */}
                {!isLast && (
                  <span className="absolute left-[15px] top-8 h-[calc(100%-1.5rem)] w-px bg-gray-100" />
                )}
                <span
                  className={cn(
                    "z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-white",
                    style.chip,
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <div className="pt-1">
                  <p className="text-sm text-gray-800">{event.label}</p>
                  <p className="text-xs text-gray-400">{formatDate(event.date)}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

function EmployeeNotes({ employeeId }: { employeeId: string }) {
  usePayrollLanguage();
  const [content, setContent] = useState("");
  const [category, setCategory] = useState("general");
  const [submitting, setSubmitting] = useState(false);
  const qc = useQueryClient();
  const { data: notesRes, isLoading } = useQuery({
    queryKey: ["employee-notes", employeeId],
    queryFn: () => apiGet<any>(`/employees/${employeeId}/notes`),
    enabled: !!employeeId,
  });
  const notes = notesRes?.data || [];

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) return;
    setSubmitting(true);
    try {
      await apiPost(`/employees/${employeeId}/notes`, { content, category });
      setContent("");
      toast.success(payrollText("Note added"));
      qc.invalidateQueries({ queryKey: ["employee-notes", employeeId] });
    } catch {
      toast.error(payrollText("Failed to add note"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(noteId: string) {
    try {
      await apiDelete(`/employees/${employeeId}/notes/${noteId}`);
      qc.invalidateQueries({ queryKey: ["employee-notes", employeeId] });
      toast.success(payrollText("Note deleted"));
    } catch {
      toast.error(payrollText("Failed to delete"));
    }
  }

  const categoryColors: Record<string, string> = {
    general: "bg-gray-100 text-gray-700",
    performance: "bg-blue-100 text-blue-700",
    hr: "bg-purple-100 text-purple-700",
    finance: "bg-green-100 text-green-700",
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <SectionIcon icon={StickyNote} className="bg-purple-50 text-purple-600" />{" "}
          {payrollText("Notes")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleAdd} className="mb-4 flex gap-2">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label={payrollText("Note category")}
            className="focus:border-brand-500 focus:ring-brand-500 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-1"
          >
            <option value="general">{payrollText("General")}</option>
            <option value="performance">{payrollText("Performance")}</option>
            <option value="hr">HR</option>
            <option value="finance">{payrollText("Finance")}</option>
          </select>
          <input
            type="text"
            placeholder={payrollText("Add a note...")}
            aria-label={payrollText("Add a note")}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="focus:border-brand-500 focus:ring-brand-500 flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-1"
          />
          <Button
            type="submit"
            size="sm"
            loading={submitting}
            disabled={!content.trim()}
            aria-label={payrollText("Add note")}
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>

        {isLoading ? (
          <div className="flex justify-center py-4">
            <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
          </div>
        ) : notes.length === 0 ? (
          <EmptyBlock icon={StickyNote} text={payrollText("No notes yet")} />
        ) : (
          <div className="space-y-3">
            {notes.map((note: any) => (
              <div
                key={note.id}
                className="group flex items-start gap-3 rounded-lg border border-gray-100 p-3"
              >
                <div className="flex-1">
                  <div className="mb-1 flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-900">
                      {note.author_first_name} {note.author_last_name}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${categoryColors[note.category] || categoryColors.general}`}
                    >
                      {note.category}
                    </span>
                    <span className="text-xs text-gray-400">{formatDate(note.created_at)}</span>
                  </div>
                  <p className="text-sm text-gray-700">{note.content}</p>
                </div>
                <button
                  onClick={() => handleDelete(note.id)}
                  aria-label={payrollText("Delete note")}
                  className="focus-visible:ring-brand-500 rounded p-1 text-gray-400 opacity-0 transition hover:text-red-500 focus:opacity-100 focus:outline-none focus-visible:opacity-100 focus-visible:ring-2 group-hover:opacity-100"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function SalaryAssignForm({
  employeeId,
  structures,
  currentCTC,
  currentOverrides,
  locationState,
  gender,
  pfDetails,
  esiDetails,
  dateOfJoining,
  dateOfExit,
  taxInfo,
  loading,
  onSubmit,
  onCancel,
}: {
  employeeId: string;
  structures: any[];
  currentCTC?: number;
  currentOverrides?: Record<string, number>;
  pfDetails?: Partial<PFDetails>;
  esiDetails?: { isEligible?: boolean };
  dateOfJoining?: string;
  dateOfExit?: string;
  locationState?: string;
  gender?: string;
  taxInfo?: {
    deductPT?: boolean;
    deductTDS?: boolean;
    state?: string;
    regime?: "old" | "new";
    pan?: string;
  };
  loading: boolean;
  onSubmit: (data: any) => void;
  onCancel: () => void;
}) {
  usePayrollLanguage();
  const [structureId, setStructureId] = useState(structures[0]?.id || "");
  const [ctc, setCTC] = useState(currentCTC || 0);
  const todayStr = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const [effectiveFrom, setEffectiveFrom] = useState<string>(todayStr);
  // Per-employee component pins: { componentCode: monthlyAmount }. Pinning a
  // component fixes its ₹ / month; the rest auto-adjust to keep gross exact.
  // Pre-filled from the current salary so a revise doesn't silently drop pins.
  const [overrides, setOverrides] = useState<Record<string, number>>(currentOverrides || {});

  // Use the same statutory rules and organization settings as payroll.
  const user = getUser();
  const { data: orgSettingsRes } = useOrgSettings(user?.orgId ? String(user.orgId) : "");
  const orgSettings = orgSettingsRes?.data;

  // Pull the selected structure's components so the preview reflects what the
  // server will actually compute (including Balance, percentage chains, etc.).
  const { data: compsRes } = useQuery({
    queryKey: ["salary-structure-components", structureId],
    queryFn: () => apiGet<any>(`/salary-structures/${structureId}/components`),
    enabled: !!structureId,
  });
  const definitions: ResolverComponent[] = (compsRes?.data?.data || []).map((c: any) => ({
    code: c.code,
    name: c.name,
    type: c.type,
    calculationType: c.calculation_type,
    value: Number(c.value) || 0,
    percentageOf: c.percentage_of || undefined,
  }));

  const previewDate =
    effectiveFrom >= "1900-01-01" && effectiveFrom <= "9998-12-31" ? effectiveFrom : todayStr;
  const [previewYear, previewMonth] = previewDate.split("-").map(Number);
  const employerPfInCtc = !!orgSettings?.employerPfInCtc;
  const resolvePreview = () => {
    const initial = resolveSalaryComponents(definitions, ctc, { overrides });
    if (!employerPfInCtc) return initial;
    return allocateCtcPreview(
      initial,
      ctc / 12,
      {
        employeeId,
        year: previewYear,
        month: previewMonth,
        pfDetails,
        orgOverrides: orgSettings,
      },
      esiDetails?.isEligible !== false,
      orgSettings?.esiWageCeiling,
      overrides,
    ).components;
  };

  // The resolver returns each component with its `type` ("earning" /
  // "deduction" / "reimbursement"). Older code lumped all rows together
  // under "Monthly Breakdown" AND summed everything into Monthly Gross,
  // so a structure with WELFARE / CANTEEN deductions showed those as
  // earnings and inflated gross by their value. Track the type and
  // bucket properly below.
  let resolved: {
    code: string;
    name: string;
    type: "earning" | "deduction" | "reimbursement";
    monthlyAmount: number;
  }[] = [];
  let resolveError: string | null = null;
  // #359 — Hide intermediate "components exceed CTC" / "balance underflow"
  // errors while the user is still typing a small number into the CTC
  // field (e.g. typed "1", "12", "120", before reaching "120000"). Only
  // surface a resolver error once the CTC is at least ₹12,000/year
  // (₹1,000 / month) -- below that the structure can't possibly fit
  // realistic component values and the error is just typing noise.
  if (ctc >= 12000 && definitions.length) {
    try {
      resolved = resolvePreview();
    } catch (err) {
      resolveError = err instanceof Error ? err.message : "Could not compute breakdown.";
    }
  } else if (ctc > 0 && definitions.length) {
    // Try resolving silently — show the breakdown if it works, but don't
    // surface a typing-time error.
    try {
      resolved = resolvePreview();
    } catch {
      /* swallow */
    }
  }
  const earningRows = resolved.filter((c) => c.type === "earning");
  const reimbursementRows = resolved.filter((c) => c.type === "reimbursement");
  const previewPF = computePFPreview({
    employeeId,
    year: previewYear,
    month: previewMonth,
    components: resolved,
    pfDetails,
    dateOfJoining,
    dateOfExit,
    orgOverrides: orgSettings,
  });
  // Statutory PF is shown once, from the same calculation used by payroll.
  const deductionRows = resolved.filter((c) => {
    const code = c.code.toUpperCase().replace(/[^A-Z]/g, "");
    if (employerPfInCtc && code.includes("ESI")) return false;
    return (
      c.type === "deduction" &&
      !(
        code.includes("EPF") ||
        code === "PF" ||
        code.startsWith("PFE") ||
        code.startsWith("PFC") ||
        code === "VPF"
      )
    );
  });
  const monthlyGross = earningRows.reduce((sum, c) => sum + c.monthlyAmount, 0);
  const monthlyStructureDeductions = deductionRows.reduce((sum, c) => sum + c.monthlyAmount, 0);
  const monthlyReimbursements = reimbursementRows.reduce((sum, c) => sum + c.monthlyAmount, 0);
  const monthlyEPF = previewPF.employeeEPF;
  // Use the same state, period and employee gender as payroll.
  const ptDeducted = taxInfo?.deductPT !== false && !orgSettings?.ptDisabled;
  const monthlyPT = ptDeducted
    ? professionalTaxAmount(
        taxInfo?.state || locationState || orgSettings?.state || "KA",
        monthlyGross,
        previewMonth,
        previewYear,
        gender,
      )
    : 0;
  const monthlyEmployerEPS = previewPF.employerEPS;
  const monthlyEmployerEPF = previewPF.employerEPF;
  const monthlyEDLI = previewPF.edliCharges;
  const monthlyPFAdmin = previewPF.adminCharges;
  const esi = previewESI(
    monthlyGross,
    esiDetails?.isEligible !== false,
    orgSettings?.esiWageCeiling,
  );
  if (!employerPfInCtc && deductionRows.some((c) => c.code.toUpperCase().includes("ESI"))) {
    esi.employee = 0;
    esi.employer = 0;
  }
  const totalEmployerContribution = previewPF.totalEmployer + esi.employer;

  const tdsEnabled = taxInfo?.deductTDS !== false;
  const taxInput = {
    employeeId,
    regime: taxInfo?.regime || "new",
    annualGross: monthlyGross * 12,
    basicAnnual: (resolved.find((c) => c.code === "BASIC")?.monthlyAmount || 0) * 12,
    hraAnnual: (resolved.find((c) => c.code === "HRA")?.monthlyAmount || 0) * 12,
    employeePfAnnual: previewPF.totalEmployee * 12,
    rentPaidAnnual: 0,
    isMetroCity: false,
    declarations: [],
    panNumber: taxInfo?.pan || null,
  };
  const tdsPreview = useQuery({
    queryKey: ["salary-revision-tds", taxInput],
    queryFn: () => apiPost<any>("/tax/calculator/simulate", taxInput),
    enabled: tdsEnabled && monthlyGross > 0 && !resolveError,
    staleTime: 30000,
  });
  const monthlyTds = tdsEnabled ? Number(tdsPreview.data?.data?.monthlyTds || 0) : 0;
  const netPreviewReady = !tdsEnabled || (tdsPreview.isSuccess && !tdsPreview.isFetching);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Don't pre-compute components — let the server resolve from the structure
    // so the math stays in one place (and `balance` is honored authoritatively).
    onSubmit({
      employeeId,
      structureId,
      ctc,
      effectiveFrom,
      // Per-employee pins (only send when set); the server re-resolves + validates.
      ...(Object.keys(overrides).length ? { overrides } : {}),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <SelectField
        id="structure"
        label={payrollText("Salary Structure")}
        value={structureId}
        onChange={(e) => setStructureId(e.target.value)}
        options={structures.map((s: any) => ({ value: s.id, label: s.name }))}
      />

      <Input
        id="ctc"
        label={payrollText("Annual CTC (₹)")}
        type="number"
        // #359 — Keep the input fully controlled with a string value so
        // React doesn't flip from "uncontrolled" (value="") to
        // "controlled" (value=number) when the user types into an
        // empty field. The previous `value={ctc || ""}` mixed a string
        // and a number which surfaced a React warning + on some
        // browsers the field briefly cleared mid-keystroke.
        // Coerce defensively so partial/invalid input ("12.", "1e",
        // etc.) doesn't throw downstream when the resolver runs.
        value={ctc > 0 ? String(ctc) : ""}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === "") {
            setCTC(0);
            return;
          }
          const n = Number(raw);
          setCTC(Number.isFinite(n) && n >= 0 ? n : 0);
        }}
        min={0}
        // step={1} (not 1000) — a 1000-step makes the browser's native
        // number validation reject any CTC that isn't a round thousand
        // (e.g. "823392" → "the two nearest valid values are 823000 and
        // 824000"). HR enters exact negotiated CTCs, so allow any whole
        // rupee value.
        step={1}
        placeholder="e.g. 1200000"
        required
      />

      {ctc > 0 && (
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
          <h4 className="mb-3 text-sm font-semibold text-gray-700">
            {payrollText("Monthly Breakdown (from structure)")}
          </h4>
          {resolveError ? (
            <p className="text-sm text-red-600">{resolveError}</p>
          ) : resolved.length === 0 ? (
            <p className="text-sm text-gray-400">
              {payrollText("Select a structure to see the breakdown.")}
            </p>
          ) : (
            <div className="space-y-2">
              {/* Earnings — each row can be pinned to a fixed ₹ / month for this
                  employee; the non-pinned "% of gross" earnings auto-adjust so
                  gross stays exact. Blank pin = follow the structure %. */}
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wide text-gray-400">
                <span>{payrollText("Component")}</span>
                <span className="flex items-center gap-2">
                  <span className="w-24 text-right">{payrollText("Pin ₹ / month")}</span>
                  <span className="w-24 text-right">{payrollText("Amount")}</span>
                </span>
              </div>
              {earningRows.map((c) => {
                const pinned = overrides[c.code] !== undefined;
                return (
                  <div key={c.code} className="flex items-center justify-between gap-2 text-sm">
                    <span className="flex-1 text-gray-500">{c.name}</span>
                    <input
                      type="number"
                      min={0}
                      placeholder={payrollText("auto")}
                      title={payrollText(
                        "Pin a fixed ₹ / month for this employee; blank follows the structure %",
                      )}
                      value={pinned ? String(overrides[c.code]) : ""}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const n = Number(raw);
                        setOverrides((o) => {
                          const next = { ...o };
                          if (raw === "" || !Number.isFinite(n) || n <= 0) delete next[c.code];
                          else next[c.code] = Math.round(n);
                          return next;
                        });
                      }}
                      className={`focus:ring-brand-200 w-24 rounded border px-2 py-1 text-right text-xs focus:outline-none focus:ring-1 ${
                        pinned ? "border-brand-400 bg-brand-50" : "border-gray-200 bg-white"
                      }`}
                    />
                    <span className="w-24 text-right font-medium text-gray-900">
                      {formatCurrency(c.monthlyAmount)}
                    </span>
                  </div>
                );
              })}
              <div className="flex justify-between border-t border-gray-200 pt-2 text-sm font-semibold">
                <span>{payrollText("Monthly Gross")}</span>
                <span>{formatCurrency(monthlyGross)}</span>
              </div>

              {/* Reimbursements -- on top of gross, not taxable wages */}
              {reimbursementRows.length > 0 && (
                <>
                  <div className="pt-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                    {payrollText("Reimbursements")}
                  </div>
                  {reimbursementRows.map((c) => (
                    <div key={c.code} className="flex justify-between text-sm">
                      <span className="text-gray-500">{c.name}</span>
                      <span className="font-medium text-emerald-700">
                        +{formatCurrency(c.monthlyAmount)}
                      </span>
                    </div>
                  ))}
                </>
              )}

              {/* Structure-defined deductions (Welfare Fund, Canteen, etc.).
                  Statutory deductions (EPF, ESI, PT, TDS) are computed at
                  payroll-run time and shown separately below. */}
              {deductionRows.length > 0 && (
                <>
                  <div className="pt-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                    {payrollText("Deductions (from structure)")}
                  </div>
                  {deductionRows.map((c) => (
                    <div key={c.code} className="flex justify-between text-sm">
                      <span className="text-gray-500">{c.name}</span>
                      <span className="font-medium text-red-600">
                        -{formatCurrency(c.monthlyAmount)}
                      </span>
                    </div>
                  ))}
                </>
              )}

              <p className="text-xs text-gray-500">
                {payrollText(
                  "Contracted monthly breakdown; PF estimate for {{value0}}/{{value1}} includes recorded membership and joining/exit dates. Actual payroll also prorates earnings and accounts for unpaid attendance. September 2026 uses the ceiling before and from 17 September.",
                  { value0: previewMonth, value1: previewYear },
                )}
              </p>
              {previewPF.warnings.map((warning) => (
                <p key={warning} role="alert" className="text-xs text-amber-700">
                  {warning}
                </p>
              ))}
              <div className="flex justify-between text-sm text-red-600">
                <span>
                  {payrollText("EPF Deduction{{value0}}", {
                    value0: previewPF.isCovered
                      ? orgSettings?.pfApplyFullBasic
                        ? payrollText(" (actual PF wages)")
                        : previewPF.periods.length > 1
                          ? payrollText(" (period-specific ceilings)")
                          : payrollText(" ({{amount}} ceiling)", {
                              amount: formatCurrency(previewPF.wageCeiling),
                            })
                      : payrollText(" (not covered)"),
                  })}
                </span>
                <span>{monthlyEPF > 0 ? `-${formatCurrency(monthlyEPF)}` : formatCurrency(0)}</span>
              </div>
              {previewPF.employeeVPF > 0 && (
                <div className="flex justify-between text-sm text-red-600">
                  <span>{payrollText("Voluntary PF")}</span>
                  <span>-{formatCurrency(previewPF.employeeVPF)}</span>
                </div>
              )}
              {esi.employee > 0 && (
                <div className="flex justify-between text-sm text-red-600">
                  <span>{payrollText("Employee ESI (est.)")}</span>
                  <span>-{formatCurrency(esi.employee)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm text-red-600">
                <span>{payrollText("Income Tax / TDS (est.)")}</span>
                <span>
                  {!tdsEnabled
                    ? payrollText("Not deducted")
                    : tdsPreview.isError
                      ? payrollText("Unavailable")
                      : !netPreviewReady
                        ? payrollText("Calculating...")
                        : `-${formatCurrency(monthlyTds)}`}
                </span>
              </div>
              <div className="flex justify-between text-sm text-red-600">
                <span>
                  {payrollText("Professional Tax (est.){{value0}}", {
                    value0: ptDeducted ? "" : payrollText(" (not deducted)"),
                  })}
                </span>
                <span>{monthlyPT > 0 ? `-${formatCurrency(monthlyPT)}` : formatCurrency(0)}</span>
              </div>
              <div className="text-brand-700 flex justify-between border-t border-gray-200 pt-2 text-sm font-bold">
                <span>{payrollText("Approx Net Pay")}</span>
                <span>
                  {netPreviewReady
                    ? formatCurrency(
                        monthlyGross +
                          monthlyReimbursements -
                          monthlyStructureDeductions -
                          previewPF.totalEmployee -
                          monthlyPT -
                          esi.employee -
                          monthlyTds,
                      )
                    : payrollText("Pending TDS estimate")}
                </span>
              </div>

              {/* Employer Contributions — informational only, NOT deducted
                  from the employee's take-home. The label below the total
                  switches based on the org's "Employer PF in CTC" toggle so
                  HR knows whether the offer-letter CTC already covers it. */}
              {totalEmployerContribution > 0 && (
                <div className="mt-3 rounded-md border border-blue-100 bg-blue-50 p-3">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-blue-700">
                    {payrollText("Employer Contributions (paid by company)")}
                  </div>
                  <div className="space-y-1">
                    {monthlyEmployerEPF > 0 && (
                      <div className="flex justify-between text-xs text-blue-900">
                        <span>{payrollText("Employer EPF (after EPS allocation)")}</span>
                        <span>{formatCurrency(monthlyEmployerEPF)}</span>
                      </div>
                    )}
                    {monthlyEmployerEPS > 0 && (
                      <div className="flex justify-between text-xs text-blue-900">
                        <span>{payrollText("Employer EPS (8.33%, statutory ceiling)")}</span>
                        <span>{formatCurrency(monthlyEmployerEPS)}</span>
                      </div>
                    )}
                    {monthlyEDLI > 0 && (
                      <div className="flex justify-between text-xs text-blue-900">
                        <span>{payrollText("EDLI (0.5%)")}</span>
                        <span>{formatCurrency(monthlyEDLI)}</span>
                      </div>
                    )}
                    {monthlyPFAdmin > 0 && (
                      <div className="flex justify-between text-xs text-blue-900">
                        <span>{payrollText("PF Admin (0.5%)")}</span>
                        <span>{formatCurrency(monthlyPFAdmin)}</span>
                      </div>
                    )}
                    {esi.employer > 0 && (
                      <div className="flex justify-between text-xs text-blue-900">
                        <span>{payrollText("Employer ESI")}</span>
                        <span>{formatCurrency(esi.employer)}</span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-blue-200 pt-1 text-xs font-semibold text-blue-900">
                      <span>{payrollText("Total Employer Contribution / month")}</span>
                      <span>{formatCurrency(totalEmployerContribution)}</span>
                    </div>
                  </div>
                  <p className="mt-2 text-[11px] text-blue-700">
                    {employerPfInCtc
                      ? payrollText(
                          "Included in the negotiated CTC. Gross plus employer contributions = {{value0}} / month. Employee deductions come from gross.",
                          { value0: formatCurrency(monthlyGross + totalEmployerContribution) },
                        )
                      : payrollText(
                          "Paid by the company on top of CTC. Total Cost to Company = {{value0}} / month.",
                          { value0: formatCurrency(monthlyGross + totalEmployerContribution) },
                        )}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <Input
        id="effective"
        label={payrollText("Effective From")}
        type="date"
        min="1900-01-01"
        max="9998-12-31"
        value={effectiveFrom}
        onChange={(e) => setEffectiveFrom(e.target.value)}
        required
      />

      <div className="flex justify-end gap-3">
        <Button variant="outline" type="button" onClick={onCancel}>
          {payrollText("Cancel")}
        </Button>
        <Button type="submit" loading={loading} disabled={!ctc || !structureId || !!resolveError}>
          {currentCTC ? payrollText("Apply Revision") : payrollText("Assign Salary")}
        </Button>
      </div>
    </form>
  );
}

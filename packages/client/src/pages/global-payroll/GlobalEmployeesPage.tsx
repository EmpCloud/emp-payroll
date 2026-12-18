import { payrollText, payrollError } from "@/lib/payroll-copy";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SelectField } from "@/components/ui/SelectField";
import { Modal } from "@/components/ui/Modal";
import { DataTable } from "@/components/ui/DataTable";
import { apiGet, apiPost, apiPut } from "@/api/client";
import { useDepartments } from "@/api/hooks";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Loader2, Globe, Pencil, UserX } from "lucide-react";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import type { UaeEmployeeProfile } from "@emp-payroll/shared";
import { newUaeProfile, UaeProfileForm } from "@/components/uae/UaeProfileForm";
import { assertUaeProfile } from "@/lib/uae-payroll";
import { UaeEmployeeLink } from "@/components/uae/UaeEmployeeLink";
import { GlobalEmployeeBulkModal } from "@/components/global-payroll/GlobalEmployeeBulkModal";

const EMPLOYMENT_TYPES = [
  { value: "", labelKey: "globalEmployeesPage.filters.allTypes" },
  { value: "eor", labelKey: "globalEmployeesPage.employmentTypes.eor" },
  { value: "contractor", labelKey: "globalEmployeesPage.employmentTypes.contractor" },
  { value: "direct_hire", labelKey: "globalEmployeesPage.employmentTypes.direct_hire" },
];

const CONTRACT_TYPES = [
  { value: "full_time", labelKey: "globalEmployeesPage.contractTypes.fullTime" },
  { value: "part_time", labelKey: "globalEmployeesPage.contractTypes.partTime" },
  { value: "fixed_term", labelKey: "globalEmployeesPage.contractTypes.fixedTerm" },
];

const STATUS_OPTIONS = [
  { value: "", labelKey: "globalEmployeesPage.filters.allStatuses" },
  { value: "active", labelKey: "globalEmployeesPage.statuses.active" },
  { value: "onboarding", labelKey: "globalEmployeesPage.statuses.onboarding" },
  { value: "offboarding", labelKey: "globalEmployeesPage.statuses.offboarding" },
  { value: "terminated", labelKey: "globalEmployeesPage.statuses.terminated" },
];

const SALARY_FREQ = [
  { value: "monthly", labelKey: "globalEmployeesPage.salaryFrequencies.monthly" },
  { value: "biweekly", labelKey: "globalEmployeesPage.salaryFrequencies.biweekly" },
  { value: "weekly", labelKey: "globalEmployeesPage.salaryFrequencies.weekly" },
  { value: "annual", labelKey: "globalEmployeesPage.salaryFrequencies.annual" },
];

const STATUS_BADGE: Record<string, "active" | "draft" | "inactive"> = {
  active: "active",
  onboarding: "draft",
  offboarding: "draft",
  terminated: "inactive",
};

const TYPE_BADGE: Record<string, "active" | "draft" | "inactive"> = {
  eor: "active",
  contractor: "draft",
  direct_hire: "active",
};

const COUNTRY_FLAGS: Record<string, string> = {
  IN: "\uD83C\uDDEE\uD83C\uDDF3",
  US: "\uD83C\uDDFA\uD83C\uDDF8",
  GB: "\uD83C\uDDEC\uD83C\uDDE7",
  DE: "\uD83C\uDDE9\uD83C\uDDEA",
  FR: "\uD83C\uDDEB\uD83C\uDDF7",
  CA: "\uD83C\uDDE8\uD83C\uDDE6",
  AU: "\uD83C\uDDE6\uD83C\uDDFA",
  SG: "\uD83C\uDDF8\uD83C\uDDEC",
  AE: "\uD83C\uDDE6\uD83C\uDDEA",
  JP: "\uD83C\uDDEF\uD83C\uDDF5",
  BR: "\uD83C\uDDE7\uD83C\uDDF7",
  MX: "\uD83C\uDDF2\uD83C\uDDFD",
  KR: "\uD83C\uDDF0\uD83C\uDDF7",
  NL: "\uD83C\uDDF3\uD83C\uDDF1",
  ES: "\uD83C\uDDEA\uD83C\uDDF8",
  IT: "\uD83C\uDDEE\uD83C\uDDF9",
  SE: "\uD83C\uDDF8\uD83C\uDDEA",
  CH: "\uD83C\uDDE8\uD83C\uDDED",
  IE: "\uD83C\uDDEE\uD83C\uDDEA",
  PL: "\uD83C\uDDF5\uD83C\uDDF1",
  PH: "\uD83C\uDDF5\uD83C\uDDED",
  ID: "\uD83C\uDDEE\uD83C\uDDE9",
  MY: "\uD83C\uDDF2\uD83C\uDDFE",
  TH: "\uD83C\uDDF9\uD83C\uDDED",
  VN: "\uD83C\uDDFB\uD83C\uDDF3",
  ZA: "\uD83C\uDDFF\uD83C\uDDE6",
  NG: "\uD83C\uDDF3\uD83C\uDDEC",
  KE: "\uD83C\uDDF0\uD83C\uDDEA",
  EG: "\uD83C\uDDEA\uD83C\uDDEC",
  SA: "\uD83C\uDDF8\uD83C\uDDE6",
};

export function GlobalEmployeesPage() {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage || i18n.language;
  const navigate = useNavigate();
  const qc = useQueryClient();
  // #151 — Seed filters from URL params so drill-in links from the Global
  // Dashboard cards (e.g. `?status=onboarding` / `?employmentType=eor`)
  // actually scope the list instead of silently falling back to "all".
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState(searchParams.get("employmentType") || "");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "");
  const [countryFilter, setCountryFilter] = useState(searchParams.get("country") || "");
  const [showAdd, setShowAdd] = useState(false);
  const [bulkMode, setBulkMode] = useState<"create" | "update" | null>(null);
  const [saving, setSaving] = useState(false);
  // When set, the Add Employee modal acts as Edit (PUT instead of POST,
  // pre-populates form from this row).
  const [editingId, setEditingId] = useState<string | null>(null);
  const [terminatingId, setTerminatingId] = useState<string | null>(null);
  const [uaeProfile, setUaeProfile] = useState<UaeEmployeeProfile | null>(null);
  const [linkedUserId, setLinkedUserId] = useState<number | null>(null);
  const [endDate, setEndDate] = useState("");

  // #180 — Source the org's department list so the Add Employee form can
  // offer a dropdown instead of a free-text input. Mirrors the pattern in
  // EmployeeCreatePage; falls back to a free-text input when the org has
  // no departments configured yet so a fresh tenant isn't blocked.
  const { data: deptRes } = useDepartments();
  const departments: { id: string; name: string }[] = deptRes?.data || [];

  // Form state
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    countryId: "",
    employmentType: "eor" as string,
    contractType: "full_time" as string,
    jobTitle: "",
    department: "",
    startDate: "",
    salaryAmount: "",
    salaryFrequency: "monthly" as string,
    taxId: "",
    bankName: "",
    bankAccount: "",
    bankRouting: "",
    notes: "",
  });

  const { data: countriesRes } = useQuery({
    queryKey: ["global-countries"],
    queryFn: () => apiGet<any>("/global/countries"),
  });

  const { data: empRes, isLoading } = useQuery({
    queryKey: ["global-employees", search, typeFilter, statusFilter, countryFilter],
    queryFn: () =>
      apiGet<any>("/global/employees", {
        search: search || undefined,
        employmentType: typeFilter || undefined,
        status: statusFilter || undefined,
        countryId: countryFilter || undefined,
      }),
  });

  const countries = countriesRes?.data || [];
  const employees = empRes?.data || [];
  const isUae =
    countries.find((country: any) => String(country.id) === String(form.countryId))?.code === "AE";
  const uaeMonthlySalary = uaeProfile
    ? uaeProfile.basicSalary + uaeProfile.allowances.reduce((sum, line) => sum + line.amount, 0)
    : null;

  const employmentTypeOptions = EMPLOYMENT_TYPES.map(({ value, labelKey }) => ({
    value,
    label: t(labelKey),
  }));
  const contractTypeOptions = CONTRACT_TYPES.map(({ value, labelKey }) => ({
    value,
    label: t(labelKey),
  }));
  const statusOptions = STATUS_OPTIONS.map(({ value, labelKey }) => ({
    value,
    label: t(labelKey),
  }));
  const salaryFrequencyOptions = SALARY_FREQ.map(({ value, labelKey }) => ({
    value,
    label: t(labelKey),
  }));

  const countryOptions = [
    { value: "", label: t("globalEmployeesPage.filters.allCountries") },
    ...countries.map((c: any) => ({ value: c.id, label: c.name })),
  ];

  const countrySelectOptions = countries.map((c: any) => ({
    value: c.id,
    label: `${c.name} (${c.currency})`,
  }));

  const emptyForm = {
    firstName: "",
    lastName: "",
    email: "",
    countryId: "",
    employmentType: "eor" as string,
    contractType: "full_time" as string,
    jobTitle: "",
    department: "",
    startDate: "",
    salaryAmount: "",
    salaryFrequency: "monthly" as string,
    taxId: "",
    bankName: "",
    bankAccount: "",
    bankRouting: "",
    notes: "",
  };

  const closeModal = () => {
    setShowAdd(false);
    setEditingId(null);
    setForm(emptyForm);
    setUaeProfile(null);
    setLinkedUserId(null);
    setEndDate("");
  };

  const openEdit = (row: any) => {
    setEditingId(row.id);
    setUaeProfile(row.uae_profile ? structuredClone(row.uae_profile) : null);
    setLinkedUserId(row.empcloud_user_id ? Number(row.empcloud_user_id) : null);
    setEndDate(row.end_date ? String(row.end_date).slice(0, 10) : "");
    setForm({
      firstName: row.first_name || "",
      lastName: row.last_name || "",
      email: row.email || "",
      countryId: row.country_id ? String(row.country_id) : "",
      employmentType: row.employment_type || "eor",
      contractType: row.contract_type || "full_time",
      jobTitle: row.job_title || "",
      department: row.department || "",
      // <input type=date> needs YYYY-MM-DD
      startDate: row.start_date ? String(row.start_date).slice(0, 10) : "",
      // server stores cents/paise; convert to major unit for display
      salaryAmount: row.salary_amount ? String(Number(row.salary_amount) / 100) : "",
      salaryFrequency: row.salary_frequency || "monthly",
      taxId: row.tax_id || "",
      bankName: row.bank_name || "",
      bankAccount: row.bank_account || "",
      bankRouting: row.bank_routing || "",
      notes: row.notes || "",
    });
    setShowAdd(true);
  };

  const handleSubmit = async () => {
    if (
      !form.firstName ||
      !form.lastName ||
      !form.email ||
      !form.countryId ||
      !form.jobTitle ||
      !form.startDate ||
      (!form.salaryAmount && !(isUae && uaeProfile))
    ) {
      toast.error(t("globalEmployeesPage.validation.required"));
      return;
    }
    setSaving(true);
    try {
      if (isUae && uaeProfile) assertUaeProfile(uaeProfile);
      const payload = {
        ...form,
        salaryAmount: Math.round(Number(form.salaryAmount) * 100),
        ...(isUae
          ? { empcloudUserId: editingId ? linkedUserId : (linkedUserId ?? undefined) }
          : {}),
        ...(isUae && editingId && endDate ? { endDate } : {}),
        ...(isUae && uaeProfile
          ? {
              uaeProfile,
              salaryAmount: uaeMonthlySalary,
              salaryFrequency: "monthly",
              salaryCurrency: "AED",
            }
          : {}),
      };
      if (editingId) {
        await apiPut(`/global/employees/${editingId}`, payload);
        toast.success(t("globalEmployeesPage.messages.updated"));
      } else {
        await apiPost("/global/employees", payload);
        toast.success(t("globalEmployeesPage.messages.added"));
      }
      closeModal();
      qc.invalidateQueries({ queryKey: ["global-employees"] });
      qc.invalidateQueries({ queryKey: ["global-dashboard"] });
      qc.invalidateQueries({ queryKey: ["global-employees-for-runs"] });
      if (editingId) qc.invalidateQueries({ queryKey: ["global-employee", editingId] });
    } catch (err: any) {
      toast.error(
        payrollError(
          err,
          editingId
            ? t("globalEmployeesPage.messages.updateFailed")
            : t("globalEmployeesPage.messages.addFailed"),
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTerminate = async (row: any) => {
    const reason = window.prompt(
      t("globalEmployeesPage.messages.terminatePrompt", {
        name: `${row.first_name} ${row.last_name}`,
      }),
    );
    if (!reason || !reason.trim()) return;
    setTerminatingId(row.id);
    try {
      await apiPost(`/global/employees/${row.id}/terminate`, { reason: reason.trim() });
      toast.success(t("globalEmployeesPage.messages.terminated"));
      qc.invalidateQueries({ queryKey: ["global-employees"] });
      qc.invalidateQueries({ queryKey: ["global-dashboard"] });
    } catch (err: any) {
      toast.error(payrollError(err, t("globalEmployeesPage.messages.terminateFailed")));
    } finally {
      setTerminatingId(null);
    }
  };

  const columns = [
    {
      key: "name",
      header: t("globalEmployeesPage.table.name"),
      render: (row: any) => (
        <button
          className="text-brand-600 text-left font-medium hover:underline"
          onClick={() => navigate(`/global-payroll/employees/${row.id}`)}
        >
          {row.first_name} {row.last_name}
        </button>
      ),
    },
    {
      key: "country",
      header: t("globalEmployeesPage.table.country"),
      render: (row: any) => (
        <span>
          {COUNTRY_FLAGS[row.country_code] || ""} {row.country_name}
        </span>
      ),
    },
    {
      key: "employment_type",
      header: t("globalEmployeesPage.table.type"),
      render: (row: any) => (
        <Badge variant={TYPE_BADGE[row.employment_type] || "draft"}>
          {t(`globalEmployeesPage.employmentTypes.${row.employment_type}`, {
            defaultValue: row.employment_type,
          })}
        </Badge>
      ),
    },
    {
      key: "status",
      header: t("globalEmployeesPage.table.status"),
      render: (row: any) => (
        <Badge variant={STATUS_BADGE[row.status] || "draft"}>
          {t(`globalEmployeesPage.statuses.${row.status}`, { defaultValue: row.status })}
        </Badge>
      ),
    },
    {
      key: "salary",
      header: t("globalEmployeesPage.table.salary"),
      render: (row: any) => (
        <span className="font-mono text-sm">
          {row.country_currency_symbol || row.salary_currency}{" "}
          {(Number(row.salary_amount) / 100).toLocaleString(language)}/
          {t(`globalEmployeesPage.salaryFrequencyShort.${row.salary_frequency}`, {
            defaultValue: row.salary_frequency,
          })}
        </span>
      ),
    },
    {
      key: "job_title",
      header: t("globalEmployeesPage.table.jobTitle"),
    },
    {
      key: "start_date",
      header: t("globalEmployeesPage.table.startDate"),
      render: (row: any) => new Date(row.start_date).toLocaleDateString(language),
    },
    {
      key: "actions",
      header: t("globalEmployeesPage.table.actions"),
      render: (row: any) => (
        // Edit reuses the Add modal in edit-mode (PUT). Terminate prompts for
        // a reason and POSTs to /employees/:id/terminate (the backend's
        // soft-delete equivalent — there is no hard DELETE for global
        // employees by design). Hide both for already-terminated rows.
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            title={t("globalEmployeesPage.actions.editEmployee")}
            aria-label={t("globalEmployeesPage.actions.editEmployee")}
            onClick={(e) => {
              e.stopPropagation();
              openEdit(row);
            }}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          {/* Keep the terminate icon visible after termination but disabled,
              instead of hiding it. The empty action column made the row
              look broken / inconsistent vs other rows (#209). */}
          <Button
            variant="ghost"
            size="sm"
            title={
              row.status === "terminated"
                ? t("globalEmployeesPage.actions.alreadyTerminated")
                : t("globalEmployeesPage.actions.terminateEmployee")
            }
            aria-label={
              row.status === "terminated"
                ? t("globalEmployeesPage.actions.alreadyTerminated")
                : t("globalEmployeesPage.actions.terminateEmployee")
            }
            disabled={row.status === "terminated" || terminatingId === row.id}
            onClick={(e) => {
              e.stopPropagation();
              if (row.status !== "terminated") handleTerminate(row);
            }}
          >
            {terminatingId === row.id ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <UserX
                className={`h-3.5 w-3.5 ${
                  row.status === "terminated" ? "text-gray-300" : "text-red-500"
                }`}
              />
            )}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("globalEmployeesPage.title")}
        description={t("globalEmployeesPage.description")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setBulkMode("create")}>
              Bulk upload
            </Button>
            <Button variant="outline" onClick={() => setBulkMode("update")}>
              Bulk update
            </Button>
            <Button onClick={() => setShowAdd(true)}>
              <Plus className="mr-2 h-4 w-4" />
              {t("globalEmployeesPage.actions.addEmployee")}
            </Button>
          </div>
        }
      />

      {bulkMode && (
        <GlobalEmployeeBulkModal key={bulkMode} mode={bulkMode} onClose={() => setBulkMode(null)} />
      )}

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                className="pl-10"
                placeholder={t("globalEmployeesPage.filters.searchPlaceholder")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <SelectField
              className="w-40"
              options={countryOptions}
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
            />
            <SelectField
              className="w-36"
              options={employmentTypeOptions}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            />
            <SelectField
              className="w-36"
              options={statusOptions}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      {isLoading ? (
        <div className="flex h-32 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={employees}
          emptyMessage={t("globalEmployeesPage.empty")}
        />
      )}

      {/* Add / Edit Employee Modal — same form, switches mode based on editingId */}
      <Modal
        open={showAdd}
        onClose={closeModal}
        className={isUae ? "max-w-3xl" : undefined}
        title={
          editingId
            ? t("globalEmployeesPage.modal.editTitle")
            : t("globalEmployeesPage.modal.addTitle")
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input
              label={t("globalEmployeesPage.modal.firstName")}
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
            />
            <Input
              label={t("globalEmployeesPage.modal.lastName")}
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
            />
          </div>
          <Input
            label={t("globalEmployeesPage.modal.email")}
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-4">
            <SelectField
              label={t("globalEmployeesPage.modal.country")}
              options={countrySelectOptions}
              value={form.countryId}
              onChange={(e) => setForm({ ...form, countryId: e.target.value })}
            />
            <SelectField
              label={t("globalEmployeesPage.modal.employmentType")}
              options={employmentTypeOptions.filter((option) => option.value)}
              value={form.employmentType}
              onChange={(e) => setForm({ ...form, employmentType: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <SelectField
              label={t("globalEmployeesPage.modal.contractType")}
              options={contractTypeOptions}
              value={form.contractType}
              onChange={(e) => setForm({ ...form, contractType: e.target.value })}
            />
            <Input
              label={t("globalEmployeesPage.modal.jobTitle")}
              value={form.jobTitle}
              onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            {departments.length > 0 ? (
              <SelectField
                label={t("globalEmployeesPage.modal.department")}
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                options={[
                  { value: "", label: t("globalEmployeesPage.modal.selectDepartment") },
                  ...departments.map((d) => ({ value: d.name, label: d.name })),
                ]}
              />
            ) : (
              <Input
                label={t("globalEmployeesPage.modal.department")}
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                title={t("globalEmployeesPage.modal.noDepartments")}
              />
            )}
            <Input
              label={t("globalEmployeesPage.modal.startDate")}
              type="date"
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input
              label={t("globalEmployeesPage.modal.salaryAmount")}
              type="number"
              value={
                isUae && uaeProfile
                  ? Number.isFinite(uaeMonthlySalary)
                    ? String(uaeMonthlySalary! / 100)
                    : ""
                  : form.salaryAmount
              }
              readOnly={isUae && !!uaeProfile}
              onChange={(e) => setForm({ ...form, salaryAmount: e.target.value })}
            />
            <SelectField
              label={t("globalEmployeesPage.modal.payFrequency")}
              options={salaryFrequencyOptions}
              value={isUae && uaeProfile ? "monthly" : form.salaryFrequency}
              disabled={isUae && !!uaeProfile}
              onChange={(e) => setForm({ ...form, salaryFrequency: e.target.value })}
            />
          </div>

          {isUae && (
            <fieldset className="space-y-3 rounded-lg border p-4">
              <legend className="px-1 font-semibold">
                {payrollText("UAE payroll configuration")}
              </legend>
              <UaeEmployeeLink
                key={editingId || "new"}
                value={linkedUserId}
                onChange={setLinkedUserId}
              />
              {editingId && (
                <Input
                  label={payrollText("Recorded employment end date (for final settlement)")}
                  aria-label={payrollText("Recorded employment end date")}
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              )}
              {uaeProfile ? (
                <UaeProfileForm value={uaeProfile} onChange={setUaeProfile} />
              ) : (
                <>
                  <p className="text-sm text-amber-800">
                    {payrollText(
                      "Needs configuration before payroll. The monthly salary total is calculated from the UAE basic salary and fixed allowances.",
                    )}
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => setUaeProfile(newUaeProfile(form.startDate))}
                  >
                    {payrollText("Configure UAE payroll")}
                  </Button>
                </>
              )}
            </fieldset>
          )}
          <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
            {t("globalEmployeesPage.modal.bankingTax")}
          </p>
          <div className="grid grid-cols-2 gap-4">
            <Input
              label={t("globalEmployeesPage.modal.taxId")}
              value={form.taxId}
              onChange={(e) => setForm({ ...form, taxId: e.target.value })}
            />
            {/* #187 — labels were ambiguous (Bank Name? Bank Account?). Make
                 it explicit which is the bank, the account number, and the
                 routing number; add placeholders showing the expected shape. */}
            <Input
              label={t("globalEmployeesPage.modal.bankName")}
              placeholder={t("globalEmployeesPage.modal.bankNamePlaceholder")}
              value={form.bankName}
              onChange={(e) => setForm({ ...form, bankName: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input
              label={t("globalEmployeesPage.modal.bankAccount")}
              placeholder={t("globalEmployeesPage.modal.bankAccountPlaceholder")}
              value={form.bankAccount}
              onChange={(e) => setForm({ ...form, bankAccount: e.target.value })}
            />
            <Input
              label={t("globalEmployeesPage.modal.bankRouting")}
              placeholder={t("globalEmployeesPage.modal.bankRoutingPlaceholder")}
              value={form.bankRouting}
              onChange={(e) => setForm({ ...form, bankRouting: e.target.value })}
            />
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button variant="outline" onClick={closeModal}>
              {t("globalEmployeesPage.actions.cancel")}
            </Button>
            <Button onClick={handleSubmit} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingId
                ? t("globalEmployeesPage.actions.saveChanges")
                : t("globalEmployeesPage.actions.addEmployee")}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

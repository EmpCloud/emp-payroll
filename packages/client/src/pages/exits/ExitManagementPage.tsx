import { exitStatusLabel, exitTypeLabel, exitRequestError } from "@/lib/exit-localization";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardHeader, CardContent, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { SelectField } from "@/components/ui/SelectField";
import { Modal } from "@/components/ui/Modal";
import { apiGet, apiPost, apiPut } from "@/api/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  UserMinus,
  Plus,
  Loader2,
  CheckCircle,
  Circle,
  Calculator,
  FileCheck,
  Key,
  Package,
  FileText,
  CreditCard,
  Clock,
} from "lucide-react";
import toast from "react-hot-toast";
import { formatCurrency, formatDate } from "@/lib/utils";
import { UaeExitSettlement, type UaeExitContext } from "@/components/uae/UaeExitSettlement";

const STATUS_COLORS: Record<string, string> = {
  initiated: "bg-blue-100 text-blue-700",
  in_progress: "bg-yellow-100 text-yellow-700",
  fnf_pending: "bg-orange-100 text-orange-700",
  fnf_processed: "bg-purple-100 text-purple-700",
  completed: "bg-green-100 text-green-700",
  cancelled: "bg-gray-100 text-gray-700",
};

export function ExitManagementPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage === "en" ? "en-IN" : i18n.resolvedLanguage || i18n.language;
  const EXIT_TYPES = [
    { value: "resignation", label: t("exitManagement.resignation_b2077a6") },
    { value: "termination", label: t("exitManagement.termination_2ee8521") },
    { value: "retirement", label: t("exitManagement.retirement_90a8fa3") },
    { value: "end_of_contract", label: t("exitManagement.endOfContract_0781f45") },
    { value: "mutual_separation", label: t("exitManagement.mutualSeparation_76d025a") },
  ];
  const CHECKLIST_ITEMS = [
    { key: "notice_served", label: t("exitManagement.noticePeriodServed_9521020"), icon: Clock },
    {
      key: "handover_complete",
      label: t("exitManagement.workHandoverComplete_e7018c9"),
      icon: FileCheck,
    },
    {
      key: "assets_returned",
      label: t("exitManagement.companyAssetsReturned_f7cf85d"),
      icon: Package,
    },
    { key: "access_revoked", label: t("exitManagement.systemAccessRevoked_649561b"), icon: Key },
    { key: "fnf_calculated", label: t("exitManagement.fnfCalculated_a424c25"), icon: Calculator },
    { key: "fnf_paid", label: t("exitManagement.fnfPaid_3fdf4a3"), icon: CreditCard },
    {
      key: "experience_letter_issued",
      label: t("exitManagement.experienceLetterIssued_3fde5c1"),
      icon: FileText,
    },
    {
      key: "relieving_letter_issued",
      label: t("exitManagement.relievingLetterIssued_db4aa9c"),
      icon: FileText,
    },
  ];

  const qc = useQueryClient();
  const [tab, setTab] = useState<string>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [empSearch, setEmpSearch] = useState("");
  const [empResults, setEmpResults] = useState<any[]>([]);
  const [selectedEmp, setSelectedEmp] = useState<any>(null);

  const {
    data: res,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["exits", tab],
    queryFn: () => apiGet<any>("/exits", tab !== "all" ? { status: tab } : {}),
  });

  const exits = res?.data || [];
  const {
    data: uaeExitResponse,
    isPending: uaeExitLoading,
    isError: uaeExitError,
    refetch: refetchUaeExit,
  } = useQuery({
    queryKey: ["uae-exit", detailItem?.id],
    queryFn: () => apiGet<UaeExitContext>(`/exits/${detailItem.id}/uae-settlement`),
    enabled: !!detailItem,
  });
  const uaeExit = uaeExitResponse?.data;
  const isUaeExit = uaeExit?.isUae === true;
  const allowManualFnf = uaeExit?.isUae === false;
  const checklistValue = (key: string) =>
    isUaeExit && key === "fnf_calculated"
      ? uaeExit.fnfCalculated
      : isUaeExit && key === "fnf_paid"
        ? uaeExit.fnfPaid
        : detailItem?.[key];

  async function searchEmployees(q: string) {
    setEmpSearch(q);
    if (q.length < 2) {
      setEmpResults([]);
      return;
    }
    try {
      const r = await apiGet<any>("/employees/search", { q });
      setEmpResults(r.data || []);
    } catch {
      setEmpResults([]);
    }
  }

  async function handleCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedEmp) {
      toast.error(t("exitManagement.selectAnEmployee_0612411"));
      return;
    }
    // Employee search results may come back with `id` (current server shape)
    // or `empcloudUserId` (legacy camelCase shape) — accept either so the
    // outbound payload always carries a real employeeId.
    const employeeId = selectedEmp.id ?? selectedEmp.empcloudUserId ?? selectedEmp.empcloud_user_id;
    if (!employeeId) {
      toast.error(t("exitManagement.invalidEmployeeSelection_8d40a26"));
      return;
    }
    const fd = new FormData(e.currentTarget);
    // FormData.get returns FormDataEntryValue | null — coerce to string and
    // fall back to the first exit-type option so a native <select> that
    // hasn't been touched still sends a valid value.
    const exitType = (fd.get("exitType") as string | null) || EXIT_TYPES[0].value;
    const resignationDate = (fd.get("resignationDate") as string | null) || undefined;
    const lastWorkingDate = (fd.get("lastWorkingDate") as string | null) || undefined;
    const reason = (fd.get("reason") as string | null) || undefined;
    setSubmitting(true);
    try {
      await apiPost("/exits", {
        employeeId,
        exitType,
        resignationDate,
        lastWorkingDate,
        reason,
      });
      toast.success(t("exitManagement.exitInitiated_40beff1"));
      setCreateOpen(false);
      setSelectedEmp(null);
      setEmpSearch("");
      qc.invalidateQueries({ queryKey: ["exits"] });
    } catch (err: any) {
      toast.error(exitRequestError(err, t("exitManagement.createError"), locale));
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleChecklist(exit: any, key: string) {
    try {
      await apiPut(`/exits/${exit.id}`, { [key]: !exit[key] });
      qc.invalidateQueries({ queryKey: ["exits"] });
      if (detailItem?.id === exit.id) {
        setDetailItem({ ...detailItem, [key]: !exit[key] });
      }
    } catch {
      toast.error(t("exitManagement.failedToUpdate_197acf7"));
    }
  }

  async function handleCalculateFnF(exitId: string) {
    try {
      const r = await apiPost<any>(`/exits/${exitId}/calculate-fnf`);
      toast.success(t("exitManagement.fnfCalculated_4927d97"));
      setDetailItem((prev: any) =>
        prev ? { ...prev, ...r.data, fnf_calculated: true, status: "fnf_pending" } : prev,
      );
      qc.invalidateQueries({ queryKey: ["exits"] });
    } catch (err: any) {
      toast.error(exitRequestError(err, t("exitManagement.calculateError"), locale));
    }
  }

  async function updateStatus(exitId: string, status: string) {
    try {
      await apiPut(`/exits/${exitId}`, { status });
      toast.success(
        t("exitManagement.statusUpdatedToValue_7d2f4cb", { value0: exitStatusLabel(status, t) }),
      );
      setDetailItem((prev: any) => (prev ? { ...prev, status } : prev));
      qc.invalidateQueries({ queryKey: ["exits"] });
    } catch {
      toast.error(t("exitManagement.failedToUpdate_197acf7"));
    }
  }

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="text-brand-600 h-8 w-8 animate-spin" />
      </div>
    );
  }

  const tabs = [
    { key: "all", label: t("exitManagement.all_6a72085") },
    { key: "initiated", label: t("exitManagement.initiated_87c5ebd") },
    { key: "in_progress", label: t("exitManagement.inProgress_f61eada") },
    { key: "fnf_pending", label: t("exitManagement.fnfPending_f41960c") },
    { key: "completed", label: t("exitManagement.completed_1798b3b") },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("exitManagement.exitManagement_dd02890")}
        description={t("exitManagement.employeeOffboardingFullAndFinalSettlement_b8dec12")}
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            {t("exitManagement.initiateExit_94fb864")}
          </Button>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 rounded-lg border border-gray-200 bg-gray-50 p-1">
        {tabs.map((tabItem) => (
          <button
            key={tabItem.key}
            onClick={() => setTab(tabItem.key)}
            className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${
              tab === tabItem.key
                ? "text-brand-700 bg-white shadow-sm"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {tabItem.label}
          </button>
        ))}
      </div>

      {isError ? (
        <Card>
          <CardContent role="alert" className="py-12 text-center">
            <p>{t("exitManagement.loadError")}</p>
            <Button variant="outline" onClick={() => void refetch()}>
              {t("exitManagement.retry")}
            </Button>
          </CardContent>
        </Card>
      ) : exits.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center">
            <UserMinus className="mx-auto h-12 w-12 text-gray-300" />
            <p className="mt-4 text-gray-500">{t("exitManagement.noExitRecordsFound_e4c4d7d")}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {exits.map((exit: any) => {
            const checklistDone = CHECKLIST_ITEMS.filter((c) => exit[c.key]).length;
            const checklistTotal = CHECKLIST_ITEMS.length;
            return (
              <Card
                key={exit.id}
                className="hover:border-brand-200 cursor-pointer transition-colors"
                onClick={() => setDetailItem(exit)}
              >
                <CardContent className="py-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-3">
                        <h3 className="text-sm font-semibold text-gray-900">
                          {exit.employee_name}
                        </h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[exit.status] || STATUS_COLORS.initiated}`}
                        >
                          {exitStatusLabel(exit.status, t)}
                        </span>
                        <Badge variant="pending">{exitTypeLabel(exit.exit_type, t)}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-gray-500">
                        {exit.employee_code} {" · "} {exit.employee_designation || "—"}
                        {exit.last_working_date && (
                          <>
                            {" "}
                            {" · "}{" "}
                            {t("exitManagement.lastWorkingDateShort", {
                              date: formatDate(exit.last_working_date, locale),
                            })}
                          </>
                        )}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="text-xs text-gray-400">
                        {t("exitManagement.checklist_61b2946")}
                      </p>
                      <p className="text-sm font-semibold">
                        {t("exitManagement.checklistProgress", {
                          done: checklistDone,
                          total: checklistTotal,
                        })}
                      </p>
                      {exit.fnf_total > 0 && (
                        <p className="text-brand-600 mt-1 text-xs font-medium">
                          {t("exitManagement.settlementAmount", {
                            amount: formatCurrency(exit.fnf_total, locale),
                          })}
                        </p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Detail Modal */}
      <Modal
        open={!!detailItem}
        onClose={() => setDetailItem(null)}
        title={t("exitManagement.detailTitle", { name: detailItem?.employee_name || "" })}
        className={isUaeExit ? "max-w-4xl" : "max-w-2xl"}
      >
        {detailItem && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-gray-500">{t("exitManagement.employee_079711e")}</p>
                <p className="font-medium">
                  {detailItem.employee_name} ({detailItem.employee_code})
                </p>
              </div>
              <div>
                <p className="text-gray-500">{t("exitManagement.exitType_763d355")}</p>
                <p className="font-medium capitalize">{exitTypeLabel(detailItem.exit_type, t)}</p>
              </div>
              <div>
                <p className="text-gray-500">{t("exitManagement.resignationDate_7cdb744")}</p>
                <p className="font-medium">
                  {detailItem.resignation_date
                    ? formatDate(detailItem.resignation_date, locale)
                    : "—"}
                </p>
              </div>
              <div>
                <p className="text-gray-500">{t("exitManagement.lastWorkingDate_82293c7")}</p>
                <p className="font-medium">
                  {(isUaeExit ? uaeExit.lastWorkingDate : detailItem.last_working_date)
                    ? formatDate(
                        isUaeExit ? uaeExit.lastWorkingDate! : detailItem.last_working_date,
                        locale,
                      )
                    : "—"}
                </p>
              </div>
              {detailItem.reason && (
                <div className="col-span-2">
                  <p className="text-gray-500">{t("exitManagement.reason_f219cc0")}</p>
                  <p className="font-medium">{detailItem.reason}</p>
                </div>
              )}
            </div>

            {/* Checklist */}
            <div>
              <h4 className="mb-3 text-sm font-semibold text-gray-700">
                {t("exitManagement.offboardingChecklist_62c09ec")}
              </h4>
              <div className="grid grid-cols-2 gap-2">
                {CHECKLIST_ITEMS.map((item) => (
                  <button
                    key={item.key}
                    disabled={!allowManualFnf && ["fnf_calculated", "fnf_paid"].includes(item.key)}
                    onClick={() => toggleChecklist(detailItem, item.key)}
                    className={`flex items-center gap-2 rounded-lg border p-3 text-sm transition-colors disabled:cursor-default ${
                      checklistValue(item.key)
                        ? "border-green-200 bg-green-50 text-green-700"
                        : "hover:border-brand-200 border-gray-200 text-gray-600"
                    }`}
                  >
                    {checklistValue(item.key) ? (
                      <CheckCircle className="h-4 w-4 text-green-600" />
                    ) : (
                      <Circle className="h-4 w-4 text-gray-300" />
                    )}
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* FnF Section */}
            {uaeExitLoading && (
              <p role="status" className="text-sm text-gray-500">
                {t("exitManagement.checkingSettlementJurisdiction_2ae8538")}
              </p>
            )}
            {uaeExitError && (
              <p role="alert" className="text-sm text-red-700">
                {t("exitManagement.settlementDetailsCouldNotBeLoaded_7b38411")}{" "}
                <button className="underline" onClick={() => refetchUaeExit()}>
                  {t("exitManagement.retry_9f5cd8a")}
                </button>
              </p>
            )}
            {isUaeExit && (
              <UaeExitSettlement
                key={`${detailItem.id}-${uaeExit.lastWorkingDate || ""}`}
                context={uaeExit}
                closed={["completed", "cancelled"].includes(detailItem.status)}
              />
            )}
            {allowManualFnf && (
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-gray-700">
                    {t("exitManagement.fullFinalSettlement_658ebeb")}
                  </h4>
                  {!detailItem.fnf_calculated && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCalculateFnF(detailItem.id)}
                    >
                      <Calculator className="h-4 w-4" />
                      {t("exitManagement.calculateFnf_ea5ee4c")}
                    </Button>
                  )}
                </div>
                {detailItem.fnf_calculated ? (
                  <div className="space-y-2 rounded-lg bg-gray-50 p-4">
                    {[
                      [t("exitManagement.pendingSalary_ae24ea1"), detailItem.pending_salary],
                      [t("exitManagement.leaveEncashment_58247c7"), detailItem.leave_encashment],
                      [t("exitManagement.copy_4b7119836"), detailItem.gratuity],
                      [t("exitManagement.bonusDue_f6c1077"), detailItem.bonus_due],
                      [t("exitManagement.copy_757bbae2b"), -Number(detailItem.deductions)],
                    ].map(([label, amount]) => (
                      <div key={label as string} className="flex justify-between text-sm">
                        <span className="text-gray-500">{label}</span>
                        <span
                          className={`font-medium ${Number(amount) < 0 ? "text-red-600" : "text-gray-900"}`}
                        >
                          {formatCurrency(Math.abs(Number(amount)), locale)}
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between border-t pt-2 text-sm font-bold">
                      <span>{t("exitManagement.totalFnf_a5aaf24")}</span>
                      <span className="text-brand-700">
                        {formatCurrency(detailItem.fnf_total, locale)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-gray-400">
                    {t("exitManagement.fnfNotYetCalculated_2b231d8")}
                  </p>
                )}
              </div>
            )}

            {/* Status Actions */}
            <div className="flex justify-end gap-2 border-t pt-4">
              {detailItem.status === "initiated" && (
                <Button size="sm" onClick={() => updateStatus(detailItem.id, "in_progress")}>
                  {t("exitManagement.startProcessing_edd5747")}
                </Button>
              )}
              {detailItem.status === "fnf_pending" && allowManualFnf && (
                <Button size="sm" onClick={() => updateStatus(detailItem.id, "fnf_processed")}>
                  {t("exitManagement.markFnfProcessed_3aeb350")}
                </Button>
              )}
              {((detailItem.status === "fnf_processed" && allowManualFnf) ||
                (isUaeExit &&
                  uaeExit.fnfPaid &&
                  !["completed", "cancelled"].includes(detailItem.status))) && (
                <Button size="sm" onClick={() => updateStatus(detailItem.id, "completed")}>
                  {t("exitManagement.completeExit_21a849d")}
                </Button>
              )}
              {detailItem.status !== "completed" && detailItem.status !== "cancelled" && (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-red-600"
                  onClick={() => updateStatus(detailItem.id, "cancelled")}
                >
                  {t("exitManagement.cancel_77dfd21")}
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Create Modal */}
      <Modal
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setSelectedEmp(null);
        }}
        title={t("exitManagement.initiateEmployeeExit_223fafe")}
        className="max-w-lg"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label
              htmlFor="exit-employee-search"
              className="mb-1 block text-sm font-medium text-gray-700"
            >
              {t("exitManagement.employee_079711e")}
            </label>
            {selectedEmp ? (
              <div className="border-brand-200 bg-brand-50 flex items-center justify-between rounded-lg border p-3">
                <span className="text-sm font-medium">
                  {selectedEmp.first_name || selectedEmp.firstName}{" "}
                  {selectedEmp.last_name || selectedEmp.lastName} ({selectedEmp.email})
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedEmp(null)}
                  className="text-xs text-red-500"
                >
                  {t("exitManagement.change_64fbd99")}
                </button>
              </div>
            ) : (
              <div className="relative">
                <input
                  id="exit-employee-search"
                  type="text"
                  value={empSearch}
                  onChange={(e) => searchEmployees(e.target.value)}
                  placeholder={t("exitManagement.searchByNameOrEmail_852a135")}
                  className="focus:border-brand-500 focus:ring-brand-500 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-1"
                />
                {empResults.length > 0 && (
                  <div className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-lg border bg-white shadow-lg">
                    {empResults.map((emp: any) => (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => {
                          setSelectedEmp(emp);
                          setEmpResults([]);
                          setEmpSearch("");
                        }}
                        className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50"
                      >
                        {emp.first_name || emp.firstName} {emp.last_name || emp.lastName} —{" "}
                        {emp.email}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          <SelectField
            id="exitType"
            name="exitType"
            label={t("exitManagement.exitType_763d355")}
            options={EXIT_TYPES}
            required
          />
          <div className="grid grid-cols-2 gap-4">
            <Input
              id="resignationDate"
              name="resignationDate"
              label={t("exitManagement.resignationDate_7cdb744")}
              type="date"
              defaultValue={new Date().toISOString().slice(0, 10)}
            />
            <Input
              id="lastWorkingDate"
              name="lastWorkingDate"
              label={t("exitManagement.lastWorkingDate_82293c7")}
              type="date"
            />
          </div>
          <div>
            <label htmlFor="exit-reason" className="mb-1 block text-sm font-medium text-gray-700">
              {t("exitManagement.reason_f219cc0")}
            </label>
            <textarea
              id="exit-reason"
              name="reason"
              rows={3}
              placeholder={t("exitManagement.exitReason_9911ace")}
              className="focus:border-brand-500 focus:ring-brand-500 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-1"
            />
          </div>
          <div className="flex justify-end gap-3">
            <Button
              variant="outline"
              type="button"
              onClick={() => {
                setCreateOpen(false);
                setSelectedEmp(null);
              }}
            >
              {t("exitManagement.cancel_77dfd21")}
            </Button>
            <Button type="submit" loading={submitting} disabled={!selectedEmp}>
              {t("exitManagement.initiateExit_94fb864")}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

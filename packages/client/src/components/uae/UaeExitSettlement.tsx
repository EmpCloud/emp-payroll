import { exitStatusLabel, exitRequestError } from "@/lib/exit-localization";
import { formatDate } from "@/lib/utils";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import type { UaeEmployeeProfile, UaePayrollResult, UaePeriodInput } from "@emp-payroll/shared";
import { apiPost, apiPut } from "@/api/client";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SelectField } from "@/components/ui/SelectField";
import { UaePeriodForm } from "./UaePeriodForm";
import { assertUaeFormValues, uaeRequestError } from "@/lib/uae-payroll";
import toast from "react-hot-toast";

export interface UaeExitPreparation {
  globalEmployeeId: string;
  countryId: string;
  month: number;
  year: number;
  uaeInput: UaePeriodInput;
  uaeProfile: UaeEmployeeProfile;
  calculation: UaePayrollResult;
  preparedAt: string;
  preparedBy: string;
  runId?: string;
}
export interface UaeExitContext {
  isUae: boolean;
  exitId: string;
  employeeId: number;
  lastWorkingDate: string | null;
  employees: {
    id: string;
    name: string;
    countryId: string;
    status: string;
    startDate: string;
    endDate: string | null;
    profile: UaeEmployeeProfile | null;
    run: {
      id: string;
      status: string;
      month: number;
      year: number;
      revision: number;
      input: UaePeriodInput | null;
      calculation: UaePayrollResult | null;
      fnfCalculated: boolean;
      fnfPaid: boolean;
    } | null;
  }[];
  prepared: UaeExitPreparation | null;
  fnfCalculated: boolean;
  fnfPaid: boolean;
  warnings: string[];
}

export function UaeExitSettlement({
  context,
  closed,
}: {
  context: UaeExitContext;
  closed: boolean;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || i18n.language;
  const aed = (amount: number) =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "AED",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount / 100);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const date = context.lastWorkingDate?.slice(0, 10) || "";
  const matchingPreparation =
    context.prepared?.uaeInput.finalSettlement?.terminationDate === date ? context.prepared : null;
  const initialId = matchingPreparation?.globalEmployeeId || context.employees[0]?.id || "";
  const inputFor = (id: string): UaePeriodInput => {
    const runInput = context.employees.find((employee) => employee.id === id)?.run?.input;
    const saved = runInput?.finalSettlement
      ? runInput
      : matchingPreparation?.globalEmployeeId === id
        ? matchingPreparation.uaeInput
        : context.employees.find((employee) => employee.id === id)?.run?.input;
    return saved
      ? structuredClone(saved)
      : {
          finalSettlement: {
            terminationDate: context.lastWorkingDate || "",
            unpaidServiceDays: 0,
            noticePayDirection: "employer_pays",
          },
        };
  };
  const [employeeId, setEmployeeId] = useState(initialId);
  const [input, setInput] = useState<UaePeriodInput>(() => inputFor(initialId));
  const [prepared, setPrepared] = useState(matchingPreparation);
  const [lastWorkingDate, setLastWorkingDate] = useState(date);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const employee = context.employees.find((item) => item.id === employeeId);
  const run = employee?.run;
  const editable = !closed && (!run || run.status === "draft");
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const calculation =
    run?.calculation || (prepared?.globalEmployeeId === employeeId ? prepared.calculation : null);

  const saveDate = async () => {
    try {
      if (!lastWorkingDate) throw new Error(t("exitManagement.enterTheLastWorkingDate_3c9600e"));
      assertUaeFormValues({ lastWorkingDate });
      setSaving(true);
      await apiPut(`/exits/${context.exitId}`, { last_working_date: lastWorkingDate });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["uae-exit", context.exitId] }),
        qc.invalidateQueries({ queryKey: ["exits"] }),
      ]);
      toast.success(t("exitManagement.lastWorkingDateSavedReviewThe_4c9b0bd"));
    } catch (error) {
      toast.error(
        locale.startsWith("en")
          ? await uaeRequestError(error)
          : exitRequestError(error, t("exitManagement.settlementError"), locale),
      );
    } finally {
      setSaving(false);
    }
  };

  const prepare = async () => {
    try {
      assertUaeFormValues(input);
      if (!input.finalSettlement || input.finalSettlement.terminationDate !== date)
        throw new Error(t("exitManagement.includeAFinalSettlementWithThe_74d3f5c"));
      setSaving(true);
      const response = await apiPost<UaeExitPreparation>(
        `/exits/${context.exitId}/uae-settlement`,
        { globalEmployeeId: employeeId, uaeInput: input },
      );
      if (!response.data) throw new Error(t("exitManagement.theServerDidNotReturnA_a8ba23a"));
      setPrepared(response.data);
      setDirty(false);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["uae-exit", context.exitId] }),
        qc.invalidateQueries({ queryKey: ["exits"] }),
        qc.invalidateQueries({ queryKey: ["global-employees"] }),
        qc.invalidateQueries({ queryKey: ["global-employees-for-runs"] }),
        qc.invalidateQueries({ queryKey: ["global-payroll-runs"] }),
        qc.invalidateQueries({ queryKey: ["global-payroll-run"] }),
      ]);
      toast.success(t("exitManagement.uaeSettlementPreparedReviewAndApprove_e3f9600"));
    } catch (error) {
      toast.error(
        locale.startsWith("en")
          ? await uaeRequestError(error)
          : exitRequestError(error, t("exitManagement.settlementError"), locale),
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="space-y-4 rounded-lg border border-blue-200 p-4">
      <h4 className="font-semibold">{t("exitManagement.uaeFinalSettlement_61c1bf5")}</h4>
      <p className="text-sm text-gray-600">
        {t("exitManagement.preparationRecordsTheEmployeeSLast_667944e")}
      </p>
      {context.warnings.map((warning, index) => (
        <p key={index} role="status" className="text-sm text-amber-800">
          {warning}
        </p>
      ))}
      {!closed && context.employees.every((item) => !item.run || item.run.status === "draft") && (
        <div className="flex flex-wrap items-end gap-3">
          <Input
            type="date"
            label={t("exitManagement.recordedLastWorkingDate_efe1b72")}
            aria-label={t("exitManagement.recordedLastWorkingDate_efe1b72")}
            value={lastWorkingDate}
            onChange={(event) => setLastWorkingDate(event.target.value)}
          />
          <Button
            variant="outline"
            disabled={saving || !lastWorkingDate || lastWorkingDate === date}
            onClick={saveDate}
          >
            {t("exitManagement.saveExitDate_b4d2484")}
          </Button>
        </div>
      )}
      <SelectField
        label={t("exitManagement.linkedUaeEmployment_9495df2")}
        aria-label={t("exitManagement.linkedUaeEmployment_9495df2")}
        value={employeeId}
        options={context.employees.map((item) => ({
          value: item.id,
          label: t("exitManagement.valueValueValue_def449d", {
            value0: item.name,
            value1: item.profile?.jurisdiction.toUpperCase() || t("exitManagement.copy_3b0706582"),
            value2: exitStatusLabel(item.status, t),
          }),
        }))}
        onChange={(event) => {
          setEmployeeId(event.target.value);
          setInput(inputFor(event.target.value));
          setDirty(false);
        }}
      />
      {!employee?.profile && (
        <p role="alert" className="text-sm text-amber-800">
          {t("exitManagement.configureTheLinkedEmployeeSUae_8bb6601")}{" "}
          {employee && (
            <a className="underline" href={`/global-payroll/employees/${employee.id}`}>
              {t("exitManagement.openEmployeeProfile_163d6f9")}
            </a>
          )}
        </p>
      )}
      {!date && (
        <p role="alert" className="text-sm text-amber-800">
          {t("exitManagement.aRecordedLastWorkingDateIs_185c625")}
        </p>
      )}
      {run && (
        <p className="text-sm">
          {t("exitManagement.runSummary", {
            period: new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(
              new Date(run.year, run.month - 1, 1),
            ),
            status: exitStatusLabel(run.status, t),
            approved: run.fnfCalculated
              ? t("exitManagement.yes_5397e05")
              : t("exitManagement.pending_96f608c"),
            paid: run.fnfPaid
              ? t("exitManagement.yes_5397e05")
              : t("exitManagement.pending_96f608c"),
          })}
        </p>
      )}
      {editable && date && (
        <UaePeriodForm
          value={input}
          onChange={(value) => {
            setInput(value);
            setDirty(true);
          }}
          year={year}
          month={month}
        />
      )}
      {!editable && !closed && (
        <p className="text-sm text-gray-600">
          {t("exitManagement.lockedRun", { status: exitStatusLabel(run?.status || "", t) })}
        </p>
      )}
      {calculation && (
        <div className="space-y-2 rounded-lg bg-gray-50 p-3 text-sm dark:bg-gray-800">
          <p className="font-medium">
            {t("exitManagement.calculationSummary", {
              state: dirty
                ? t("exitManagement.lastSaved_1b761be")
                : t("exitManagement.saved_c0ae8f6"),
              amount: aed(calculation.netSalary),
              date: formatDate(calculation.paymentDueDate, locale),
            })}
          </p>
          {calculation.finalSettlement && (
            <p>
              {t("exitManagement.calculationBreakdown", {
                gratuity: aed(calculation.finalSettlement.gratuity),
                leave: aed(calculation.finalSettlement.leaveEncashment),
                notice: aed(calculation.finalSettlement.noticePay),
              })}
            </p>
          )}
          {calculation.warnings.map((warning, index) => (
            <p key={index} className="text-amber-800">
              {warning}
            </p>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {editable && (
          <Button disabled={saving || !employee?.profile || !date} onClick={prepare}>
            {saving
              ? t("exitManagement.preparing_0b1d6c0")
              : t("exitManagement.prepareUaeSettlement_9394894")}
          </Button>
        )}
        {(run || prepared?.globalEmployeeId === employeeId) && (
          <Button
            variant="outline"
            disabled={saving || dirty}
            onClick={() => {
              const selectedPreparation =
                prepared?.globalEmployeeId === employeeId ? prepared : null;
              navigate("/global-payroll/runs", {
                state: run
                  ? { uaeRunId: run.id }
                  : selectedPreparation
                    ? { uaeExitPreparation: selectedPreparation }
                    : null,
              });
            }}
          >
            {run || prepared?.runId
              ? t("exitManagement.openPayrollRun_b790c3e")
              : t("exitManagement.createPayrollDraft_59691e5")}
          </Button>
        )}
      </div>
    </section>
  );
}

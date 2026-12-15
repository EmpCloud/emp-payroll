import { useTranslation } from "react-i18next";
import type {
  UaePeriodInput,
  UaeLeaveKind,
  UaeDeductionInput,
  UaeWpsCategory,
} from "@emp-payroll/shared";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SelectField } from "@/components/ui/SelectField";
import { UaeApprovedFields, UaeCheckbox, UaeMoneyField, UaeNumberField } from "./UaeFields";

export function UaePeriodForm({
  value,
  onChange,
  year,
  month,
}: {
  value: UaePeriodInput;
  onChange: (input: UaePeriodInput) => void;
  year: number;
  month: number;
}) {
  const { t, i18n } = useTranslation();
  const LEAVES = [
    ["annual", t("exitManagement.copy_c38c3518b")],
    ["sick", t("exitManagement.copy_494b237a3")],
    ["maternity", t("exitManagement.copy_4d00606cf")],
    ["parental", t("exitManagement.copy_d9dc7f7ea")],
    ["bereavement_spouse", t("exitManagement.copy_752cc7cc1")],
    ["bereavement_family", t("exitManagement.copy_e5c2e9de9")],
    ["study", t("exitManagement.copy_795e49c12")],
    ["unpaid", t("exitManagement.copy_03b089d67")],
  ].map(([value, label]) => ({ value, label }));
  const DEDUCTIONS = [
    ["loan", t("exitManagement.copy_814f46163")],
    ["overpayment", t("exitManagement.copy_5b87dd678")],
    ["disciplinary", t("exitManagement.copy_3d3e8e462")],
    ["court", t("exitManagement.copy_8bd134a77")],
    ["maintenance", t("exitManagement.copy_3d40d61fd")],
    ["damage", t("exitManagement.copy_38a333577")],
    ["voluntary", t("exitManagement.copy_845acbbbf")],
  ].map(([value, label]) => ({ value, label }));

  const patch = (fields: Partial<UaePeriodInput>) => onChange({ ...value, ...fields });
  const leaves = value.leaves || [];
  const earnings = value.variableEarnings || [];
  const deductions = value.deductions || [];
  const settlement = value.finalSettlement;
  const periodEnd = `${year}-${String(month).padStart(2, "0")}-${new Date(year, month, 0).getDate()}`;
  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-500">
        {t("exitManagement.enterOnlyThisPeriodSChanges_81b4d57")}
      </p>
      <UaeNumberField
        label={t("exitManagement.otherUnpaidAbsenceDaysThisMonth_6d084e4")}
        value={value.unpaidDays}
        max={31}
        onChange={(unpaidDays) => patch({ unpaidDays })}
      />
      <fieldset className="space-y-3 rounded-lg border p-3">
        <legend className="px-1 text-sm font-medium">{t("exitManagement.leave_7e3520a")}</legend>
        {leaves.map((leave, index) => (
          <div key={index} className="space-y-2 rounded bg-gray-50 p-3 dark:bg-gray-800">
            <div className="grid gap-3 sm:grid-cols-3">
              <SelectField
                label={t("exitManagement.leaveType_95f7c20")}
                aria-label={t("exitManagement.leaveValueType_2ab020d", { value0: index + 1 })}
                options={LEAVES}
                value={leave.kind}
                onChange={(e) =>
                  patch({
                    leaves: leaves.map((row, i) =>
                      i === index ? { ...row, kind: e.target.value as UaeLeaveKind } : row,
                    ),
                  })
                }
              />
              <UaeNumberField
                label={t("exitManagement.leaveValueDaysThisMonth_9ecc890", { value0: index + 1 })}
                value={leave.days}
                max={31}
                onChange={(days) =>
                  patch({
                    leaves: leaves.map((row, i) =>
                      i === index ? { ...row, days: days ?? NaN } : row,
                    ),
                  })
                }
              />
              <UaeNumberField
                label={t("exitManagement.daysUsedEarlierInEntitlementCycle_6945c61")}
                value={leave.usedToDate}
                onChange={(usedToDate) =>
                  patch({
                    leaves: leaves.map((row, i) => (i === index ? { ...row, usedToDate } : row)),
                  })
                }
              />
            </div>
            <Input
              label={t("exitManagement.leaveApprovalEntitlementReference_ede7d70")}
              aria-label={t("exitManagement.leaveValueApprovalReference_3003872", {
                value0: index + 1,
              })}
              value={leave.entitlementReference || ""}
              onChange={(e) =>
                patch({
                  leaves: leaves.map((row, i) =>
                    i === index
                      ? { ...row, entitlementReference: e.target.value || undefined }
                      : row,
                  ),
                })
              }
            />
            <Button
              size="sm"
              variant="outline"
              onClick={() => patch({ leaves: leaves.filter((_, i) => i !== index) })}
            >
              {t("exitManagement.removeLeave_c6ce711")}
            </Button>
          </div>
        ))}
        <Button
          size="sm"
          variant="outline"
          onClick={() => patch({ leaves: [...leaves, { kind: "annual", days: 0, usedToDate: 0 }] })}
        >
          {t("exitManagement.addLeave_4eb2ad8")}
        </Button>
      </fieldset>
      <details className="space-y-3 rounded-lg border p-3">
        <summary className="cursor-pointer text-sm font-medium">
          {t("exitManagement.overtimeAndRestHolidayWork_3800547")}
        </summary>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ["ordinaryHours", t("exitManagement.copy_4c16b9922")],
              ["nightHours", t("exitManagement.copy_817cae702")],
              ["restDays", t("exitManagement.copy_54084a76a")],
              ["publicHolidayDays", t("exitManagement.copy_89a6dd4dc")],
              ["compensatedRestDays", t("exitManagement.copy_bba6cf270")],
              ["compensatedPublicHolidayDays", t("exitManagement.copy_056b39115")],
            ] as const
          ).map(([key, label]) => (
            <UaeNumberField
              key={key}
              label={label}
              value={value.overtime?.[key]}
              onChange={(number) => patch({ overtime: { ...value.overtime, [key]: number } })}
            />
          ))}
        </div>
        <Input
          label={t("exitManagement.approvedWorkScheduleReference_b459756")}
          aria-label={t("exitManagement.approvedWorkScheduleReference_b459756")}
          value={value.overtime?.approvedScheduleReference || ""}
          onChange={(e) =>
            patch({
              overtime: {
                ...value.overtime,
                approvedScheduleReference: e.target.value || undefined,
              },
            })
          }
        />
        <p className="text-xs text-gray-500">
          {t("exitManagement.paidRestHolidayWorkNeedsAn_2fda0bb")}
        </p>
      </details>
      <fieldset className="space-y-3 rounded-lg border p-3">
        <legend className="px-1 text-sm font-medium">
          {t("exitManagement.variableEarningsAndReimbursements_eb96a8c")}
        </legend>
        {earnings.map((earning, index) => (
          <div key={index} className="space-y-2 rounded bg-gray-50 p-3 dark:bg-gray-800">
            <div className="grid gap-3 sm:grid-cols-3">
              <Input
                label={t("exitManagement.description_55f8ebc")}
                aria-label={t("exitManagement.earningValueDescription_bf3ee62", {
                  value0: index + 1,
                })}
                value={earning.name}
                onChange={(e) =>
                  patch({
                    variableEarnings: earnings.map((row, i) =>
                      i === index ? { ...row, name: e.target.value } : row,
                    ),
                  })
                }
              />
              <SelectField
                label={t("exitManagement.paymentType_f9fb949")}
                aria-label={t("exitManagement.earningValueType_dfe08de", { value0: index + 1 })}
                value={earning.kind || "earning"}
                options={[
                  { value: "earning", label: t("exitManagement.variableEarning_6c2c4dd") },
                  { value: "reimbursement", label: t("exitManagement.reimbursement_63de972") },
                ]}
                onChange={(e) =>
                  patch({
                    variableEarnings: earnings.map((row, i) =>
                      i === index
                        ? {
                            ...row,
                            kind: e.target.value as "earning" | "reimbursement",
                            wpsCategory:
                              e.target.value === "reimbursement" ? undefined : row.wpsCategory,
                          }
                        : row,
                    ),
                  })
                }
              />
              <UaeMoneyField
                label={t("exitManagement.earningValue_7e8b9c9", { value0: index + 1 })}
                value={earning.amount}
                required
                onChange={(amount) =>
                  patch({
                    variableEarnings: earnings.map((row, i) =>
                      i === index ? { ...row, amount: amount ?? NaN } : row,
                    ),
                  })
                }
              />
            </div>
            {earning.kind !== "reimbursement" && (
              <SelectField
                label={t("exitManagement.wpsVariablePayCategory_35307d2")}
                aria-label={t("exitManagement.earningValueWpsCategory_8aa108a", {
                  value0: index + 1,
                })}
                value={earning.wpsCategory || ""}
                options={[
                  { value: "", label: t("exitManagement.useAutomaticCategory_046601c") },
                  { value: "housing", label: t("exitManagement.housingAllowance_518fa33") },
                  { value: "conveyance", label: t("exitManagement.conveyanceAllowance_4b0dec1") },
                  { value: "medical", label: t("exitManagement.medicalAllowance_1181dc6") },
                  {
                    value: "annualPassage",
                    label: t("exitManagement.annualPassageLeaveTravel_2ba77e8"),
                  },
                  { value: "overtime", label: t("exitManagement.overtimeAllowance_30e744d") },
                  { value: "other", label: t("exitManagement.otherAllowance_66e52f9") },
                  { value: "leaveEncashment", label: t("exitManagement.leaveEncashment_c8b72d0") },
                ]}
                onChange={(event) =>
                  patch({
                    variableEarnings: earnings.map((row, i) =>
                      i === index
                        ? {
                            ...row,
                            wpsCategory: (event.target.value || undefined) as
                              | UaeWpsCategory
                              | undefined,
                          }
                        : row,
                    ),
                  })
                }
              />
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => patch({ variableEarnings: earnings.filter((_, i) => i !== index) })}
            >
              {t("exitManagement.removeEarning_83fee38")}
            </Button>
          </div>
        ))}
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            patch({ variableEarnings: [...earnings, { name: "", amount: 0, kind: "earning" }] })
          }
        >
          {t("exitManagement.addEarningReimbursement_bc4024a")}
        </Button>
      </fieldset>
      <fieldset className="space-y-3 rounded-lg border p-3">
        <legend className="px-1 text-sm font-medium">
          {t("exitManagement.authorisedDeductions_233d588")}
        </legend>
        {deductions.map((deduction, index) => (
          <div key={index} className="space-y-2 rounded bg-gray-50 p-3 dark:bg-gray-800">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label={t("exitManagement.deductionDescription_f702814")}
                aria-label={t("exitManagement.deductionValueDescription_301f4ea", {
                  value0: index + 1,
                })}
                value={deduction.name}
                onChange={(e) =>
                  patch({
                    deductions: deductions.map((row, i) =>
                      i === index ? { ...row, name: e.target.value } : row,
                    ),
                  })
                }
              />
              <SelectField
                label={t("exitManagement.deductionBasis_5d83284")}
                aria-label={t("exitManagement.deductionValueBasis_397d014", { value0: index + 1 })}
                value={deduction.kind}
                options={DEDUCTIONS}
                onChange={(e) =>
                  patch({
                    deductions: deductions.map((row, i) =>
                      i === index
                        ? { ...row, kind: e.target.value as UaeDeductionInput["kind"] }
                        : row,
                    ),
                  })
                }
              />
              <UaeMoneyField
                label={t("exitManagement.deductionValue_69f0a24", { value0: index + 1 })}
                value={deduction.amount}
                required
                onChange={(amount) =>
                  patch({
                    deductions: deductions.map((row, i) =>
                      i === index ? { ...row, amount: amount ?? NaN } : row,
                    ),
                  })
                }
              />
              <Input
                label={t("exitManagement.deductionAuthorisationReference_8d2d54f")}
                aria-label={t("exitManagement.deductionValueAuthorisationReference_ea3799a", {
                  value0: index + 1,
                })}
                value={deduction.reference}
                onChange={(e) =>
                  patch({
                    deductions: deductions.map((row, i) =>
                      i === index ? { ...row, reference: e.target.value } : row,
                    ),
                  })
                }
              />
            </div>
            <UaeCheckbox
              label={t("exitManagement.writtenEmployeeConsentRecorded_bf89eb4")}
              checked={deduction.consent}
              onChange={(consent) =>
                patch({
                  deductions: deductions.map((row, i) => (i === index ? { ...row, consent } : row)),
                })
              }
            />
            <UaeCheckbox
              label={t("exitManagement.courtOrderRecorded_bf62154")}
              checked={deduction.courtOrder}
              onChange={(courtOrder) =>
                patch({
                  deductions: deductions.map((row, i) =>
                    i === index ? { ...row, courtOrder } : row,
                  ),
                })
              }
            />
            <Button
              size="sm"
              variant="outline"
              onClick={() => patch({ deductions: deductions.filter((_, i) => i !== index) })}
            >
              {t("exitManagement.removeDeduction_b3cf566")}
            </Button>
          </div>
        ))}
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            patch({
              deductions: [
                ...deductions,
                { name: "", kind: "voluntary", amount: 0, reference: "" },
              ],
            })
          }
        >
          {t("exitManagement.addAuthorisedDeduction_7e60f78")}
        </Button>
      </fieldset>
      <details className="space-y-3 rounded-lg border p-3">
        <summary className="cursor-pointer text-sm font-medium">
          {t("exitManagement.actualIloePremiumCollection_ad95523")}
        </summary>
        <UaeCheckbox
          label={t("exitManagement.collectAPolicyPremiumDueThis_fa4602b")}
          checked={!!value.iloeCollection}
          onChange={(enabled) =>
            patch({
              iloeCollection: enabled
                ? {
                    amount: 0,
                    premium: 0,
                    vat: 0,
                    coverageMonths: 1,
                    dueOn: periodEnd,
                    reference: "",
                  }
                : undefined,
            })
          }
        />
        {value.iloeCollection && (
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["premium", t("exitManagement.copy_8caf6210b")],
                ["vat", t("exitManagement.copy_acd48ef8a")],
              ] as const
            ).map(([key, label]) => (
              <UaeMoneyField
                key={key}
                label={label}
                value={value.iloeCollection![key]}
                required
                onChange={(amount) => {
                  const collection = { ...value.iloeCollection!, [key]: amount ?? NaN };
                  patch({
                    iloeCollection: { ...collection, amount: collection.premium + collection.vat },
                  });
                }}
              />
            ))}
            <UaeNumberField
              label={t("exitManagement.monthsCoveredByThisPayment_14fa0e0")}
              value={value.iloeCollection.coverageMonths}
              integer
              max={24}
              onChange={(coverageMonths) =>
                patch({
                  iloeCollection: {
                    ...value.iloeCollection!,
                    coverageMonths: coverageMonths ?? NaN,
                  },
                })
              }
            />
            <Input
              label={t("exitManagement.iloePremiumDueOn_180e3fc")}
              aria-label={t("exitManagement.iloePremiumDueOn_180e3fc")}
              type="date"
              value={value.iloeCollection.dueOn}
              onChange={(e) =>
                patch({ iloeCollection: { ...value.iloeCollection!, dueOn: e.target.value } })
              }
            />
            <Input
              label={t("exitManagement.iloeInvoicePaymentApprovalReference_3e90e43")}
              aria-label={t("exitManagement.iloeInvoicePaymentApprovalReference_3e90e43")}
              value={value.iloeCollection.reference}
              onChange={(e) =>
                patch({ iloeCollection: { ...value.iloeCollection!, reference: e.target.value } })
              }
            />
          </div>
        )}
      </details>
      <details className="space-y-3 rounded-lg border p-3">
        <summary className="cursor-pointer text-sm font-medium">
          {t("exitManagement.reviewedPayrollAmounts_bef686d")}
        </summary>
        <p className="text-xs text-gray-500">
          {t("exitManagement.useDocumentedApprovalsForNonStandard_488bda4")}
        </p>
        {(
          [
            ["regularSalary", t("exitManagement.copy_5b9b4e367")],
            ["leaveDeduction", t("exitManagement.copy_c358f05f8")],
            ["overtimePay", t("exitManagement.copy_451b469cf")],
            ["deductionLimit", t("exitManagement.copy_56ecddd2e")],
          ] as const
        ).map(([key, label]) => (
          <UaeApprovedFields
            key={key}
            label={label}
            value={value.approvedAdjustments?.[key]}
            onChange={(amount) =>
              patch({ approvedAdjustments: { ...value.approvedAdjustments, [key]: amount } })
            }
          />
        ))}
      </details>
      <fieldset className="space-y-3 rounded-lg border p-3">
        <legend className="px-1 text-sm font-medium">
          {t("exitManagement.finalSettlement_c6fa7f8")}
        </legend>
        <UaeCheckbox
          label={t("exitManagement.includeFinalSettlementForThisEmployee_e7121b8")}
          checked={!!settlement}
          onChange={(enabled) =>
            patch({
              finalSettlement: enabled
                ? {
                    terminationDate: periodEnd,
                    unpaidServiceDays: 0,
                    noticePayDirection: "employer_pays",
                  }
                : undefined,
            })
          }
        />
        {settlement && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label={t("exitManagement.terminationDate_7932366")}
                aria-label={t("exitManagement.terminationDate_7932366")}
                type="date"
                value={settlement.terminationDate}
                onChange={(e) =>
                  patch({ finalSettlement: { ...settlement, terminationDate: e.target.value } })
                }
              />
              {(
                [
                  ["unpaidServiceDays", t("exitManagement.copy_69eb6e4cb")],
                  ["unusedAnnualLeaveDays", t("exitManagement.copy_805d7b5d6")],
                  ["noticePayDays", t("exitManagement.copy_1e7724774")],
                ] as const
              ).map(([key, label]) => (
                <UaeNumberField
                  key={key}
                  label={label}
                  value={settlement[key]}
                  onChange={(number) =>
                    patch({
                      finalSettlement: {
                        ...settlement,
                        [key]: number ?? (key === "unpaidServiceDays" ? NaN : undefined),
                      },
                    })
                  }
                />
              ))}
              <SelectField
                label={t("exitManagement.noticePayDirection_ea543ca")}
                aria-label={t("exitManagement.noticePayDirection_ea543ca")}
                value={settlement.noticePayDirection || "employer_pays"}
                options={[
                  {
                    value: "employer_pays",
                    label: t("exitManagement.employerPaysEmployee_df6240d"),
                  },
                  {
                    value: "employee_owes",
                    label: t("exitManagement.employeeOwesEmployer_5086629"),
                  },
                ]}
                onChange={(e) =>
                  patch({
                    finalSettlement: {
                      ...settlement,
                      noticePayDirection: e.target.value as "employer_pays" | "employee_owes",
                    },
                  })
                }
              />
              <UaeMoneyField
                label={t("exitManagement.gratuityPreviouslyPaid_0c8cd51")}
                value={settlement.gratuityAlreadyPaid}
                onChange={(gratuityAlreadyPaid) =>
                  patch({ finalSettlement: { ...settlement, gratuityAlreadyPaid } })
                }
              />
            </div>
            {(
              [
                ["approvedGratuity", t("exitManagement.copy_b3dc32647")],
                ["approvedLeaveEncashment", t("exitManagement.copy_5eb4ab9fc")],
                ["approvedNoticePay", t("exitManagement.copy_9df4ef25c")],
                ["annualWage", t("exitManagement.copy_865eff978")],
              ] as const
            ).map(([key, label]) => (
              <UaeApprovedFields
                key={key}
                label={label}
                value={settlement[key]}
                onChange={(amount) => patch({ finalSettlement: { ...settlement, [key]: amount } })}
              />
            ))}
          </>
        )}
      </fieldset>
    </div>
  );
}

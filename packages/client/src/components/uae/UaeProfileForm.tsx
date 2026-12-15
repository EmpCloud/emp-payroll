import { payrollText, usePayrollLanguage } from "@/lib/payroll-copy";
import type { UaeEmployeeProfile, UaePensionScheme } from "@emp-payroll/shared";
import { Input } from "@/components/ui/Input";
import { SelectField } from "@/components/ui/SelectField";
import { Button } from "@/components/ui/Button";
import { UaeApprovedFields, UaeCheckbox, UaeMoneyField, UaeNumberField } from "./UaeFields";

export const UAE_JURISDICTIONS = [
  {
    value: "federal",
    get label() {
      return payrollText("Federal private sector / ordinary free zone");
    },
  },
  { value: "difc", label: "DIFC" },
  { value: "adgm", label: "ADGM" },
];
const PENSIONS = [
  ["none", "No statutory pension"],
  ["gpssa_old", "GPSSA — existing regime"],
  ["gpssa_new", "GPSSA — new regime"],
  ["adpf_old", "Abu Dhabi Pension Fund — existing regime"],
  ["adpf_new", "Abu Dhabi Pension Fund — new regime"],
  ["sssf", "Sharjah Social Security Fund"],
  ["gcc", "GCC extension of protection"],
].map(([value, label]) => ({
  value,
  get label() {
    return payrollText(label);
  },
}));

export function newUaeProfile(effectiveFrom = ""): UaeEmployeeProfile {
  return {
    jurisdiction: "federal",
    effectiveFrom,
    nationality: "",
    basicSalary: 0,
    allowances: [],
    normalDailyHours: 8,
    workPattern: "full_time",
    pension: { scheme: "none" },
    iloe: { mode: "employee_paid" },
    healthInsuranceEmployer: 0,
    savings: { scheme: "gratuity" },
    wps: {},
  };
}

export function UaeProfileForm({
  value,
  onChange,
}: {
  value: UaeEmployeeProfile;
  onChange: (profile: UaeEmployeeProfile) => void;
}) {
  usePayrollLanguage();
  const patch = (fields: Partial<UaeEmployeeProfile>) => onChange({ ...value, ...fields });
  const pension = value.pension || { scheme: "none" as const };
  const setPension = (fields: Partial<NonNullable<UaeEmployeeProfile["pension"]>>) =>
    patch({ pension: { ...pension, ...fields } });
  const setSavings = (fields: Partial<UaeEmployeeProfile["savings"]>) =>
    patch({ savings: { ...value.savings, ...fields } });
  return (
    <div className="space-y-5">
      <p className="text-sm text-gray-500">
        {payrollText(
          "Amounts are monthly AED. Select the employee’s actual legal jurisdiction and pension registration. Changes to an existing profile must start on the first of a month. Existing payroll snapshots keep their original profile.",
        )}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          label={payrollText("Employment jurisdiction")}
          aria-label={payrollText("Employment jurisdiction")}
          options={UAE_JURISDICTIONS}
          value={value.jurisdiction}
          onChange={(e) =>
            patch({ jurisdiction: e.target.value as UaeEmployeeProfile["jurisdiction"] })
          }
        />
        <Input
          label={payrollText("Profile effective from")}
          aria-label={payrollText("Profile effective from")}
          type="date"
          value={value.effectiveFrom}
          onChange={(e) => patch({ effectiveFrom: e.target.value })}
        />
        <Input
          label={payrollText("Nationality (ISO country code)")}
          aria-label={payrollText("Nationality (ISO country code)")}
          placeholder={payrollText("AE, IN, SA…")}
          maxLength={2}
          value={value.nationality}
          onChange={(e) => patch({ nationality: e.target.value.toUpperCase() })}
        />
        <SelectField
          label={payrollText("Work pattern")}
          aria-label={payrollText("Work pattern")}
          value={value.workPattern || "full_time"}
          options={[
            { value: "full_time", label: payrollText("Full time") },
            { value: "part_time", label: payrollText("Part time") },
            { value: "temporary", label: payrollText("Temporary") },
            { value: "domestic", label: payrollText("Domestic worker — separate rules") },
          ]}
          onChange={(e) =>
            patch({ workPattern: e.target.value as UaeEmployeeProfile["workPattern"] })
          }
        />
        <UaeMoneyField
          label={payrollText("Monthly basic salary")}
          value={value.basicSalary}
          required
          onChange={(amount) => patch({ basicSalary: amount ?? NaN })}
        />
        <UaeNumberField
          label={payrollText("Normal daily working hours")}
          value={value.normalDailyHours}
          max={12}
          onChange={(hours) => patch({ normalDailyHours: hours ?? NaN })}
        />
        <Input
          label={payrollText("Probation ends on")}
          aria-label={payrollText("Probation ends on")}
          type="date"
          value={value.probationEndsOn || ""}
          onChange={(e) => patch({ probationEndsOn: e.target.value || null })}
        />
        <UaeNumberField
          label={payrollText("Salary due day next month (optional)")}
          value={value.salaryPaymentDay}
          integer
          max={28}
          onChange={(day) => patch({ salaryPaymentDay: day })}
        />
      </div>
      <UaeCheckbox
        label={payrollText("Shift worker")}
        checked={value.isShiftWorker}
        onChange={(isShiftWorker) => patch({ isShiftWorker })}
      />
      <fieldset className="space-y-3 rounded-lg border p-3">
        <legend className="px-1 font-medium">{payrollText("Fixed monthly allowances")}</legend>
        {value.allowances.map((row, index) => (
          <div key={index} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <Input
              aria-label={payrollText("Allowance {{value0}} name", { value0: index + 1 })}
              label={payrollText("Allowance name")}
              value={row.name}
              onChange={(e) =>
                patch({
                  allowances: value.allowances.map((item, i) =>
                    i === index ? { ...item, name: e.target.value } : item,
                  ),
                })
              }
            />
            <UaeMoneyField
              label={payrollText("Allowance {{value0}}", { value0: index + 1 })}
              value={row.amount}
              required
              onChange={(amount) =>
                patch({
                  allowances: value.allowances.map((item, i) =>
                    i === index ? { ...item, amount: amount ?? NaN } : item,
                  ),
                })
              }
            />
            <Button
              variant="outline"
              size="sm"
              aria-label={payrollText("Remove allowance {{value0}}", { value0: index + 1 })}
              onClick={() => patch({ allowances: value.allowances.filter((_, i) => i !== index) })}
            >
              {payrollText("Remove")}
            </Button>
          </div>
        ))}
        <Button
          size="sm"
          variant="outline"
          onClick={() => patch({ allowances: [...value.allowances, { name: "", amount: 0 }] })}
        >
          {payrollText("Add allowance")}
        </Button>
      </fieldset>
      <fieldset className="space-y-3 rounded-lg border p-3">
        <legend className="px-1 font-medium">{payrollText("Pension registration")}</legend>
        <p className="text-xs text-gray-500">
          {payrollText(
            "Use the authority’s registered contribution salary and applicable salary year. This is not prorated earned pay.",
          )}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField
            label={payrollText("Pension authority and regime")}
            aria-label={payrollText("Pension authority and regime")}
            options={PENSIONS}
            value={pension.scheme}
            onChange={(e) => setPension({ scheme: e.target.value as UaePensionScheme })}
          />
          <SelectField
            label={payrollText("Pension sector")}
            aria-label={payrollText("Pension sector")}
            value={pension.sector || "private"}
            options={[
              { value: "private", label: payrollText("Private") },
              { value: "government", label: payrollText("Government") },
            ]}
            onChange={(e) => setPension({ sector: e.target.value as "private" | "government" })}
          />
        </div>
        {pension.scheme === "none" && (
          <Input
            label={payrollText(
              "Pension authority exemption reference (required for UAE / GCC nationals)",
            )}
            aria-label={payrollText("Pension authority exemption reference")}
            value={pension.authorityReference || ""}
            onChange={(e) => setPension({ authorityReference: e.target.value || undefined })}
          />
        )}
        {pension.scheme !== "none" && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                type="date"
                label={payrollText("First insured / membership date")}
                aria-label={payrollText("First insured / membership date")}
                value={pension.firstInsuredOn || ""}
                onChange={(e) => setPension({ firstInsuredOn: e.target.value || undefined })}
              />
              <UaeMoneyField
                label={payrollText("Registered pension contribution salary")}
                value={pension.contributionSalary}
                onChange={(contributionSalary) => setPension({ contributionSalary })}
              />
              <UaeNumberField
                label={payrollText("Pension salary reference year")}
                integer
                value={pension.salaryYear}
                onChange={(salaryYear) => setPension({ salaryYear })}
              />
              <Input
                label={payrollText("Pension authority reference")}
                aria-label={payrollText("Pension authority reference")}
                value={pension.authorityReference || ""}
                onChange={(e) => setPension({ authorityReference: e.target.value || undefined })}
              />
            </div>
            {pension.scheme === "gcc" && (
              <div className="space-y-3 rounded bg-gray-50 p-3 dark:bg-gray-800">
                <p className="text-xs text-gray-500">
                  {payrollText(
                    "Enter the home-country authority’s approved rates and salary limits; rates are percentages.",
                  )}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ["employeeRate", payrollText("GCC employee rate (%)")],
                      ["employerRate", payrollText("GCC employer rate (%)")],
                      ["governmentRate", payrollText("GCC government rate (%)")],
                    ] as const
                  ).map(([key, label]) => (
                    <UaeNumberField
                      key={key}
                      label={label}
                      value={pension.gcc?.[key]}
                      max={100}
                      onChange={(rate) =>
                        setPension({
                          gcc: {
                            employeeRate: 0,
                            employerRate: 0,
                            minimumSalary: 0,
                            maximumSalary: 0,
                            effectiveFrom: "",
                            reference: "",
                            ...pension.gcc,
                            [key]: rate ?? 0,
                          },
                        })
                      }
                    />
                  ))}
                  {(
                    [
                      ["minimumSalary", payrollText("GCC minimum salary")],
                      ["maximumSalary", payrollText("GCC maximum salary")],
                    ] as const
                  ).map(([key, label]) => (
                    <UaeMoneyField
                      key={key}
                      label={label}
                      value={pension.gcc?.[key]}
                      onChange={(amount) =>
                        setPension({
                          gcc: {
                            employeeRate: 0,
                            employerRate: 0,
                            minimumSalary: 0,
                            maximumSalary: 0,
                            effectiveFrom: "",
                            reference: "",
                            ...pension.gcc,
                            [key]: amount ?? 0,
                          },
                        })
                      }
                    />
                  ))}
                  {(
                    [
                      ["effectiveFrom", payrollText("GCC rates effective from")],
                      ["effectiveTo", payrollText("GCC rates effective until")],
                      ["reference", payrollText("GCC authority approval reference")],
                    ] as const
                  ).map(([key, label]) => (
                    <Input
                      key={key}
                      label={label}
                      aria-label={label}
                      type={key === "reference" ? "text" : "date"}
                      value={pension.gcc?.[key] || ""}
                      onChange={(e) =>
                        setPension({
                          gcc: {
                            employeeRate: 0,
                            employerRate: 0,
                            minimumSalary: 0,
                            maximumSalary: 0,
                            effectiveFrom: "",
                            reference: "",
                            ...pension.gcc,
                            [key]: e.target.value || undefined,
                          },
                        })
                      }
                    />
                  ))}
                </div>
              </div>
            )}
            <details className="space-y-3">
              <summary className="cursor-pointer text-sm font-medium">
                {payrollText("Authority-approved pension adjustment for a specific month")}
              </summary>
              <UaeCheckbox
                label={payrollText("Use reviewed contribution amounts for a specific month")}
                checked={!!pension.approvedPeriodAmounts}
                onChange={(enabled) =>
                  setPension({
                    approvedPeriodAmounts: enabled
                      ? {
                          employee: 0,
                          employer: 0,
                          government: 0,
                          reference: "",
                          month: new Date().getMonth() + 1,
                          year: new Date().getFullYear(),
                        }
                      : undefined,
                  })
                }
              />
              {pension.approvedPeriodAmounts && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ["employee", payrollText("Approved employee pension")],
                      ["employer", payrollText("Approved employer pension")],
                      ["government", payrollText("Approved government pension")],
                    ] as const
                  ).map(([key, label]) => (
                    <UaeMoneyField
                      key={key}
                      label={label}
                      value={pension.approvedPeriodAmounts![key]}
                      required
                      onChange={(amount) =>
                        setPension({
                          approvedPeriodAmounts: {
                            ...pension.approvedPeriodAmounts!,
                            [key]: amount ?? NaN,
                          },
                        })
                      }
                    />
                  ))}
                  <Input
                    label={payrollText("Adjustment approval reference")}
                    aria-label={payrollText("Adjustment approval reference")}
                    value={pension.approvedPeriodAmounts.reference}
                    onChange={(e) =>
                      setPension({
                        approvedPeriodAmounts: {
                          ...pension.approvedPeriodAmounts!,
                          reference: e.target.value,
                        },
                      })
                    }
                  />
                  {(
                    [
                      ["month", payrollText("Adjustment month")],
                      ["year", payrollText("Adjustment year")],
                    ] as const
                  ).map(([key, label]) => (
                    <UaeNumberField
                      key={key}
                      label={label}
                      integer
                      max={key === "month" ? 12 : undefined}
                      value={pension.approvedPeriodAmounts![key]}
                      onChange={(number) =>
                        setPension({
                          approvedPeriodAmounts: {
                            ...pension.approvedPeriodAmounts!,
                            [key]: number ?? NaN,
                          },
                        })
                      }
                    />
                  ))}
                </div>
              )}
            </details>
          </>
        )}
      </fieldset>
      <fieldset className="space-y-3 rounded-lg border p-3">
        <legend className="px-1 font-medium">{payrollText("ILOE and health insurance")}</legend>
        <SelectField
          label={payrollText("ILOE payment arrangement")}
          aria-label={payrollText("ILOE payment arrangement")}
          value={value.iloe.mode}
          options={[
            { value: "employee_paid", label: payrollText("Employee pays insurer directly") },
            {
              value: "employer_collected",
              label: payrollText("Employer collects an actual premium when due"),
            },
            { value: "exempt", label: payrollText("Exempt — record reason") },
          ]}
          onChange={(e) =>
            patch({
              iloe: { ...value.iloe, mode: e.target.value as UaeEmployeeProfile["iloe"]["mode"] },
            })
          }
        />
        <p className="text-xs text-gray-500">
          {payrollText(
            "Selecting employer collection does not create a recurring deduction. Enter each actual policy premium in the payroll period.",
          )}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={payrollText("ILOE policy reference")}
            aria-label={payrollText("ILOE policy reference")}
            value={value.iloe.policyReference || ""}
            onChange={(e) =>
              patch({ iloe: { ...value.iloe, policyReference: e.target.value || undefined } })
            }
          />
          {value.iloe.mode === "exempt" && (
            <Input
              label={payrollText("ILOE exemption reason")}
              aria-label={payrollText("ILOE exemption reason")}
              value={value.iloe.exemptionReason || ""}
              onChange={(e) => patch({ iloe: { ...value.iloe, exemptionReason: e.target.value } })}
            />
          )}
          <Input
            type="date"
            label={payrollText("ILOE policy starts on")}
            aria-label={payrollText("ILOE policy starts on")}
            value={value.iloe.policyStartsOn || ""}
            onChange={(e) =>
              patch({ iloe: { ...value.iloe, policyStartsOn: e.target.value || undefined } })
            }
          />
          <SelectField
            label={payrollText("ILOE policy term")}
            aria-label={payrollText("ILOE policy term")}
            value={value.iloe.policyMonths || ""}
            options={[
              { value: "", label: payrollText("Select if applicable") },
              { value: "12", label: payrollText("12 months") },
              { value: "24", label: payrollText("24 months") },
            ]}
            onChange={(e) =>
              patch({
                iloe: {
                  ...value.iloe,
                  policyMonths: e.target.value ? (Number(e.target.value) as 12 | 24) : undefined,
                },
              })
            }
          />
          <SelectField
            label={payrollText("ILOE payment frequency")}
            aria-label={payrollText("ILOE payment frequency")}
            value={value.iloe.paymentFrequency || ""}
            options={[
              { value: "", label: payrollText("Select if applicable") },
              ...[
                ["monthly", payrollText("Monthly")],
                ["quarterly", payrollText("Quarterly")],
                ["semi_annually", payrollText("Every six months")],
                ["annually", payrollText("Annually")],
                ["in_full", payrollText("In full")],
              ].map(([option, label]) => ({ value: option, label })),
            ]}
            onChange={(e) =>
              patch({
                iloe: {
                  ...value.iloe,
                  paymentFrequency:
                    (e.target.value as UaeEmployeeProfile["iloe"]["paymentFrequency"]) || undefined,
                },
              })
            }
          />
          <UaeMoneyField
            label={payrollText("Monthly employer health insurance cost")}
            value={value.healthInsuranceEmployer}
            required
            onChange={(amount) => patch({ healthInsuranceEmployer: amount ?? NaN })}
          />
        </div>
      </fieldset>
      <fieldset className="space-y-3 rounded-lg border p-3">
        <legend className="px-1 font-medium">{payrollText("End-of-service savings")}</legend>
        {value.jurisdiction === "difc" && pension.scheme !== "none" && (
          <p className="text-xs text-gray-500">
            {payrollText(
              "For DIFC pension members, record the reviewed qualifying-scheme top-up below, including zero with its assessment reference, or a documented exemption.",
            )}
          </p>
        )}
        <SelectField
          label={payrollText("Savings / gratuity scheme")}
          aria-label={payrollText("Savings / gratuity scheme")}
          value={value.savings.scheme}
          options={[
            ["gratuity", payrollText("Traditional gratuity")],
            ["federal_savings", payrollText("Federal alternative savings scheme")],
            ["dews", payrollText("DIFC DEWS")],
            ["alternative", payrollText("Approved alternative scheme")],
          ].map(([option, label]) => ({ value: option, label }))}
          onChange={(e) =>
            setSavings({ scheme: e.target.value as UaeEmployeeProfile["savings"]["scheme"] })
          }
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            type="date"
            label={payrollText("Savings enrollment date")}
            aria-label={payrollText("Savings enrollment date")}
            value={value.savings.enrolledOn || ""}
            onChange={(e) => setSavings({ enrolledOn: e.target.value || undefined })}
          />
          <Input
            type="date"
            label={payrollText("Continuous service start date")}
            aria-label={payrollText("Continuous service start date")}
            value={value.savings.continuousServiceStartDate || ""}
            onChange={(e) =>
              setSavings({ continuousServiceStartDate: e.target.value || undefined })
            }
          />
          <Input
            label={payrollText("Scheme exemption / election reference")}
            aria-label={payrollText("Scheme exemption / election reference")}
            value={value.savings.exemptionReference || ""}
            onChange={(e) => setSavings({ exemptionReference: e.target.value || undefined })}
          />
        </div>
        <UaeApprovedFields
          label={payrollText("Approved monthly scheme contribution")}
          value={value.savings.approvedMonthlyContribution}
          onChange={(approvedMonthlyContribution) => setSavings({ approvedMonthlyContribution })}
        />
        <UaeApprovedFields
          label={payrollText("Preserved gratuity before enrollment")}
          value={value.savings.frozenGratuity}
          onChange={(approved) =>
            setSavings({
              frozenGratuity: approved
                ? { ...approved, asOf: value.savings.frozenGratuity?.asOf || "" }
                : undefined,
            })
          }
        />
        {value.savings.frozenGratuity && (
          <Input
            type="date"
            label={payrollText("Preserved gratuity as of")}
            aria-label={payrollText("Preserved gratuity as of")}
            value={value.savings.frozenGratuity.asOf}
            onChange={(e) =>
              setSavings({
                frozenGratuity: { ...value.savings.frozenGratuity!, asOf: e.target.value },
              })
            }
          />
        )}
      </fieldset>
      <fieldset className="space-y-3 rounded-lg border p-3">
        <legend className="px-1 font-medium">
          {payrollText("Gratuity liability opening history")}
        </legend>
        <p className="text-xs text-gray-500">
          {payrollText(
            "For each reporting month, record a verified opening baseline dated exactly the previous month-end. Include cumulative unpaid service and gratuity already paid; confirm zero values against the employee’s records. An older baseline does not roll forward automatically.",
          )}
        </p>
        <UaeCheckbox
          label={payrollText("Verified gratuity history is available")}
          checked={!!value.gratuityHistory}
          onChange={(enabled) =>
            patch({
              gratuityHistory: enabled
                ? { asOf: "", cumulativeUnpaidServiceDays: 0, settlementsPaid: 0, reference: "" }
                : undefined,
            })
          }
        />
        {value.gratuityHistory && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label={payrollText("History verified as of")}
                aria-label={payrollText("History verified as of")}
                type="date"
                value={value.gratuityHistory.asOf}
                onChange={(e) =>
                  patch({ gratuityHistory: { ...value.gratuityHistory!, asOf: e.target.value } })
                }
              />
              <UaeNumberField
                label={payrollText("Cumulative unpaid service days")}
                value={value.gratuityHistory.cumulativeUnpaidServiceDays}
                onChange={(days) =>
                  patch({
                    gratuityHistory: {
                      ...value.gratuityHistory!,
                      cumulativeUnpaidServiceDays: days ?? NaN,
                    },
                  })
                }
              />
              <UaeMoneyField
                label={payrollText("Gratuity settlements paid through baseline")}
                value={value.gratuityHistory.settlementsPaid}
                required
                onChange={(amount) =>
                  patch({
                    gratuityHistory: { ...value.gratuityHistory!, settlementsPaid: amount ?? NaN },
                  })
                }
              />
              <Input
                label={payrollText("Service and settlement history evidence")}
                aria-label={payrollText("Service and settlement history evidence")}
                value={value.gratuityHistory.reference}
                onChange={(e) =>
                  patch({
                    gratuityHistory: { ...value.gratuityHistory!, reference: e.target.value },
                  })
                }
              />
            </div>
            <UaeApprovedFields
              label={payrollText("Reviewed annual benefit wage (ADGM)")}
              value={value.gratuityHistory.annualWage}
              onChange={(annualWage) =>
                patch({ gratuityHistory: { ...value.gratuityHistory!, annualWage } })
              }
            />
          </>
        )}
      </fieldset>
      <fieldset className="space-y-3 rounded-lg border p-3">
        <legend className="px-1 font-medium">{payrollText("Wage Protection System")}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ["employeeId", payrollText("WPS employee / labour ID")],
              ["routingCode", payrollText("Employee bank / agent routing code")],
              ["accountNumber", payrollText("WPS IBAN / account number")],
            ] as const
          ).map(([key, label]) => (
            <Input
              key={key}
              label={label}
              aria-label={label}
              value={value.wps[key] || ""}
              onChange={(e) => patch({ wps: { ...value.wps, [key]: e.target.value || undefined } })}
            />
          ))}
        </div>
        <UaeCheckbox
          label={payrollText("Documented WPS exemption")}
          checked={!!value.wps.exemption}
          onChange={(enabled) =>
            patch({
              wps: { ...value.wps, exemption: enabled ? { reason: "", reference: "" } : undefined },
            })
          }
        />
        {value.wps.exemption && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={payrollText("WPS exemption reason")}
              aria-label={payrollText("WPS exemption reason")}
              value={value.wps.exemption.reason}
              onChange={(e) =>
                patch({
                  wps: {
                    ...value.wps,
                    exemption: { ...value.wps.exemption!, reason: e.target.value },
                  },
                })
              }
            />
            <Input
              label={payrollText("WPS exemption approval reference")}
              aria-label={payrollText("WPS exemption approval reference")}
              value={value.wps.exemption.reference}
              onChange={(e) =>
                patch({
                  wps: {
                    ...value.wps,
                    exemption: { ...value.wps.exemption!, reference: e.target.value },
                  },
                })
              }
            />
          </div>
        )}
      </fieldset>
    </div>
  );
}

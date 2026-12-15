import i18n from "./i18n";
import { useTranslation } from "react-i18next";
import { uaeRequestError } from "./uae-payroll";
export { payrollLocale } from "./payroll-locale";

/** Subscribe components containing legacy static metadata to live language changes. */
export function usePayrollLanguage() {
  useTranslation("payrollCopy");
}

/** Literal source keys make the remaining Payroll copy readable and translator-searchable. */
export function payrollText(source: string, values: Record<string, unknown> = {}): string {
  return i18n.t(source, {
    ...values,
    ns: "payrollCopy",
    keySeparator: false,
    nsSeparator: false,
    defaultValue: source,
  });
}

const ENUM_LABELS: Record<string, string> = {
  active: "Active",
  inactive: "Inactive",
  draft: "Draft",
  processing: "Processing",
  computed: "Computed",
  approved: "Approved",
  paid: "Paid",
  cancelled: "Cancelled",
  generated: "Generated",
  sent: "Sent",
  viewed: "Viewed",
  disputed: "Disputed",
  processed: "Processed",
  reversed: "Reversed",
  resolved: "Resolved",
  pending: "Pending",
  rejected: "Rejected",
  initiated: "Initiated",
  completed: "Completed",
  in_progress: "In Progress",
  failed: "Failed",
  queued: "Queued",
  created: "Created",
  submitted: "Submitted",
  accepted: "Accepted",
  refunded: "Refunded",
  offboarding: "Employee departure",
  terminated: "Terminated",
  male: "Male",
  female: "Female",
  other: "Other",
  monthly: "Monthly",
  annually: "Annually",
  annual: "Annual",
  weekly: "Weekly",
  biweekly: "Every two weeks",
  semi_monthly: "Twice a month",
  quarterly: "Quarterly",
  daily: "Daily",
  full_time: "Full time",
  part_time: "Part time",
  contractor: "Contractor",
  intern: "Intern",
  consultant: "Consultant",
  permanent: "Permanent",
  probation: "Probation",
  temporary: "Temporary",
  eor: "Employer of record",
  direct_hire: "Direct hire",
  indefinite: "Indefinite",
  fixed_term: "Fixed term",
  employee: "Employee",
  payroll_run: "Payroll Run",
  payslip: "Payslip",
  salary: "Salary",
  organization: "Organization",
  none: "None",
  old: "Old",
  new: "New",
  employee_paid: "Employee pays",
  employer_paid: "Employer pays",
  employer_collects: "Employer collects",
  gratuity: "End-of-service benefit",
  savings: "Savings",
  wage_ceiling: "Wages above entry ceiling",
  exempt: "Verified exemption",
  ineligible: "Other verified ineligibility",
  employer_savings: "Employer savings",
  dews: "DIFC employee workplace savings",
  gpssa_old: "GPSSA — existing regime",
  gpssa_new: "GPSSA — new regime",
  adpf_old: "Abu Dhabi Pension Fund — existing regime",
  adpf_new: "Abu Dhabi Pension Fund — new regime",
  sssf: "Sharjah Social Security Fund",
  gcc: "GCC extension of protection",
  personal: "Personal",
  salary_advance: "Salary advance",
  emergency: "Emergency",
  education: "Education",
  housing: "Housing",
  medical: "Medical",
  vehicle: "Vehicle",
  offer_letter: "Offer letter",
  appointment_letter: "Appointment letter",
  contract: "Contract",
  increment_letter: "Salary increment letter",
  experience_letter: "Experience letter",
  relieving_letter: "Employee release letter",
  id_proof: "Identity proof",
  address_proof: "Address proof",
  bank_statement: "Bank statement",
  certificate: "Certificate",
  resume: "Resume",
  federal: "Federal private sector / ordinary free zone",
};

/** Only application-owned enum fields are passed here; their stored/API values never change. */
export function payrollEnum(value: unknown): string {
  const raw = String(value ?? "");
  const label = ENUM_LABELS[raw];
  return label ? payrollText(label) : raw.replace(/_/g, " ");
}

/** Marks an application-authored validation message that has already been localized. */
export class PayrollValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PayrollValidationError";
  }
}

/** Preserve trusted local validation; localize known service messages and fall back for unknown prose. */
export function payrollError(error: unknown, fallback: string): string {
  if (error instanceof PayrollValidationError) return error.message || fallback;
  const response = (error as { response?: { data?: { error?: { message?: unknown } } } })?.response;
  const message =
    response?.data?.error?.message || (error instanceof Error ? error.message : undefined);
  if (typeof message !== "string") return fallback;
  if ((i18n.resolvedLanguage || i18n.language).startsWith("en")) return message;
  return i18n.exists(message, { ns: "payrollCopy", keySeparator: false, nsSeparator: false })
    ? payrollText(message)
    : fallback;
}

/** Keep the pure UAE validation/calculation module independent from browser i18n. */
export async function payrollUaeError(error: unknown): Promise<string> {
  const message = await uaeRequestError(error);
  if ((i18n.resolvedLanguage || i18n.language).startsWith("en")) return message;
  switch (message) {
    case "Enter the UAE profile’s effective date.":
      return payrollText("Enter the UAE profile’s effective date.");
    case "Enter the employee’s two-letter nationality country code.":
      return payrollText("Enter the employee’s two-letter nationality country code.");
    case "Monthly basic salary must be greater than zero.":
      return payrollText("Monthly basic salary must be greater than zero.");
    case "Normal daily working hours must be greater than 0 and no more than 12.":
      return payrollText("Normal daily working hours must be greater than 0 and no more than 12.");
    case "Enter a name for each fixed allowance.":
      return payrollText("Enter a name for each fixed allowance.");
  }
  return payrollError(
    new Error(message),
    payrollText("Unable to complete this UAE payroll action. Check the inputs and try again."),
  );
}

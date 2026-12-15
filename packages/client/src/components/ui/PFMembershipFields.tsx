import { payrollText, usePayrollLanguage } from "@/lib/payroll-copy";
import type { PFDetails } from "@emp-payroll/shared";
import { Input } from "./Input";
import { SelectField } from "./SelectField";

export function readPFMembershipFields(form: FormData) {
  const value = (key: string) => String(form.get(key) || "");
  return {
    employerContributionRate: Number(value("employerContributionRate") || 12),
    exclusionReason: value("pfExclusionReason") || null,
    epsExclusionReason: value("epsExclusionReason") || null,
    isEpsMember: value("isEpsMember") === "" ? null : value("isEpsMember") === "true",
    pfMembershipDate: value("pfMembershipDate") || null,
    epsMembershipDate: value("epsMembershipDate") || null,
    membershipWages: value("membershipWages") === "" ? null : Number(value("membershipWages")),
  };
}

export function PFMembershipFields({ details = {} }: { details?: Partial<PFDetails> }) {
  usePayrollLanguage();
  return (
    <>
      <SelectField
        id="employerContributionRate"
        name="employerContributionRate"
        label={payrollText("Employer PF rate")}
        defaultValue={String(details.employerContributionRate ?? 12)}
        options={[
          { value: "12", label: payrollText("12% (standard)") },
          { value: "10", label: payrollText("10% (notified establishment only)") },
        ]}
      />
      <SelectField
        id="pfExclusionReason"
        name="pfExclusionReason"
        label={payrollText("PF exclusion reason")}
        defaultValue={details.exclusionReason || ""}
        options={[
          { value: "", label: payrollText("None / not recorded") },
          { value: "wage_ceiling", label: payrollText("Wages above entry ceiling") },
          { value: "exempt", label: payrollText("Verified exemption") },
        ]}
      />
      <SelectField
        id="isEpsMember"
        name="isEpsMember"
        label={payrollText("Recorded EPS membership")}
        defaultValue={details.isEpsMember == null ? "" : String(details.isEpsMember)}
        options={[
          { value: "", label: payrollText("Use existing membership rules") },
          { value: "true", label: payrollText("Recorded EPS member") },
          { value: "false", label: payrollText("Recorded EPS exclusion") },
        ]}
      />
      <SelectField
        id="epsExclusionReason"
        name="epsExclusionReason"
        label={payrollText("EPS exclusion reason")}
        defaultValue={details.epsExclusionReason || ""}
        options={[
          { value: "", label: payrollText("None / not recorded") },
          { value: "wage_ceiling", label: payrollText("Wages above entry ceiling") },
          { value: "ineligible", label: payrollText("Other verified ineligibility") },
        ]}
      />
      <Input
        id="pfMembershipDate"
        name="pfMembershipDate"
        label={payrollText("PF membership start")}
        type="date"
        defaultValue={details.pfMembershipDate || ""}
      />
      <Input
        id="epsMembershipDate"
        name="epsMembershipDate"
        label={payrollText("EPS membership start")}
        type="date"
        defaultValue={details.epsMembershipDate || ""}
      />
      <Input
        id="membershipWages"
        name="membershipWages"
        label={payrollText("Monthly PF wages at eligibility review (₹)")}
        type="number"
        min="0"
        step="0.01"
        defaultValue={details.membershipWages ?? ""}
      />
      <p className="col-span-full text-xs text-gray-500">
        {payrollText(
          "For a wage-ceiling exclusion, record monthly statutory wages at the 17 September 2026 review, or at entry for a later hire. Keep this value when wages rise so membership history remains accurate. Previously wage-ceiling-excluded employees whose review wages are above ₹15,000 and up to ₹25,000 are covered from 17 September 2026 (or their later joining date), even while the earlier exclusion remains recorded. September uses ₹15,000 through 16 September and ₹25,000 from 17 September.",
        )}
      </p>
    </>
  );
}

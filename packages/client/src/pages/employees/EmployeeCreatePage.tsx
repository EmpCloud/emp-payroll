import { payrollText, usePayrollLanguage, payrollError } from "@/lib/payroll-copy";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SelectField } from "@/components/ui/SelectField";
import { PFMembershipFields, readPFMembershipFields } from "@/components/ui/PFMembershipFields";
import { Card, CardHeader, CardContent, CardTitle } from "@/components/ui/Card";
import { useCreateEmployee, useDepartments } from "@/api/hooks";
import { ArrowLeft } from "lucide-react";
import toast from "react-hot-toast";

// Today's date (local) as YYYY-MM-DD — used to cap the DOB <input type="date" max=".."/>
function todayISO() {
  const t = new Date();
  const y = t.getFullYear();
  const m = String(t.getMonth() + 1).padStart(2, "0");
  const d = String(t.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Bank name: letters (including accented/i18n), spaces, and . , & -
// Pure numeric or any embedded digit is rejected.
const BANK_NAME_REGEX = /^[\p{L}\s.,&-]+$/u;

// Person name — letters, spaces, apostrophes, hyphens, periods. No digits. (#11)
const PERSON_NAME_REGEX = /^[\p{L}\s.'-]+$/u;
// Phone — digits, +, spaces, hyphens, parentheses. No alphabets. (#11)
const PHONE_REGEX = /^[+\d][\d\s()-]{0,19}$/;

export function EmployeeCreatePage() {
  usePayrollLanguage();
  const navigate = useNavigate();
  const mutation = useCreateEmployee();
  const { data: deptRes } = useDepartments();
  const departments: { id: string; name: string }[] = deptRes?.data || [];
  const maxDob = todayISO();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const get = (k: string) => fd.get(k) as string;

    // ---- Client-side validation (server re-validates) ----
    const dobStr = get("dob");
    if (dobStr) {
      const dob = new Date(dobStr);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      dob.setHours(0, 0, 0, 0);
      if (Number.isNaN(dob.getTime()) || dob.getTime() >= today.getTime()) {
        toast.error(payrollText("Date of birth must be in the past"));
        return;
      }
    }

    const bankName = get("bank_name");
    if (bankName && !BANK_NAME_REGEX.test(bankName)) {
      toast.error(payrollText("Bank name must only contain letters, spaces, and . , & -"));
      return;
    }

    // Name + phone validation — mirrors the server schemas so we fail fast (#11).
    const firstName = get("first_name");
    const lastName = get("last_name");
    if (firstName && !PERSON_NAME_REGEX.test(firstName)) {
      toast.error(payrollText("First name must not contain numbers or special characters"));
      return;
    }
    if (lastName && !PERSON_NAME_REGEX.test(lastName)) {
      toast.error(payrollText("Last name must not contain numbers or special characters"));
      return;
    }
    const phone = get("phone");
    if (phone && !PHONE_REGEX.test(phone)) {
      toast.error(payrollText("Phone must only contain digits, spaces, and + - ( )"));
      return;
    }

    // #1656 — Indian PAN format AAAAA9999A. Server re-validates; this
    // gives an immediate, in-form error instead of a 400 from the API.
    const panRaw = get("pan").trim().toUpperCase();
    if (panRaw && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(panRaw)) {
      toast.error(payrollText("PAN must match the format AAAAA9999A"));
      return;
    }

    // #1658 — emp_code permissive: letters, digits, dots, dashes,
    // underscores, and slashes (for path-style codes like
    // "GLB/BHI/2013/03/254"). Whitespace and other punctuation rejected.
    const empCode = get("employee_id").trim();
    if (empCode && !/^[A-Za-z0-9._\-/]+$/.test(empCode)) {
      toast.error(
        payrollText(
          "Employee code may only contain letters, digits, dots, dashes, slashes or underscores",
        ),
      );
      return;
    }

    // #354 — IFSC: 11 chars, uppercase, 5th char must be 0.
    // Optional on this form (employee may be created before bank details
    // are known) -- only validate when the user actually filled it in.
    const ifscRaw = get("ifsc").trim().toUpperCase();
    if (ifscRaw && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscRaw)) {
      toast.error(
        payrollText(
          "IFSC must be 11 characters: 4 letters + '0' + 6 letters/digits (e.g. HDFC0001234).",
        ),
      );
      return;
    }

    try {
      await mutation.mutateAsync({
        employeeCode: empCode,
        firstName: get("first_name"),
        lastName: get("last_name"),
        email: get("email"),
        phone: get("phone") || undefined,
        dateOfBirth: get("dob"),
        gender: get("gender"),
        dateOfJoining: get("date_of_joining"),
        employmentType: get("employment_type"),
        department: get("department"),
        designation: get("designation"),
        bankDetails: {
          accountNumber: get("account_number"),
          ifscCode: ifscRaw,
          bankName: get("bank_name"),
          branchName: "",
        },
        taxInfo: {
          pan: panRaw,
          regime: get("tax_regime") || "new",
          uan: get("uan") || undefined,
        },
        pfDetails: {
          pfNumber: get("uan") || undefined,
          isOptedOut: get("pfOptOut") === "true",
          contributionRate: 12,
          ...readPFMembershipFields(fd),
        },
      });
      toast.success(payrollText("Employee created successfully"));
      navigate("/employees");
    } catch (err: any) {
      toast.error(payrollError(err, payrollText("Failed to create employee")));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={payrollText("Add Employee")}
        actions={
          <Button variant="ghost" onClick={() => navigate("/employees")}>
            <ArrowLeft className="h-4 w-4" /> {payrollText("Back")}
          </Button>
        }
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Personal Info */}
        <Card>
          <CardHeader>
            <CardTitle>{payrollText("Personal Information")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
              <Input
                id="first_name"
                name="first_name"
                label={payrollText("First Name")}
                placeholder={payrollText("Arjun")}
                required
                // HTML5 pattern only supports ASCII ranges; the handleSubmit
                // guard uses \p{L} regex for full i18n coverage.
                pattern="[A-Za-z\u00C0-\u024F\s.'\-]+"
                title={payrollText("Letters, spaces, apostrophes, hyphens and periods only")}
              />
              <Input
                id="last_name"
                name="last_name"
                label={payrollText("Last Name")}
                placeholder={payrollText("Sharma")}
                required
                pattern="[A-Za-z\u00C0-\u024F\s.'\-]+"
                title={payrollText("Letters, spaces, apostrophes, hyphens and periods only")}
              />
              <Input
                id="email"
                name="email"
                label={payrollText("Email")}
                type="email"
                placeholder={payrollText("arjun@company.com")}
                required
              />
              <Input
                id="phone"
                name="phone"
                label={payrollText("Phone")}
                placeholder="+91 98765 43210"
                pattern="[+0-9][0-9\s()\-]{0,19}"
                title={payrollText("Digits, spaces, + - ( ) only")}
              />
              <Input
                id="dob"
                name="dob"
                label={payrollText("Date of Birth")}
                type="date"
                max={maxDob}
                required
              />
              <SelectField
                id="gender"
                name="gender"
                label={payrollText("Gender")}
                options={[
                  { value: "", label: payrollText("Select...") },
                  { value: "male", label: payrollText("Male") },
                  { value: "female", label: payrollText("Female") },
                  { value: "other", label: payrollText("Other") },
                ]}
              />
            </div>
          </CardContent>
        </Card>

        {/* Employment Details */}
        <Card>
          <CardHeader>
            <CardTitle>{payrollText("Employment Details")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
              <Input
                id="employee_id"
                name="employee_id"
                label={payrollText("Employee ID")}
                placeholder={payrollText("EMP009")}
                pattern="[A-Za-z0-9._\-]+"
                title={payrollText("Letters, digits, dots, dashes or underscores only")}
                maxLength={50}
                required
              />
              {/* #48 — Department dropdown populated from the org's
                  organization_departments API. When the org has no
                  departments configured yet we fall back to a free-text
                  input and guide the admin to the Departments page so the
                  form remains usable on a fresh tenant. */}
              {departments.length > 0 ? (
                <SelectField
                  id="department"
                  name="department"
                  label={payrollText("Department")}
                  required
                  options={[
                    { value: "", label: payrollText("Select department...") },
                    ...departments.map((d) => ({ value: d.name, label: d.name })),
                  ]}
                />
              ) : (
                <Input
                  id="department"
                  name="department"
                  label={payrollText("Department")}
                  placeholder={payrollText("Engineering")}
                  required
                  title={payrollText(
                    "No departments configured yet — add some from Settings > Departments",
                  )}
                />
              )}
              <Input
                id="designation"
                name="designation"
                label={payrollText("Designation")}
                placeholder={payrollText("Software Engineer")}
                required
              />
              <Input
                id="date_of_joining"
                name="date_of_joining"
                label={payrollText("Date of Joining")}
                type="date"
                required
              />
              <SelectField
                id="employment_type"
                name="employment_type"
                label={payrollText("Employment Type")}
                options={[
                  { value: "full_time", label: payrollText("Full Time") },
                  { value: "part_time", label: payrollText("Part Time") },
                  { value: "contract", label: payrollText("Contract") },
                  { value: "intern", label: payrollText("Intern") },
                ]}
              />
            </div>
          </CardContent>
        </Card>

        {/* Bank Details */}
        <Card>
          <CardHeader>
            <CardTitle>{payrollText("Bank Details")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
              <Input
                id="bank_name"
                name="bank_name"
                label={payrollText("Bank Name")}
                placeholder={payrollText("HDFC Bank")}
                pattern="^[A-Za-z\u00C0-\u024F\s.,&\-]+$"
                title={payrollText("Letters, spaces, and . , & - only (no numbers)")}
                required
              />
              <Input
                id="account_number"
                name="account_number"
                label={payrollText("Account Number")}
                placeholder="1234567890"
                required
              />
              <Input
                id="ifsc"
                name="ifsc"
                label={payrollText("IFSC Code")}
                placeholder={payrollText("HDFC0001234")}
                pattern="[A-Z]{4}0[A-Z0-9]{6}"
                title={payrollText(
                  "11 chars: 4 capital letters, then 0, then 6 alphanumerics (e.g. HDFC0001234)",
                )}
                style={{ textTransform: "uppercase" }}
                maxLength={11}
                minLength={11}
                onChange={(e) => {
                  // #354 — `style` only affects display; the underlying value
                  // is what's submitted, so coerce to uppercase here so the
                  // pattern validator and the server both see a canonical
                  // 11-char IFSC.
                  e.currentTarget.value = e.currentTarget.value.toUpperCase();
                }}
                required
              />
            </div>
          </CardContent>
        </Card>

        {/* Tax & Statutory */}
        <Card>
          <CardHeader>
            <CardTitle>{payrollText("Tax & Statutory")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
              <Input
                id="pan"
                name="pan"
                label={payrollText("PAN Number")}
                placeholder={payrollText("ABCPS1234F")}
                pattern="[A-Za-z]{5}[0-9]{4}[A-Za-z]"
                title={payrollText("PAN must match the format AAAAA9999A")}
                maxLength={10}
                style={{ textTransform: "uppercase" }}
                required
              />
              <Input
                id="uan"
                name="uan"
                label={payrollText("UAN / PF Number")}
                placeholder={payrollText("BGBNG/12345/009")}
              />
              <SelectField
                id="pfOptOut"
                name="pfOptOut"
                label={payrollText("Recorded PF exclusion?")}
                options={[
                  { value: "false", label: payrollText("No recorded exclusion") },
                  { value: "true", label: payrollText("Yes — specify recorded reason") },
                ]}
              />
              <SelectField
                id="tax_regime"
                name="tax_regime"
                label={payrollText("Tax Regime")}
                options={[
                  { value: "new", label: payrollText("New Regime (Default)") },
                  { value: "old", label: payrollText("Old Regime") },
                ]}
              />
              <PFMembershipFields />
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3">
          <Button variant="outline" type="button" onClick={() => navigate("/employees")}>
            {payrollText("Cancel")}
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            {payrollText("Save Employee")}
          </Button>
        </div>
      </form>
    </div>
  );
}

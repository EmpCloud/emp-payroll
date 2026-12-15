import { payrollText, usePayrollLanguage, payrollError } from "@/lib/payroll-copy";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SelectField } from "@/components/ui/SelectField";
import { apiPost } from "@/api/client";
import { getUser } from "@/api/auth";
import { Building2, Users, Wallet, CheckCircle2, ArrowRight, ArrowLeft } from "lucide-react";
import toast from "react-hot-toast";

const STEPS = [
  {
    icon: Building2,
    get label() {
      return payrollText("Organization");
    },
  },
  {
    icon: Wallet,
    get label() {
      return payrollText("Salary Structure");
    },
  },
  {
    icon: Users,
    get label() {
      return payrollText("First Employee");
    },
  },
  {
    icon: CheckCircle2,
    get label() {
      return payrollText("Done");
    },
  },
];

export function OnboardingPage() {
  usePayrollLanguage();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [orgId, setOrgId] = useState("");
  const [structureId, setStructureId] = useState("");

  async function createOrg(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    const fd = new FormData(e.currentTarget);
    try {
      const res = await apiPost<any>("/organizations", {
        name: fd.get("name"),
        legalName: fd.get("legalName"),
        pan: fd.get("pan"),
        tan: fd.get("tan"),
        gstin: fd.get("gstin") || undefined,
        registeredAddress: {
          line1: fd.get("address") as string,
          city: fd.get("city") as string,
          state: fd.get("state") as string,
          pincode: fd.get("pincode") as string,
        },
        state: fd.get("state"),
      });
      setOrgId(res.data.id);
      toast.success(payrollText("Organization created"));
      setStep(1);
    } catch (err: any) {
      toast.error(payrollError(err, payrollText("Failed")));
    } finally {
      setLoading(false);
    }
  }

  async function createStructure(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiPost<any>("/salary-structures", {
        name: "Standard CTC Structure",
        description: "Default salary structure",
        isDefault: true,
        components: [
          {
            name: "Basic Salary",
            code: "BASIC",
            type: "earning",
            calculationType: "percentage",
            value: 40,
            percentageOf: "CTC",
            isTaxable: true,
            sortOrder: 1,
          },
          {
            name: "HRA",
            code: "HRA",
            type: "earning",
            calculationType: "percentage",
            value: 50,
            percentageOf: "BASIC",
            isTaxable: true,
            sortOrder: 2,
          },
          {
            name: "Special Allowance",
            code: "SA",
            type: "earning",
            calculationType: "balance",
            value: 0,
            isTaxable: true,
            sortOrder: 3,
          },
        ],
      });
      setStructureId(res.data.id);
      toast.success(payrollText("Salary structure created"));
      setStep(2);
    } catch (err: any) {
      toast.error(payrollError(err, payrollText("Failed")));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-12 dark:bg-gray-950">
      <div className="mx-auto max-w-2xl">
        <PageHeader
          title={payrollText("Setup Your Payroll")}
          description={payrollText("Let's get your organization ready in 3 easy steps")}
        />

        {/* Stepper */}
        <div className="my-8 flex items-center justify-center gap-2">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            const active = i === step;
            const done = i < step;
            return (
              <div key={i} className="flex items-center gap-2">
                {i > 0 && <div className={`h-0.5 w-8 ${done ? "bg-brand-500" : "bg-gray-200"}`} />}
                <div
                  className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ${
                    active
                      ? "bg-brand-600 text-white"
                      : done
                        ? "bg-brand-100 text-brand-700"
                        : "bg-gray-100 text-gray-500"
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <Icon className="h-3.5 w-3.5" />
                  )}
                  {s.label}
                </div>
              </div>
            );
          })}
        </div>

        {/* Step 0: Organization */}
        {step === 0 && (
          <Card>
            <CardContent className="py-6">
              <h3 className="mb-4 text-lg font-semibold">{payrollText("Organization Details")}</h3>
              <form onSubmit={createOrg} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <Input
                    id="name"
                    name="name"
                    label={payrollText("Company Name")}
                    placeholder={payrollText("TechNova Solutions")}
                    required
                  />
                  <Input
                    id="legalName"
                    name="legalName"
                    label={payrollText("Legal Name")}
                    placeholder={payrollText("TechNova Solutions Pvt. Ltd.")}
                    required
                  />
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <Input
                    id="pan"
                    name="pan"
                    label="PAN"
                    placeholder={payrollText("AABCT1234F")}
                    required
                  />
                  <Input
                    id="tan"
                    name="tan"
                    label="TAN"
                    placeholder={payrollText("BLRT12345A")}
                    required
                  />
                  <Input
                    id="gstin"
                    name="gstin"
                    label={payrollText("GSTIN (optional)")}
                    placeholder={payrollText("29AABCT1234F1ZP")}
                  />
                </div>
                <Input
                  id="address"
                  name="address"
                  label={payrollText("Address")}
                  placeholder={payrollText("42, HSR Layout")}
                  required
                />
                <div className="grid grid-cols-3 gap-4">
                  <Input
                    id="city"
                    name="city"
                    label={payrollText("City")}
                    placeholder={payrollText("Bengaluru")}
                    required
                  />
                  <SelectField
                    id="state"
                    name="state"
                    label={payrollText("State")}
                    options={[
                      { value: "KA", label: payrollText("Karnataka") },
                      { value: "MH", label: payrollText("Maharashtra") },
                      { value: "TN", label: payrollText("Tamil Nadu") },
                      { value: "DL", label: payrollText("Delhi") },
                      { value: "TS", label: payrollText("Telangana") },
                      { value: "GJ", label: payrollText("Gujarat") },
                      { value: "WB", label: payrollText("West Bengal") },
                      { value: "UP", label: payrollText("Uttar Pradesh") },
                    ]}
                  />
                  <Input
                    id="pincode"
                    name="pincode"
                    label={payrollText("Pincode")}
                    placeholder="560102"
                    required
                  />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" loading={loading}>
                    {payrollText("Next")}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Step 1: Salary Structure */}
        {step === 1 && (
          <Card>
            <CardContent className="py-6">
              <h3 className="mb-4 text-lg font-semibold">
                {payrollText("Default Salary Structure")}
              </h3>
              <p className="mb-4 text-sm text-gray-500">
                {payrollText(
                  "We'll create a standard Indian CTC structure with Basic (40%), HRA (50% of Basic), and Special Allowance.",
                )}
              </p>
              <div className="mb-6 rounded-lg border border-gray-200 bg-gray-50 p-4">
                <table className="w-full text-sm">
                  <tbody>
                    <tr>
                      <td className="py-1 text-gray-500">{payrollText("Basic Salary")}</td>
                      <td className="py-1 text-right">{payrollText("40% of CTC")}</td>
                    </tr>
                    <tr>
                      <td className="py-1 text-gray-500">HRA</td>
                      <td className="py-1 text-right">{payrollText("50% of Basic")}</td>
                    </tr>
                    <tr>
                      <td className="py-1 text-gray-500">{payrollText("Special Allowance")}</td>
                      <td className="py-1 text-right">{payrollText("Balance")}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <form onSubmit={createStructure}>
                <div className="flex justify-between">
                  <Button variant="outline" type="button" onClick={() => setStep(0)}>
                    <ArrowLeft className="h-4 w-4" /> {payrollText("Back")}
                  </Button>
                  <Button type="submit" loading={loading}>
                    {payrollText("Create & Next")}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Step 2: Skip or add employee */}
        {step === 2 && (
          <Card>
            <CardContent className="py-6">
              <h3 className="mb-4 text-lg font-semibold">{payrollText("Add Employees")}</h3>
              <p className="mb-6 text-sm text-gray-500">
                {payrollText(
                  "You can add employees now or skip and do it later from the Employees page.",
                )}
              </p>
              <div className="flex justify-between">
                <Button variant="outline" onClick={() => setStep(1)}>
                  <ArrowLeft className="h-4 w-4" /> {payrollText("Back")}
                </Button>
                <div className="flex gap-3">
                  <Button variant="outline" onClick={() => setStep(3)}>
                    {payrollText("Skip for now")}
                  </Button>
                  <Button
                    onClick={() => {
                      navigate("/employees/new");
                    }}
                  >
                    <Users className="h-4 w-4" /> {payrollText("Add First Employee")}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step 3: Done */}
        {step === 3 && (
          <Card>
            <CardContent className="py-12 text-center">
              <CheckCircle2 className="mx-auto h-16 w-16 text-green-500" />
              <h3 className="mt-4 text-xl font-bold text-gray-900">
                {payrollText("You're all set!")}
              </h3>
              <p className="mt-2 text-gray-500">
                {payrollText(
                  "Your organization is ready. Start by adding employees and running your first payroll.",
                )}
              </p>
              <Button className="mt-6" onClick={() => navigate("/dashboard")}>
                {payrollText("Go to Dashboard")}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

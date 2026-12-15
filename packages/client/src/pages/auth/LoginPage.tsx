import { payrollText, usePayrollLanguage, payrollError } from "@/lib/payroll-copy";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { DollarSign, Eye, EyeOff, Loader2 } from "lucide-react";
import { useLogin } from "@/api/hooks";
import { apiPost } from "@/api/client";
import { saveAuth } from "@/api/auth";
import toast from "react-hot-toast";

export function LoginPage() {
  usePayrollLanguage();
  const navigate = useNavigate();
  const loginMutation = useLogin();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // Set by api/client.ts forceLogout() when the session is unrecoverable
  // (access token rejected). Surface a friendly notice instead of leaving
  // the user staring at a blank form wondering what just happened.
  const [searchParams] = useSearchParams();
  const sessionExpired = searchParams.get("session") === "expired";
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotStep, setForgotStep] = useState<"email" | "otp">("email");
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // QA #29 — first click on Sign in did nothing visible. Root cause:
    // when the browser autofills email + password, it does not always
    // dispatch React's `change` event, so the controlled `email` /
    // `password` state stay empty. With `required` on the inputs the
    // form submit is silently rejected by HTML5 validation, no spinner,
    // no error. Read values from FormData here as well — that gives us
    // the actual DOM values regardless of state timing — and surface a
    // toast if anything is empty so the user always gets feedback.
    const fd = new FormData(e.currentTarget);
    const fdEmail = String(fd.get("email") || "").trim();
    const fdPassword = String(fd.get("password") || "");
    const submitEmail = fdEmail || email;
    const submitPassword = fdPassword || password;

    if (!submitEmail || !submitPassword) {
      toast.error(payrollText("Please enter both your email and password"));
      return;
    }

    // Re-sync the controlled state from autofilled values so the next
    // render shows what the user actually submitted.
    if (fdEmail && fdEmail !== email) setEmail(fdEmail);
    if (fdPassword && fdPassword !== password) setPassword(fdPassword);

    try {
      const res = await loginMutation.mutateAsync({
        email: submitEmail,
        password: submitPassword,
      });
      if (res.success) {
        saveAuth(res.data);
        toast.success(
          payrollText("Welcome back, {{value0}}!", { value0: res.data.user.firstName }),
        );
        const role = res.data.user.role;
        navigate(role === "hr_admin" || role === "hr_manager" ? "/dashboard" : "/my");
      } else {
        toast.error(res.error?.message || payrollText("Login failed"));
      }
    } catch (err: any) {
      toast.error(payrollError(err, payrollText("Login failed. Check your credentials.")));
    }
  }

  async function handleForgotSubmitEmail(e: React.FormEvent) {
    e.preventDefault();
    setForgotLoading(true);
    try {
      await apiPost("/auth/forgot-password", { email: forgotEmail });
      toast.success(payrollText("OTP sent to your email (check console in dev mode)"));
      setForgotStep("otp");
    } catch (err: any) {
      toast.error(payrollError(err, payrollText("Failed")));
    } finally {
      setForgotLoading(false);
    }
  }

  async function handleForgotSubmitOTP(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setForgotLoading(true);
    try {
      await apiPost("/auth/reset-password", {
        email: forgotEmail,
        otp: fd.get("otp") as string,
        newPassword: fd.get("newPassword") as string,
      });
      toast.success(payrollText("Password reset! You can now log in."));
      setForgotOpen(false);
      setForgotStep("email");
    } catch (err: any) {
      toast.error(payrollError(err, payrollText("Invalid OTP")));
    } finally {
      setForgotLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen">
      {/* Left panel — brand */}
      <div className="from-brand-600 to-brand-800 hidden items-center justify-center bg-gradient-to-br p-12 lg:flex lg:w-1/2">
        <div className="max-w-md text-white">
          <div className="mb-8 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
              <DollarSign className="h-7 w-7 text-white" />
            </div>
            <span className="text-2xl font-bold">EMP Payroll</span>
          </div>
          <h2 className="mb-4 text-3xl font-bold leading-tight">
            {payrollText("Streamline payroll management")}
          </h2>
          <p className="text-brand-100 text-lg leading-relaxed">
            {payrollText(
              "Process salaries, manage tax compliance, generate payslips, handle reimbursements, and track loans -- all in one place.",
            )}
          </p>
          <div className="mt-10 grid grid-cols-2 gap-4">
            {[
              payrollText("Salary processing"),
              payrollText("Tax computation"),
              payrollText("Payslip generation"),
              payrollText("Compliance"),
              payrollText("Reimbursements"),
              payrollText("Loans & advances"),
              payrollText("Reports"),
              payrollText("Multi-currency"),
            ].map((feature) => (
              <div key={feature} className="text-brand-100 flex items-center gap-2 text-sm">
                <div className="bg-brand-300 h-1.5 w-1.5 rounded-full" />
                {feature}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right panel — form */}
      <div className="flex w-full items-center justify-center bg-gray-50 px-4 lg:w-1/2">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center justify-center gap-3 lg:hidden">
            <div className="bg-brand-600 flex h-10 w-10 items-center justify-center rounded-xl">
              <DollarSign className="h-6 w-6 text-white" />
            </div>
            <span className="text-xl font-bold text-gray-900">EMP Payroll</span>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="text-2xl font-bold text-gray-900">{payrollText("Welcome back")}</h2>
            <p className="mt-1 text-sm text-gray-500">
              {payrollText("Sign in to manage your payroll")}
            </p>

            {sessionExpired && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                {payrollText("Your session has expired. Please sign in again.")}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div className="space-y-1">
                <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                  {payrollText("Email address")}
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder={payrollText("you@company.com")}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="focus:border-brand-500 focus:ring-brand-500 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm shadow-sm placeholder:text-gray-400 focus:outline-none focus:ring-1"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                  {payrollText("Password")}
                </label>
                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder={payrollText("Enter your password")}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="focus:border-brand-500 focus:ring-brand-500 block w-full rounded-lg border border-gray-300 px-3 py-2 pr-10 text-sm shadow-sm placeholder:text-gray-400 focus:outline-none focus:ring-1"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    aria-label={
                      showPassword ? payrollText("Hide password") : payrollText("Show password")
                    }
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    defaultChecked
                    className="text-brand-600 focus:ring-brand-500 rounded border-gray-300"
                  />
                  <span className="text-gray-600">{payrollText("Remember me")}</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotOpen(true);
                    setForgotStep("email");
                  }}
                  className="text-brand-600 hover:text-brand-700 text-sm font-medium"
                >
                  {payrollText("Forgot password?")}
                </button>
              </div>

              <button
                type="submit"
                disabled={loginMutation.isPending}
                className="bg-brand-600 hover:bg-brand-700 focus-visible:ring-brand-500 inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
              >
                {loginMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {payrollText("Sign in")}
              </button>
            </form>
          </div>

          <p className="mt-6 text-center text-sm text-gray-500">
            {payrollText("Don't have an account?")}{" "}
            <button
              type="button"
              onClick={() => setContactOpen(true)}
              className="text-brand-600 hover:text-brand-700 font-medium"
            >
              {payrollText("Contact your HR admin")}
            </button>
          </p>

          <p className="mt-4 text-center text-xs text-gray-400">
            {payrollText("Part of the EMP HRMS ecosystem")}
          </p>
        </div>
      </div>

      {/* Contact HR Admin Modal */}
      <Modal
        open={contactOpen}
        onClose={() => setContactOpen(false)}
        title={payrollText("Contact HR Admin")}
        className="max-w-sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-500">
            {payrollText(
              "If you don't have an account, please reach out to your HR administrator to get access to the payroll system.",
            )}
          </p>
          <div className="flex justify-end">
            <Button variant="outline" onClick={() => setContactOpen(false)}>
              {payrollText("Close")}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Forgot Password Modal */}
      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title={payrollText("Reset Password")}
        className="max-w-sm"
      >
        {forgotStep === "email" ? (
          <form onSubmit={handleForgotSubmitEmail} className="space-y-4">
            <p className="text-sm text-gray-500">
              {payrollText("Enter your email address and we'll send you a 6-digit OTP.")}
            </p>
            <Input
              id="forgotEmail"
              label={payrollText("Email")}
              type="email"
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
              placeholder={payrollText("you@company.com")}
              required
            />
            <div className="flex justify-end gap-3">
              <Button variant="outline" type="button" onClick={() => setForgotOpen(false)}>
                {payrollText("Cancel")}
              </Button>
              <Button type="submit" loading={forgotLoading}>
                {payrollText("Send OTP")}
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleForgotSubmitOTP} className="space-y-4">
            <p className="text-sm text-gray-500">
              {payrollText("Enter the 6-digit OTP sent to")}
              <strong>{forgotEmail}</strong> {payrollText("and your new password.")}
            </p>
            <Input
              id="otp"
              name="otp"
              label={payrollText("OTP Code")}
              placeholder="123456"
              maxLength={6}
              required
            />
            <Input
              id="newPassword"
              name="newPassword"
              label={payrollText("New Password")}
              type="password"
              placeholder={payrollText("Min 8 characters")}
              required
            />
            <div className="flex justify-end gap-3">
              <Button variant="outline" type="button" onClick={() => setForgotStep("email")}>
                {payrollText("Back")}
              </Button>
              <Button type="submit" loading={forgotLoading}>
                {payrollText("Reset Password")}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

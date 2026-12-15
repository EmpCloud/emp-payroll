import { payrollText } from "@/lib/payroll-copy";
import { useRef, useState } from "react";
import { z } from "zod";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardHeader, CardContent, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SelectField } from "@/components/ui/SelectField";
import { Modal } from "@/components/ui/Modal";
import { formatCurrency } from "@/lib/utils";
import { api, apiGet, apiPost } from "@/api/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Upload, FileCheck, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";

const SECTIONS = ["80C", "80CCD_1B", "80D", "80E", "80G", "80TTA", "HRA"];

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED_FILE_TYPES = ["application/pdf", "image/jpeg", "image/jpg", "image/png"];

type FieldErrors = Partial<Record<"section" | "description" | "amount" | "proof", string>>;

export function MyDeclarationsPage() {
  const { t } = useTranslation();
  const [showAdd, setShowAdd] = useState(false);
  const [showWizard, setShowWizard] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploadingProofId, setUploadingProofId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const rowProofInputRef = useRef<HTMLInputElement>(null);
  const pendingProofDeclIdRef = useRef<string | null>(null);
  const qc = useQueryClient();
  const now = new Date();
  const financialYearStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const financialYear = `${financialYearStart}-${financialYearStart + 1}`;
  const financialYearLabel = `${financialYearStart}-${String(financialYearStart + 1).slice(-2)}`;

  // Per-item validation — non-negative amount per bug #31
  const declarationItemSchema = z.object({
    section: z.string().min(1, t("myDeclarationsPage.validation.sectionRequired")),
    description: z.string().trim().min(1, t("myDeclarationsPage.validation.fieldRequired")),
    declaredAmount: z
      .number({ invalid_type_error: t("myDeclarationsPage.validation.validAmount") })
      .nonnegative(t("myDeclarationsPage.validation.nonnegativeAmount")),
  });

  // Wizard validation — non-negative amounts per bug #34
  const wizardAmountSchema = z
    .number({ invalid_type_error: t("myDeclarationsPage.validation.validAmount") })
    .nonnegative(t("myDeclarationsPage.validation.nonnegativeAmount"));

  const { data: res, isLoading } = useQuery({
    queryKey: ["my-declarations"],
    queryFn: () => apiGet<any>("/self-service/tax/declarations"),
  });

  const declarations = res?.data?.data || [];
  const totalDeclared = declarations.reduce(
    (s: number, d: any) => s + Number(d.declared_amount || 0),
    0,
  );
  const totalApproved = declarations.reduce(
    (s: number, d: any) => s + Number(d.approved_amount || 0),
    0,
  );

  function resetAddForm() {
    setFieldErrors({});
    setProofFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function closeAdd() {
    resetAddForm();
    setShowAdd(false);
  }

  function closeWizard() {
    setFieldErrors({});
    setShowWizard(false);
  }

  function validateFile(file: File): string | null {
    if (file.size > MAX_FILE_BYTES) return t("myDeclarationsPage.validation.fileTooLarge");
    if (!ALLOWED_FILE_TYPES.includes(file.type)) return t("myDeclarationsPage.validation.fileType");
    return null;
  }

  function triggerRowProofUpload(declarationId: string) {
    pendingProofDeclIdRef.current = declarationId;
    if (rowProofInputRef.current) {
      rowProofInputRef.current.value = "";
      rowProofInputRef.current.click();
    }
  }

  async function onRowProofSelected(file: File | null) {
    const declarationId = pendingProofDeclIdRef.current;
    pendingProofDeclIdRef.current = null;
    if (!file || !declarationId) return;

    const validationError = validateFile(file);
    if (validationError) {
      toast.error(validationError);
      return;
    }

    setUploadingProofId(declarationId);
    try {
      const formData = new FormData();
      formData.append("file", file);
      await api.post(`/uploads/declarations/${declarationId}/proof`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success(t("myDeclarationsPage.messages.proofUploaded"));
      await qc.invalidateQueries({ queryKey: ["my-declarations"] });
    } catch (err: any) {
      const resp = err?.response?.data?.error;
      const msg =
        resp?.message || err?.message || t("myDeclarationsPage.messages.proofUploadFailed");
      toast.error(msg);
    } finally {
      setUploadingProofId(null);
    }
  }

  function handleFileSelected(file: File | null) {
    if (!file) {
      setProofFile(null);
      return;
    }
    const err = validateFile(file);
    if (err) {
      toast.error(err);
      setFieldErrors((prev) => ({ ...prev, proof: err }));
      setProofFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setProofFile(file);
    setFieldErrors((prev) => ({ ...prev, proof: undefined }));
  }

  function onDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelected(file);
  }

  function onDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setDragging(true);
  }

  function onDragLeave(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
  }

  function openFilePicker() {
    fileInputRef.current?.click();
  }

  function onDropzoneKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openFilePicker();
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);

    // Coerce amount — empty string → NaN so zod catches it
    const amountRaw = fd.get("amount");
    const amountNum = amountRaw === null || amountRaw === "" ? NaN : Number(amountRaw);

    const payload = {
      section: (fd.get("section") as string) || "",
      description: ((fd.get("description") as string) || "").trim(),
      declaredAmount: amountNum,
    };

    // Client-side validation (#33 — clear per-field errors instead of throw)
    const parsed = declarationItemSchema.safeParse(payload);
    const errors: FieldErrors = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "section") errors.section = issue.message;
        else if (field === "description") errors.description = issue.message;
        else if (field === "declaredAmount") errors.amount = issue.message;
      }
    }
    // Proof upload is not yet wired up server-side (the route just returns
    // a placeholder), so don't block submission on missing proof — that
    // was preventing employees from submitting declarations at all (#201).
    // We still validate the file's type/size at selection time.

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const firstMsg = errors.section || errors.description || errors.amount || errors.proof;
      if (firstMsg) toast.error(firstMsg);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      await apiPost("/self-service/tax/declarations", {
        financialYear,
        declarations: [payload],
      });
      toast.success(t("myDeclarationsPage.messages.submitted"));
      resetAddForm();
      setShowAdd(false);
      qc.invalidateQueries({ queryKey: ["my-declarations"] });
    } catch (err: any) {
      // #137 — surface server validation detail messages (e.g. per-field zod
      // errors from the submitDeclarationSchema middleware) instead of just
      // the generic top-level message, so the user can actually fix their input.
      const resp = err?.response?.data?.error;
      const detailMsgs = resp?.details
        ? Object.values(resp.details as Record<string, string[]>)
            .flat()
            .join(", ")
        : "";
      const msg =
        detailMsgs ||
        resp?.message ||
        err?.message ||
        t("myDeclarationsPage.messages.submitFailed");
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleWizardSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);

    const decs: { section: string; description: string; declaredAmount: number }[] = [];
    const wizardErrors: Record<string, string> = {};

    for (const section of SECTIONS) {
      const raw = fd.get(`wizard_${section}`);
      if (raw === null || raw === "") continue; // blank is allowed — skip
      const amt = Number(raw);
      const parsed = wizardAmountSchema.safeParse(amt);
      if (!parsed.success) {
        wizardErrors[section] =
          parsed.error.issues[0]?.message || t("myDeclarationsPage.validation.validAmount");
        continue;
      }
      if (amt > 0) {
        decs.push({
          section,
          description: t("myDeclarationsPage.quick.defaultDescription", { section }),
          declaredAmount: amt,
        });
      }
    }

    if (Object.keys(wizardErrors).length > 0) {
      const firstKey = Object.keys(wizardErrors)[0];
      toast.error(
        payrollText("{{value0}}: {{value1}}", { value0: firstKey, value1: wizardErrors[firstKey] }),
      );
      return;
    }
    if (decs.length === 0) {
      toast.error(t("myDeclarationsPage.validation.oneAmount"));
      return;
    }

    setSubmitting(true);
    try {
      await apiPost("/self-service/tax/declarations", {
        financialYear,
        declarations: decs,
      });
      toast.success(t("myDeclarationsPage.messages.submittedCount", { count: decs.length }));
      setShowWizard(false);
      qc.invalidateQueries({ queryKey: ["my-declarations"] });
    } catch (err: any) {
      // #35 — surface the real server error instead of swallowing it
      const resp = err?.response?.data?.error;
      const detailMsgs = resp?.details
        ? Object.values(resp.details as Record<string, string[]>)
            .flat()
            .join(", ")
        : "";
      const msg =
        detailMsgs ||
        resp?.message ||
        err?.message ||
        t("myDeclarationsPage.messages.submitAllFailed");
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <input
        ref={rowProofInputRef}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        className="hidden"
        onChange={(e) => onRowProofSelected(e.target.files?.[0] || null)}
      />
      <PageHeader
        title={t("adminDeclarations.title")}
        description={t("myDeclarationsPage.description", { financialYear: financialYearLabel })}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowWizard(true)}>
              {t("myDeclarationsPage.actions.quickDeclare")}
            </Button>
            <Button size="sm" onClick={() => setShowAdd(true)}>
              <Plus className="h-4 w-4" /> {t("myDeclarationsPage.actions.newDeclaration")}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="py-4">
            <p className="text-sm text-gray-500">{t("myDeclarationsPage.stats.totalDeclared")}</p>
            <p className="text-xl font-bold text-gray-900">{formatCurrency(totalDeclared)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <p className="text-sm text-gray-500">{t("myDeclarationsPage.stats.totalApproved")}</p>
            <p className="text-xl font-bold text-green-600">{formatCurrency(totalApproved)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <p className="text-sm text-gray-500">{t("myDeclarationsPage.stats.pendingApproval")}</p>
            <p className="text-xl font-bold text-orange-600">
              {formatCurrency(totalDeclared - totalApproved)}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("myDeclarationsPage.declarations")}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex h-32 items-center justify-center">
              <Loader2 className="text-brand-600 h-6 w-6 animate-spin" />
            </div>
          ) : declarations.length === 0 ? (
            <div className="py-12 text-center text-gray-400">{t("myDeclarationsPage.empty")}</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-gray-50 text-left">
                  <th className="px-6 py-3 font-medium text-gray-500">
                    {t("adminDeclarations.columns.section")}
                  </th>
                  <th className="px-6 py-3 font-medium text-gray-500">
                    {t("adminDeclarations.columns.description")}
                  </th>
                  <th className="px-6 py-3 font-medium text-gray-500">
                    {t("adminDeclarations.columns.declared")}
                  </th>
                  <th className="px-6 py-3 font-medium text-gray-500">
                    {t("adminDeclarations.columns.approved")}
                  </th>
                  <th className="px-6 py-3 font-medium text-gray-500">
                    {t("adminDeclarations.columns.proof")}
                  </th>
                  <th className="px-6 py-3 font-medium text-gray-500">
                    {t("adminDeclarations.columns.status")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {declarations.map((d: any) => (
                  <tr key={d.id} className="hover:bg-gray-50">
                    <td className="px-6 py-3 font-mono text-xs text-gray-500">{d.section}</td>
                    <td className="px-6 py-3 text-gray-900">{d.description}</td>
                    <td className="px-6 py-3">{formatCurrency(d.declared_amount)}</td>
                    <td className="px-6 py-3">
                      {Number(d.approved_amount) > 0 ? formatCurrency(d.approved_amount) : "—"}
                    </td>
                    <td className="px-6 py-3">
                      {d.proof_submitted ? (
                        <FileCheck
                          className="h-4 w-4 text-green-500"
                          aria-label={t("myDeclarationsPage.proof.submitted")}
                        />
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          loading={uploadingProofId === d.id}
                          onClick={() => triggerRowProofUpload(d.id)}
                        >
                          <Upload className="h-3 w-3" /> {t("myDeclarationsPage.proof.upload")}
                        </Button>
                      )}
                    </td>
                    <td className="px-6 py-3">
                      <Badge variant={d.approval_status}>
                        {t(`adminDeclarations.statuses.${d.approval_status}`, {
                          defaultValue: d.approval_status,
                        })}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Quick Declare Wizard */}
      <Modal
        open={showWizard}
        onClose={closeWizard}
        title={t("myDeclarationsPage.quick.title")}
        description={t("myDeclarationsPage.quick.description")}
        className="max-w-2xl"
      >
        <form className="space-y-4" onSubmit={handleWizardSubmit}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {SECTIONS.map((section) => (
              <div key={section} className="rounded-lg border border-gray-200 p-3">
                <label
                  className="mb-1 block text-xs font-medium text-gray-500"
                  htmlFor={`wizard_${section}`}
                >
                  {t(`myDeclarationsPage.sections.${section}`)}
                </label>
                <input
                  id={`wizard_${section}`}
                  type="number"
                  name={`wizard_${section}`}
                  placeholder="0"
                  min="0"
                  step="1"
                  className="focus:border-brand-500 focus:ring-brand-500 w-full rounded border border-gray-200 px-3 py-1.5 text-sm focus:outline-none focus:ring-1"
                />
              </div>
            ))}
          </div>
          <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-700 dark:bg-blue-950 dark:text-blue-300">
            {t("myDeclarationsPage.quick.tip")}
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="outline" type="button" onClick={closeWizard}>
              {t("myDeclarationsPage.actions.cancel")}
            </Button>
            <Button type="submit" loading={submitting}>
              {t("myDeclarationsPage.actions.submitAll")}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={showAdd}
        onClose={closeAdd}
        title={t("myDeclarationsPage.actions.newDeclaration")}
      >
        <form className="space-y-4" onSubmit={handleSubmit} noValidate>
          <SelectField
            id="section"
            name="section"
            label={t("adminDeclarations.columns.section")}
            options={SECTIONS.map((section) => ({
              value: section,
              label: t(`myDeclarationsPage.sections.${section}`),
            }))}
            error={fieldErrors.section}
          />
          <Input
            id="description"
            name="description"
            label={t("adminDeclarations.columns.description")}
            placeholder={t("myDeclarationsPage.form.descriptionPlaceholder")}
            error={fieldErrors.description}
          />
          <Input
            id="amount"
            name="amount"
            label={t("myDeclarationsPage.form.amount")}
            type="number"
            min="0"
            step="1"
            placeholder="150000"
            error={fieldErrors.amount}
          />
          <div>
            <label className="block text-sm font-medium text-gray-700">
              {t("myDeclarationsPage.form.proofDocument")}{" "}
              <span className="text-xs font-normal text-gray-400">
                ({t("myDeclarationsPage.form.optional")})
              </span>
            </label>
            <div
              role="button"
              tabIndex={0}
              aria-label={t("myDeclarationsPage.form.uploadProof")}
              onClick={openFilePicker}
              onKeyDown={onDropzoneKeyDown}
              onDrop={onDrop}
              onDragOver={onDragOver}
              onDragEnter={onDragOver}
              onDragLeave={onDragLeave}
              className={`mt-1 flex cursor-pointer items-center justify-center rounded-lg border-2 border-dashed p-6 transition-colors ${
                dragging
                  ? "border-brand-500 bg-brand-50"
                  : fieldErrors.proof
                    ? "border-red-500 bg-red-50"
                    : "hover:border-brand-400 border-gray-300 hover:bg-gray-50"
              }`}
            >
              <div className="text-center">
                <Upload className="mx-auto h-8 w-8 text-gray-400" />
                {proofFile ? (
                  <>
                    <p className="mt-1 text-sm font-medium text-gray-700">{proofFile.name}</p>
                    <p className="text-xs text-gray-400">
                      {t("myDeclarationsPage.form.fileSelected", {
                        size: (proofFile.size / 1024).toFixed(1),
                      })}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="mt-1 text-sm text-gray-500">
                      {t("myDeclarationsPage.form.dropzone")}
                    </p>
                    <p className="text-xs text-gray-400">{t("myDeclarationsPage.form.fileHelp")}</p>
                  </>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                name="proof"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                className="hidden"
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => handleFileSelected(e.target.files?.[0] || null)}
              />
            </div>
            {fieldErrors.proof && <p className="mt-1 text-sm text-red-600">{fieldErrors.proof}</p>}
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="outline" type="button" onClick={closeAdd}>
              {t("myDeclarationsPage.actions.cancel")}
            </Button>
            <Button type="submit" loading={submitting}>
              {t("myDeclarationsPage.actions.submit")}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

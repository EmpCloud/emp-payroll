import { payrollText, usePayrollLanguage, payrollError } from "@/lib/payroll-copy";
import { useState, useRef } from "react";
import { Modal } from "./Modal";
import { Button } from "./Button";
import { Upload, Download, FileText, CheckCircle2, AlertCircle } from "lucide-react";
import { Input } from "./Input";
import { apiGet, apiPost } from "@/api/client";
import { useSalaryStructures } from "@/api/hooks";
import toast from "react-hot-toast";
import { parseSalaryCSV, salaryTemplateCSV } from "./salary-csv";

interface BulkSalaryCSVModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function BulkSalaryCSVModal({ open, onClose, onSuccess }: BulkSalaryCSVModalProps) {
  usePayrollLanguage();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<any[]>([]);
  const [structureId, setStructureId] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10));
  const [importing, setImporting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [result, setResult] = useState<{
    success: number;
    failed: number;
    errors: string[];
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Use the shared `useSalaryStructures` hook so we share react-query's
  // cache with every other consumer (#259's per-component queryFn caused
  // a cache-collision: whichever component mounted first wrote its
  // queryFn's return shape into the `["salary-structures"]` cache; later
  // mounts read whatever was already there, regardless of their own
  // queryFn). Apply the same defensive Array.isArray helper used by the
  // other consumers since the endpoint returns a paginated envelope:
  //   { success, data: { data: [...], total, page, limit, totalPages } }
  const { data: structRes } = useSalaryStructures();
  const structuresPayload: any = structRes?.data;
  const structures: any[] = Array.isArray(structuresPayload)
    ? structuresPayload
    : Array.isArray(structuresPayload?.data)
      ? structuresPayload.data
      : [];

  async function downloadTemplate() {
    setDownloading(true);
    try {
      const employees: any[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const response = await apiGet<any>("/employees/salary-template", { page });
        const result = response.data;
        employees.push(...result.data);
        totalPages = result.totalPages;
        page++;
      } while (page <= totalPages);
      const url = URL.createObjectURL(
        new Blob([salaryTemplateCSV(employees)], { type: "text/csv;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "salary-update-template.csv";
      link.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      toast.error(payrollError(err, payrollText("Unable to download salary template")));
    } finally {
      setDownloading(false);
    }
  }

  // Case- and separator-insensitive lookup. Tries each candidate against
  // the row's keys ignoring case + spaces + underscores so headers like
  // "CTC", "Annual CTC", "annual_ctc", "annualCTC" all match the same
  // logical field. Necessary because users export CSVs from many tools
  // (Excel, Google Sheets, our own export) and the casing varies.
  function pick(row: Record<string, string>, candidates: string[]): string {
    const norm = (s: string) => s.toLowerCase().replace(/[\s_-]+/g, "");
    const wanted = candidates.map(norm);
    for (const key of Object.keys(row)) {
      if (wanted.includes(norm(key))) {
        const v = row[key];
        if (v) return v;
      }
    }
    return "";
  }

  function handleFile(f: File) {
    setFile(f);
    setResult(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      const rows = parseSalaryCSV(e.target?.result as string);
      setPreview(rows.slice(0, 5));
    };
    reader.readAsText(f);
  }

  async function handleImport() {
    if (!file || !structureId) {
      toast.error(payrollText("Please select salary structure"));
      return;
    }
    // #360 — Effective From cannot be a past date.
    const todayStr = new Date().toISOString().slice(0, 10);
    if (effectiveFrom < todayStr) {
      toast.error(payrollText("Effective From date cannot be in the past."));
      return;
    }
    setImporting(true);
    const reader = new FileReader();
    reader.onload = async (e) => {
      const rows = parseSalaryCSV(e.target?.result as string);
      let success = 0;
      let failed = 0;
      const errors: string[] = [];

      const assignments: {
        employeeId: string;
        ctc: number;
        bankDetails?: { accountNumber: string; ifscCode: string; bankName: string };
        pan?: string;
        pfDetails?: { pfNumber?: string; uan?: string };
      }[] = [];

      for (const row of rows) {
        try {
          const employeeId = pick(row, [
            "Employee ID",
            "EmployeeId",
            "Emp Code",
            "EmpCode",
            "Employee Code",
          ]);
          // CTC: accept the bare "CTC" header too. Case + space + underscore
          // insensitive via `pick`, so "CTC", "ctc", "Annual CTC", "annual_ctc"
          // all resolve to the same logical field.
          const ctcStr = pick(row, ["Annual CTC", "CTC"]);
          if (!ctcStr) continue;
          const ctc = Number(ctcStr);

          if (!employeeId) {
            errors.push(`Row: Missing Employee ID`);
            failed++;
            continue;
          }
          if (!Number.isFinite(ctc) || ctc <= 0) {
            errors.push(payrollText("{{value0}}: Invalid or missing CTC", { value0: employeeId }));
            failed++;
            continue;
          }

          const assignment: any = { employeeId, ctc };

          // Bank details (optional). Same case-insensitive lookup.
          const accountNumber = pick(row, ["Account Number"]);
          const ifscCode = pick(row, ["IFSC", "IFSC Code"]);
          const bankName = pick(row, ["Bank Name"]);

          if (accountNumber || ifscCode || bankName) {
            assignment.bankDetails = { accountNumber, ifscCode, bankName };
          }

          // PAN (optional). Server merges into existing tax_info.
          const pan = pick(row, ["PAN", "PAN Number"]);
          if (pan) assignment.pan = pan;

          // PF Number / UAN (optional). Server merges into existing pf_details.
          const pfNumber = pick(row, ["PF Number", "PF No", "PFNumber"]);
          const uan = pick(row, ["UAN", "UAN Number"]);
          if (pfNumber || uan) {
            assignment.pfDetails = {
              ...(pfNumber ? { pfNumber } : {}),
              ...(uan ? { uan } : {}),
            };
          }

          assignments.push(assignment);
          success++;
        } catch (err: any) {
          failed++;
          errors.push(payrollText("Row: {{value0}}", { value0: err.message }));
        }
      }

      if (assignments.length === 0) {
        setResult({ success: 0, failed, errors });
        setImporting(false);
        return;
      }

      try {
        const response = await apiPost<any>("/salary-structures/bulk-assign", {
          structureId,
          effectiveFrom,
          assignments,
        });

        // apiPost returns the unwrapped axios body, i.e. the API envelope
        // { success, data: {...} }. The bulk-assign payload is at
        // `response.data` directly — the previous `response.data.data` was
        // always undefined, so `updated` rendered as 0 even when the
        // server reported a successful row.
        const payload: any = response?.data ?? {};
        const updated = Number(payload.updated ?? 0);
        const apiFailures = Number(payload.failed ?? 0);
        setResult({
          success: updated,
          failed: failed + apiFailures,
          errors: [
            ...errors,
            ...(payload.results || [])
              .filter((r: any) => !r.success)
              .map((r: any) => `${r.employeeId}: ${r.error}`),
          ],
        });
        if (updated > 0) {
          toast.success(
            payrollText("Updated salary for {{value0}} employee(s)", { value0: updated }),
          );
          onSuccess?.();
        }
      } catch (err: any) {
        setResult({
          success: 0,
          failed: assignments.length,
          errors: [err.response?.data?.error?.message || "Failed"],
        });
        toast.error(payrollText("Failed to update salaries"));
      }

      setImporting(false);
    };
    reader.readAsText(file);
  }

  function handleClose() {
    setFile(null);
    setPreview([]);
    setResult(null);
    setStructureId("");
    setEffectiveFrom(new Date().toISOString().slice(0, 10));
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={payrollText("Bulk Update Salary from CSV")}
      className="max-w-2xl"
    >
      <div className="space-y-4">
        {!file ? (
          <>
            <Button variant="outline" onClick={downloadTemplate} disabled={downloading}>
              <Download className="mr-2 h-4 w-4" />
              {downloading
                ? payrollText("Preparing template...")
                : payrollText("Download employee salary template")}
            </Button>
            <p className="text-xs text-gray-500">
              {payrollText(
                "Includes all payroll employees and their current annual CTC. Enter a salary for employees with a blank CTC; blank rows are skipped on import. All rows with a CTC will be updated using the selected salary structure.",
              )}
            </p>
            <div
              onClick={() => inputRef.current?.click()}
              className="hover:border-brand-400 hover:bg-brand-50 flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-300 p-8 transition-colors"
            >
              <Upload className="h-10 w-10 text-gray-400" />
              <p className="mt-2 text-sm font-medium text-gray-700">
                {payrollText("Click to upload CSV file")}
              </p>
              <p className="mt-1 text-xs text-gray-400">
                {payrollText("Required columns: Employee ID, Annual CTC")}
              </p>
            </div>
            <input
              ref={inputRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
            />

            <div className="rounded-lg bg-gray-50 p-3">
              <p className="text-xs font-medium text-gray-600">
                {payrollText("Expected CSV format:")}
              </p>
              <code className="mt-1 block text-xs text-gray-500">
                {payrollText("Employee ID,Annual CTC,[Bank Name],[Account Number],[IFSC]")}
              </code>
              <p className="mt-2 text-xs text-gray-600">
                {payrollText("Example:")}
                <br />
                {payrollText("EMP001,1200000,HDFC Bank,1234567890,HDFC0001234")}
                <br />
                {payrollText("EMP002,1500000,ICICI Bank,0987654321,ICIC0005678")}
                <br />
                <span className="text-gray-500">{payrollText("(Bank details are optional)")}</span>
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
              <FileText className="text-brand-600 h-5 w-5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-900">{file.name}</p>
                <p className="text-xs text-gray-500">
                  {preview.length > 0
                    ? payrollText("{{value0}}+ rows detected", { value0: preview.length })
                    : payrollText("Parsing...")}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFile(null);
                  setPreview([]);
                  setResult(null);
                }}
              >
                {payrollText("Change")}
              </Button>
            </div>

            {!result && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-700">
                    {payrollText("Salary Structure *")}
                  </label>
                  <select
                    value={structureId}
                    onChange={(e) => setStructureId(e.target.value)}
                    className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">{payrollText("Select Structure")}</option>
                    {Array.isArray(structures) &&
                      structures.map((s: any) => (
                        <option key={s.id} value={String(s.id)}>
                          {s.name || s.id}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-700">
                    {payrollText("Effective From *")}
                  </label>
                  <input
                    type="date"
                    value={effectiveFrom}
                    min={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setEffectiveFrom(e.target.value)}
                    className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>
            )}

            {preview.length > 0 && !result && (
              <div className="max-h-48 overflow-auto rounded-lg border border-gray-200">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-gray-50">
                      {Object.keys(preview[0])
                        .slice(0, 4)
                        .map((h) => (
                          <th key={h} className="px-3 py-2 text-left font-medium text-gray-500">
                            {h}
                          </th>
                        ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {preview.map((row, i) => (
                      <tr key={i}>
                        {Object.values(row)
                          .slice(0, 4)
                          .map((v, j) => (
                            <td key={j} className="px-3 py-1.5 text-gray-700">
                              {v as string}
                            </td>
                          ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {result && (
              <div className="space-y-2">
                <div className="flex gap-4">
                  <div className="flex items-center gap-2 rounded-lg bg-green-50 px-3 py-2">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <span className="text-sm font-medium text-green-700">
                      {payrollText("{{value0}} updated", { value0: result.success })}
                    </span>
                  </div>
                  {result.failed > 0 && (
                    <div className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2">
                      <AlertCircle className="h-4 w-4 text-red-600" />
                      <span className="text-sm font-medium text-red-700">
                        {payrollText("{{value0}} failed", { value0: result.failed })}
                      </span>
                    </div>
                  )}
                </div>
                {result.errors.length > 0 && (
                  <div className="max-h-32 overflow-auto rounded-lg bg-red-50 p-3 text-xs text-red-600">
                    {result.errors.map((e, i) => (
                      <p key={i}>{e}</p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={handleClose}>
            {result ? payrollText("Done") : payrollText("Cancel")}
          </Button>
          {file && !result && (
            <Button onClick={handleImport} disabled={!structureId || importing}>
              {importing
                ? payrollText("Updating...")
                : payrollText("Update {{value0}}", {
                    value0:
                      preview.length > 0
                        ? payrollText("({{count}}+ rows)", { count: preview.length })
                        : "",
                  })}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

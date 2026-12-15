import { payrollText, usePayrollLanguage } from "@/lib/payroll-copy";
import { useState, useRef } from "react";
import { parseSalaryCSV as parseCSV } from "./salary-csv";
import { Modal } from "./Modal";
import { Button } from "./Button";
import { Upload, FileText, CheckCircle2, AlertCircle, Download } from "lucide-react";
import { apiGet, apiPost } from "@/api/client";
import toast from "react-hot-toast";

interface BulkUpdateModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

// Full column set the importer understands. The first column (Employee Code)
// is the preferred match key; Email is the fallback key when no code is given.
// Everything else is an editable field — blank cells are left untouched.
const TEMPLATE_HEADERS = [
  "Employee Code",
  "First Name",
  "Last Name",
  "Email",
  "Phone",
  "Department",
  "Location",
  "Designation",
  "Date of Joining",
  "Date of Birth",
  "Gender",
  "PAN",
  "Bank Name",
  "Account Number",
  "IFSC",
  "Tax Regime",
  "Deduct TDS",
  "Deduct Professional Tax",
  "Provident Fund",
  "UAN",
  "PF Number",
  "PF Rate",
  "Recorded PF Exclusion",
  "PF Exclusion Reason",
  "Recorded EPS Member",
  "EPS Exclusion Reason",
  "PF Membership Date",
  "EPS Membership Date",
  "PF Eligibility Review Wages",
  "ESI Eligible",
  "ESI Number",
  "Dispensary",
];

const normalizeHeader = (header: string) => header.toLowerCase().replace(/[\s_-]+/g, "");
const codeHeaders = ["Employee Code", "Emp Code", "Employee ID"];

export function BulkUpdateModal({ open, onClose, onSuccess }: BulkUpdateModalProps) {
  usePayrollLanguage();
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const preview = rows.slice(0, 5);
  const [reading, setReading] = useState(false);
  const [fileError, setFileError] = useState("");
  const readVersion = useRef(0);
  const [importing, setImporting] = useState(false);
  const [downloading, setDownloading] = useState<"csv" | "xlsx" | null>(null);
  const [result, setResult] = useState<{
    updated: number;
    failed: number;
    errors: string[];
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Quote a cell for CSV output when it contains a comma, quote, or newline.
  function csvCell(v: unknown): string {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  // Case- / separator-insensitive header lookup (matches the Bulk Salary CSV
  // importer) so "Date of Joining", "date_of_joining", "DateOfJoining" all hit.
  function pick(row: Record<string, string>, ...candidates: string[]): string {
    const wanted = candidates.map(normalizeHeader);
    for (const key of Object.keys(row)) {
      if (wanted.includes(normalizeHeader(key)) && row[key]) return row[key];
    }
    return "";
  }

  const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
  const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function isValidDate(s: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(s);
    return !Number.isNaN(d.getTime()) && s === d.toISOString().slice(0, 10);
  }

  async function handleFile(selected: File) {
    const version = ++readVersion.current;
    setFile(selected);
    setRows([]);
    setResult(null);
    setFileError("");
    setReading(true);
    try {
      let parsed: Record<string, string>[];
      if (/\.xlsx$/i.test(selected.name)) {
        const { parseEmployeeBulkWorkbook } = await import("./employee-bulk-workbook");
        parsed = await parseEmployeeBulkWorkbook(await selected.arrayBuffer());
      } else if (/\.csv$/i.test(selected.name)) {
        parsed = parseCSV(await selected.text());
      } else {
        throw new Error(payrollText("Choose an Excel workbook (.xlsx) or CSV file (.csv)."));
      }
      if (!parsed.length) throw new Error(payrollText("The file needs at least one employee row."));
      const headers = Object.keys(parsed[0]).map(normalizeHeader);
      if (![...codeHeaders, "Email"].some((key) => headers.includes(normalizeHeader(key)))) {
        throw new Error(
          payrollText("Include an Employee Code or Email column to match employees."),
        );
      }
      if (version === readVersion.current) setRows(parsed);
    } catch (err) {
      if (version === readVersion.current) {
        setFileError(
          err instanceof Error ? err.message : payrollText("Could not read the employee file."),
        );
      }
    } finally {
      if (version === readVersion.current) setReading(false);
    }
  }

  // Render a stored boolean as a Yes/No cell; blank when the value was never
  // set, so a round-trip re-upload leaves it untouched.
  function boolCell(v: unknown): string {
    return v === true ? "Yes" : v === false ? "No" : "";
  }
  function dateCell(v: unknown): string {
    if (!v) return "";
    const s = String(v);
    return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : s;
  }

  // Map one merged employee record to a template row (same column order as
  // TEMPLATE_HEADERS). Tolerates both camelCase and snake_case shapes.
  function employeeToRow(e: any): (string | number)[] {
    const tax = e.taxInfo || e.tax_info || {};
    const bank = e.bankDetails || e.bank_details || {};
    const pf = e.pfDetails || e.pf_details || {};
    const esi = e.esiDetails || e.esi_details || {};
    return [
      e.emp_code || e.empCode || e.employee_code || "",
      e.first_name || e.firstName || "",
      e.last_name || e.lastName || "",
      e.email || "",
      e.phone || e.contact_number || e.contactNumber || "",
      e.department || "",
      // Location is exported by name (matches Department behavior) so the
      // CSV is human-editable; backend resolves NAME → location_id on
      // update.
      e.location || e.location_name || "",
      e.designation || "",
      dateCell(e.date_of_joining || e.dateOfJoining),
      dateCell(e.date_of_birth || e.dateOfBirth),
      e.gender || "",
      tax.pan || "",
      bank.bankName || "",
      bank.accountNumber || "",
      bank.ifscCode || "",
      tax.regime || "",
      boolCell(tax.deductTDS),
      boolCell(tax.deductPT),
      boolCell(pf.providentFund),
      pf.uan || tax.uan || "",
      pf.pfNumber || "",
      pf.contributionRate ?? "",
      boolCell(pf.exclusionReason ? true : pf.isOptedOut),
      pf.exclusionReason || "",
      boolCell(pf.isEpsMember),
      pf.epsExclusionReason || "",
      dateCell(pf.pfMembershipDate),
      dateCell(pf.epsMembershipDate),
      pf.membershipWages ?? "",
      boolCell(esi.isEligible),
      esi.esiNumber || "",
      esi.dispensary || "",
    ];
  }

  async function downloadTemplate(format: "xlsx" | "csv") {
    setDownloading(format);
    try {
      const employees: any[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const res = await apiGet<any>("/employees", { limit: 1000, page });
        const data = res.data;
        employees.push(...(Array.isArray(data) ? data : data.data));
        totalPages = Number(data.totalPages) || 1;
        page++;
      } while (page <= totalPages);
      const dataRows = employees.map(employeeToRow);
      let blob: Blob;
      if (format === "xlsx") {
        const { createEmployeeBulkWorkbook } = await import("./employee-bulk-workbook");
        const buffer = await createEmployeeBulkWorkbook(TEMPLATE_HEADERS, dataRows);
        blob = new Blob([buffer], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        });
      } else {
        const csv = [TEMPLATE_HEADERS, ...dataRows]
          .map((row) => row.map(csvCell).join(","))
          .join("\r\n");
        blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `employee_bulk_update.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(
        employees.length
          ? payrollText("Downloaded {{value0}} employee{{value1}}", {
              value0: employees.length,
              value1: employees.length === 1 ? "" : "s",
            })
          : payrollText("No employees yet — downloaded an empty template"),
      );
    } catch {
      toast.error(payrollText("Could not load employees for the template"));
    } finally {
      setDownloading(null);
    }
  }

  // Turn one CSV row into the structured payload the server merges. Only
  // non-empty cells are included so blanks never clobber existing data. Every
  // malformed cell is reported with the field name, the offending value, and
  // the expected format — collected in `errors` so the user can fix the CSV in
  // one pass instead of one row at a time.
  function rowToUpdate(row: Record<string, string>): {
    key: { empCode: string } | { email: string } | null;
    label: string;
    payload: Record<string, any> | null;
    errors: string[];
  } {
    const errors: string[] = [];

    // Yes/No cell → boolean. Blank leaves the field untouched; an
    // unrecognised value is a hard error (field name supplied by the caller).
    const parseBool = (field: string, raw: string): boolean | undefined => {
      if (!raw) return undefined;
      const s = raw.trim().toLowerCase();
      if (["yes", "y", "true", "1"].includes(s)) return true;
      if (["no", "n", "false", "0"].includes(s)) return false;
      errors.push(
        payrollText('{{value0}}: "{{value1}}" is not valid — use Yes or No', {
          value0: field,
          value1: raw,
        }),
      );
      return undefined;
    };

    const empCode = pick(row, ...codeHeaders);
    const emailCell = pick(row, "Email");
    // Code is the preferred key; email is the fallback. When matched by code,
    // the Email cell is treated as an editable value; when it IS the key, it
    // stays put.
    const label = empCode || emailCell || "(no key)";
    const key = empCode ? { empCode } : emailCell ? { email: emailCell } : null;
    if (!key) {
      errors.push(
        payrollText("Missing Employee Code and Email — provide at least one to match an employee"),
      );
      return { key: null, label, payload: null, errors };
    }
    if (emailCell && !EMAIL_RE.test(emailCell)) {
      errors.push(
        payrollText('Email: "{{value0}}" is not a valid email address', { value0: emailCell }),
      );
    }

    const user: Record<string, any> = {};
    if (empCode && emailCell) user.email = emailCell;
    const firstName = pick(row, "First Name");
    const lastName = pick(row, "Last Name");
    const phone = pick(row, "Phone", "Contact Number", "Mobile");
    const department = pick(row, "Department");
    const location = pick(row, "Location");
    const designation = pick(row, "Designation");
    const doj = pick(row, "Date of Joining", "Joining Date", "DOJ");
    const dob = pick(row, "Date of Birth", "DOB");
    const gender = pick(row, "Gender").toLowerCase();
    if (firstName) user.firstName = firstName;
    if (lastName) user.lastName = lastName;
    if (phone) user.phone = phone;
    if (department) user.department = department;
    // Location is sent by NAME; server resolves it to organization_locations.id
    // (same pattern as Department). Unknown names are silently dropped server-
    // side rather than failing the row.
    if (location) user.location = location;
    if (designation) user.designation = designation;
    if (doj) {
      if (isValidDate(doj)) user.dateOfJoining = doj;
      else
        errors.push(
          payrollText(
            'Date of Joining: "{{value0}}" is not valid — use YYYY-MM-DD (e.g. 2026-04-01)',
            { value0: doj },
          ),
        );
    }
    if (dob) {
      if (isValidDate(dob)) user.dateOfBirth = dob;
      else
        errors.push(
          payrollText(
            'Date of Birth: "{{value0}}" is not valid — use YYYY-MM-DD (e.g. 1990-01-15)',
            { value0: dob },
          ),
        );
    }
    if (gender) {
      if (["male", "female", "other"].includes(gender)) user.gender = gender;
      else
        errors.push(
          payrollText('Gender: "{{value0}}" is not valid — use male, female, or other', {
            value0: gender,
          }),
        );
    }

    const taxInfo: Record<string, any> = {};
    const pan = pick(row, "PAN", "PAN Number").toUpperCase();
    const regime = pick(row, "Tax Regime", "Regime").toLowerCase();
    const deductTDS = parseBool("Deduct TDS", pick(row, "Deduct TDS", "TDS"));
    const deductPT = parseBool(
      "Deduct Professional Tax",
      pick(row, "Deduct Professional Tax", "Deduct PT", "PT"),
    );
    if (pan) {
      if (PAN_RE.test(pan)) taxInfo.pan = pan;
      else
        errors.push(
          payrollText('PAN: "{{value0}}" is not valid — expected format ABCDE1234F', {
            value0: pan,
          }),
        );
    }
    if (regime) {
      if (regime === "old" || regime === "new") taxInfo.regime = regime;
      else
        errors.push(
          payrollText('Tax Regime: "{{value0}}" is not valid — use old or new', { value0: regime }),
        );
    }
    if (deductTDS !== undefined) taxInfo.deductTDS = deductTDS;
    if (deductPT !== undefined) taxInfo.deductPT = deductPT;

    const bankDetails: Record<string, any> = {};
    const bankName = pick(row, "Bank Name");
    const accountNumber = pick(row, "Account Number", "Account No", "A/C");
    const ifscCode = pick(row, "IFSC", "IFSC Code").toUpperCase();
    if (bankName) bankDetails.bankName = bankName;
    if (accountNumber) bankDetails.accountNumber = accountNumber;
    if (ifscCode) {
      if (IFSC_RE.test(ifscCode)) bankDetails.ifscCode = ifscCode;
      else
        errors.push(
          payrollText(
            'IFSC: "{{value0}}" is not valid — expected 11 characters like HDFC0001234 (4 letters + 0 + 6 letters/digits)',
            { value0: ifscCode },
          ),
        );
    }

    const pfDetails: Record<string, any> = {};
    const providentFund = parseBool("Provident Fund", pick(row, "Provident Fund", "PF Applicable"));
    const uan = pick(row, "UAN", "UAN Number");
    const pfNumber = pick(row, "PF Number", "PF No");
    const pfRate = pick(row, "PF Rate", "Contribution Rate");
    const pfOptedOut = parseBool(
      "Recorded PF Exclusion",
      pick(row, "Recorded PF Exclusion", "PF Opted Out", "Opted Out"),
    );
    if (providentFund !== undefined) pfDetails.providentFund = providentFund;
    if (uan) pfDetails.uan = uan;
    if (pfNumber) pfDetails.pfNumber = pfNumber;
    if (pfRate) {
      const n = Number(pfRate);
      if (!Number.isNaN(n) && n >= 0 && n <= 100) pfDetails.contributionRate = n;
      else
        errors.push(
          payrollText('PF Rate: "{{value0}}" is not valid — enter a number between 0 and 100', {
            value0: pfRate,
          }),
        );
    }
    if (pfOptedOut !== undefined) pfDetails.isOptedOut = pfOptedOut;
    const epsMember = parseBool(
      "Recorded EPS Member",
      pick(row, "Recorded EPS Member", "EPS Member", "isEpsMember"),
    );
    if (epsMember !== undefined) pfDetails.isEpsMember = epsMember;
    for (const [header, field, allowed] of [
      ["PF Exclusion Reason", "exclusionReason", ["wage_ceiling", "exempt"]],
      ["EPS Exclusion Reason", "epsExclusionReason", ["wage_ceiling", "ineligible"]],
    ] as const) {
      const value = pick(row, header, field).toLowerCase();
      if (value && (allowed as readonly string[]).includes(value)) pfDetails[field] = value;
      else if (value)
        errors.push(
          payrollText("{{value0}}: use {{value1}}", {
            value0: header,
            value1: allowed.join(" / "),
          }),
        );
    }
    for (const [header, field] of [
      ["PF Membership Date", "pfMembershipDate"],
      ["EPS Membership Date", "epsMembershipDate"],
    ]) {
      const value = pick(row, header, field);
      if (value && isValidDate(value)) pfDetails[field] = value;
      else if (value)
        errors.push(payrollText("{{value0}}: use a valid YYYY-MM-DD date", { value0: header }));
    }
    const membershipWages = pick(
      row,
      "PF Eligibility Review Wages",
      "Membership Wages",
      "membershipWages",
    );
    if (membershipWages) {
      const wages = Number(membershipWages);
      if (Number.isFinite(wages) && wages >= 0) pfDetails.membershipWages = wages;
      else errors.push(payrollText("PF Eligibility Review Wages: enter a non-negative amount"));
    }

    const esiDetails: Record<string, any> = {};
    const esiEligible = parseBool("ESI Eligible", pick(row, "ESI Eligible", "ESI"));
    const esiNumber = pick(row, "ESI Number", "ESI No");
    const dispensary = pick(row, "Dispensary");
    if (esiEligible !== undefined) esiDetails.isEligible = esiEligible;
    if (esiNumber) esiDetails.esiNumber = esiNumber;
    if (dispensary) esiDetails.dispensary = dispensary;

    const payload = {
      key,
      ...(Object.keys(user).length ? { user } : {}),
      ...(Object.keys(taxInfo).length ? { taxInfo } : {}),
      ...(Object.keys(bankDetails).length ? { bankDetails } : {}),
      ...(Object.keys(pfDetails).length ? { pfDetails } : {}),
      ...(Object.keys(esiDetails).length ? { esiDetails } : {}),
    };
    return { key, label, payload, errors };
  }

  async function handleImport() {
    if (importing || !rows.length) return;
    setImporting(true);
    const updates: any[] = [];
    const localErrors: string[] = [];
    let localFailedRows = 0;
    let skippedNoChange = 0;
    rows.forEach((row, i) => {
      // Row number as the user sees it in a spreadsheet: header is line 1,
      // so the first data row is line 2.
      const lineNo = i + 2;
      const { payload, label, errors } = rowToUpdate(row);
      if (errors.length > 0) {
        localFailedRows++;
        errors.forEach((msg) =>
          localErrors.push(
            payrollText("Row {{row}} [{{key}}]: {{message}}", {
              row: lineNo,
              key: label,
              message: msg,
            }),
          ),
        );
        return;
      }
      // A row with only the key and no editable fields is a no-op — skip it
      // silently rather than counting it as an error.
      if (!payload || Object.keys(payload).length <= 1) {
        skippedNoChange++;
        return;
      }
      updates.push(payload);
    });

    if (updates.length === 0) {
      const errs =
        localErrors.length > 0
          ? localErrors
          : [
              skippedNoChange > 0
                ? payrollText(
                    "No changes found. Rows with only an Employee Code/Email: {{count}}.",
                    { count: skippedNoChange },
                  )
                : payrollText("No data rows found in the file."),
            ];
      setResult({ updated: 0, failed: localFailedRows, errors: errs });
      setImporting(false);
      return;
    }

    const batchLimit = 1000;
    let updated = 0;
    let failed = localFailedRows;
    for (let offset = 0; offset < updates.length; offset += batchLimit) {
      const batch = updates.slice(offset, offset + batchLimit);
      try {
        const res = await apiPost<any>("/employees/bulk-update", { updates: batch });
        const payload = res.data;
        updated += Number(payload.updated);
        failed += Number(payload.failed);
        for (const row of payload.results || []) {
          if (row.status === "error") localErrors.push(`${row.key}: ${row.error}`);
        }
      } catch (err: any) {
        const pending = updates.length - offset - batch.length;
        localErrors.push(
          payrollText(
            "Check the {{count}} rows in this batch before retrying. {{pending}} subsequent rows were not submitted.",
            { count: batch.length, pending },
          ),
        );
        toast.error(payrollText("Bulk update interrupted"));
        break;
      }
    }
    setResult({ updated, failed, errors: localErrors });
    if (updated > 0) {
      toast.success(payrollText("Updated {{value0}} employee(s)", { value0: updated }));
      onSuccess?.();
    }
    setImporting(false);
  }

  function clearFile() {
    readVersion.current++;
    setFile(null);
    setRows([]);
    setReading(false);
    setFileError("");
    setResult(null);
  }

  function handleClose() {
    if (importing) return;
    clearFile();
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={payrollText("Bulk Update Employees")}
      className="max-w-2xl"
    >
      <div className="space-y-4">
        {!file ? (
          <>
            <div
              onClick={() => inputRef.current?.click()}
              className="hover:border-brand-400 hover:bg-brand-50 flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-300 p-8 transition-colors"
            >
              <Upload className="h-10 w-10 text-gray-400" />
              <p className="mt-2 text-sm font-medium text-gray-700">
                {payrollText("Choose an Excel or CSV file")}
              </p>
              <p className="mt-1 text-xs text-gray-400">
                {payrollText(
                  "Match key: Employee Code (or Email). Blank cells are left unchanged.",
                )}
              </p>
            </div>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.csv"
              aria-label={payrollText("Employee update file")}
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
            />

            <div className="flex items-center justify-between rounded-lg bg-gray-50 p-3">
              <div className="pr-3">
                <p className="text-xs font-medium text-gray-600">
                  {payrollText("Start from your current data")}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  {payrollText(
                    "Download every existing employee pre-filled into the supported columns, edit the rows you need, and upload it back.",
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(["xlsx", "csv"] as const).map((format) => (
                  <Button
                    key={format}
                    variant="outline"
                    size="sm"
                    onClick={() => downloadTemplate(format)}
                    disabled={!!downloading}
                    loading={downloading === format}
                  >
                    <Download className="h-4 w-4" /> {payrollText("Download")}
                    {format === "xlsx" ? payrollText("Excel") : "CSV"}
                  </Button>
                ))}
              </div>
            </div>

            <div className="rounded-lg bg-gray-50 p-3 text-xs text-gray-600">
              <p className="mb-1 font-semibold">{payrollText("Notes:")}</p>
              <ul className="list-inside list-disc space-y-1">
                <li>{payrollText("Rows are matched by Employee Code first, then Email.")}</li>
                <li>
                  {payrollText(
                    "Yes/No columns: TDS, Professional Tax, Provident Fund, Recorded PF Exclusion, Recorded EPS Member, ESI.",
                  )}
                </li>
                <li>
                  {payrollText(
                    "PF review wages are the fixed monthly statutory wages at the 17 September 2026 review or later entry. Eligible wage-ceiling exclusions gain coverage from that date.",
                  )}
                </li>
                <li>
                  {payrollText(
                    "Dates: YYYY-MM-DD. Gender: male / female / other. Regime: old / new.",
                  )}
                </li>
                <li>
                  {payrollText("PAN (AAAAA9999A) and IFSC are validated; bad rows are skipped.")}
                </li>
              </ul>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
              <FileText className="text-brand-600 h-5 w-5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-900">{file.name}</p>
                <p className="text-xs text-gray-500">
                  {reading
                    ? payrollText("Reading file?")
                    : payrollText("{{value0}} employee rows", { value0: rows.length })}
                </p>
              </div>
              <Button variant="ghost" size="sm" disabled={importing} onClick={clearFile}>
                {payrollText("Change")}
              </Button>
            </div>

            {fileError && (
              <p role="alert" className="text-sm text-red-600">
                {fileError}
              </p>
            )}
            {preview.length > 0 && !result && (
              <div className="max-h-48 overflow-auto rounded-lg border border-gray-200">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-gray-50">
                      {Object.keys(preview[0])
                        .slice(0, 5)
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
                          .slice(0, 5)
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
                      {payrollText("{{value0}} updated", { value0: result.updated })}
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
          <Button variant="outline" disabled={importing} onClick={handleClose}>
            {result ? payrollText("Done") : payrollText("Cancel")}
          </Button>
          {file && !result && (
            <Button onClick={handleImport} disabled={importing || reading || !rows.length}>
              {importing
                ? payrollText("Updating...")
                : payrollText("Update ({{value0}} rows)", { value0: rows.length })}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

import { payrollText } from "@/lib/payroll-copy";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { Download } from "lucide-react";
import toast from "react-hot-toast";
import { apiGet, apiPost } from "@/api/client";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import type { AttendanceOverrideRecord, MonthlyAttendance } from "./attendance-override-workbook";

const workbookMime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export async function loadMonthlyAttendance(month: number, year: number) {
  const result = await apiGet<{ data: MonthlyAttendance[]; canUploadOverrides: boolean }>(
    "/attendance/summary/bulk",
    { month, year },
  );
  if (!result.data)
    throw new Error(payrollText("Could not load the monthly payroll attendance summary."));
  return result.data;
}

function uploadError(err: unknown, fallback: string) {
  if (isAxiosError(err)) return err.response?.data?.error?.message || fallback;
  return err instanceof Error ? err.message : fallback;
}

export function AttendanceOverrideModal({
  month,
  year,
  period,
  onClose,
}: {
  month: number;
  year: number;
  period: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [records, setRecords] = useState<AttendanceOverrideRecord[]>([]);
  const [reading, setReading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setError("");
    setDownloading(true);
    try {
      const summary = await loadMonthlyAttendance(month, year);
      if (!summary?.data.length) throw new Error(t("attendancePage.override.empty"));
      const { createAttendanceWorkbook } = await import("./attendance-override-workbook");
      const buffer = await createAttendanceWorkbook(summary.data, month, year);
      const blob = new Blob([buffer], { type: workbookMime });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `payroll-attendance-${year}-${String(month).padStart(2, "0")}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(uploadError(err, t("attendancePage.override.downloadError")));
    } finally {
      setDownloading(false);
    }
  }

  async function readFile(file?: File) {
    setError("");
    setRecords([]);
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) {
      setError(t("attendancePage.override.fileType"));
      return;
    }
    setReading(true);
    try {
      const { parseAttendanceWorkbook } = await import("./attendance-override-workbook");
      setRecords(await parseAttendanceWorkbook(await file.arrayBuffer(), month, year));
    } catch (err) {
      setError(uploadError(err, t("attendancePage.override.fileError")));
    } finally {
      setReading(false);
    }
  }

  async function save() {
    if (!records.length) return;
    setSaving(true);
    setError("");
    try {
      const res = await apiPost<{ imported: number }>("/attendance/overrides", {
        month,
        year,
        records,
      });
      await qc.invalidateQueries({ queryKey: ["attendance-all", month, year] });
      toast.success(t("attendancePage.override.saved", { count: res.data?.imported, period }));
      onClose();
    } catch (err) {
      setError(uploadError(err, t("attendancePage.override.saveError")));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      title={t("attendancePage.override.title", { period })}
      description={t("attendancePage.override.description")}
    >
      <div className="space-y-4">
        <Button
          variant="outline"
          size="sm"
          loading={downloading}
          disabled={saving}
          onClick={download}
        >
          <Download className="h-4 w-4" /> {t("attendancePage.override.download")}
        </Button>
        <div>
          <label htmlFor="override-workbook" className="mb-1 block text-sm font-medium">
            {t("attendancePage.override.file")}
          </label>
          <input
            id="override-workbook"
            type="file"
            accept={`.xlsx,${workbookMime}`}
            disabled={saving || reading}
            className="block w-full rounded-lg border border-gray-300 p-2 text-sm"
            onChange={(e) => readFile(e.target.files?.[0])}
          />
        </div>
        {records.length > 0 && (
          <p role="status" className="text-sm">
            {t("attendancePage.override.preview", { count: records.length, period })}
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="max-h-48 overflow-auto whitespace-pre-line text-sm text-red-600"
          >
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" disabled={saving} onClick={onClose}>
            {t("attendancePage.cancel")}
          </Button>
          <Button disabled={!records.length} loading={saving} onClick={save}>
            {t("attendancePage.override.apply")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

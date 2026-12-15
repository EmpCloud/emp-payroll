import type { TFunction } from "i18next";

export function exitStatusLabel(value: string, t: TFunction): string {
  return t(`exitManagement.status.${value}`, { defaultValue: t("exitManagement.unknownStatus") });
}

export function exitTypeLabel(value: string, t: TFunction): string {
  return t(`exitManagement.types.${value}`, { defaultValue: t("exitManagement.unknownType") });
}

export function exitRequestError(error: unknown, fallback: string, locale: string): string {
  const response = (error as { response?: { data?: { error?: { message?: unknown } } } })?.response;
  const message = response?.data?.error?.message;
  return locale.startsWith("en") && typeof message === "string" ? message : fallback;
}

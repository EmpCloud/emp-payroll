import { afterEach, describe, expect, it } from "vitest";
import {
  formatCurrency,
  formatDate,
  formatMonth,
  formatAedAmount,
  formatAxisAmount,
} from "./utils";
import { setPayrollLanguage } from "./payroll-locale";

describe("explicit locale formatting", () => {
  const previous = process.env.TZ;
  afterEach(() => {
    setPayrollLanguage("en");
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  });
  it("formats INR using the selected locale without changing its currency", () => {
    for (const locale of ["es", "de", "fr", "pt", "hi", "ja", "zh", "ar"])
      expect(formatCurrency(50000, locale)).toBe(
        new Intl.NumberFormat(locale, {
          style: "currency",
          currency: "INR",
          maximumFractionDigits: 0,
        }).format(50000),
      );
  });
  it("keeps the existing English-India default", () => {
    expect(formatCurrency(50000)).toBe(
      new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
      }).format(50000),
    );
  });
  it("keeps calendar dates on the recorded day in timezones behind UTC", () => {
    process.env.TZ = "America/Los_Angeles";
    expect(formatDate("2026-05-28", "es")).toBe(
      new Intl.DateTimeFormat("es", { day: "2-digit", month: "short", year: "numeric" }).format(
        new Date(2026, 4, 28),
      ),
    );
  });
  it("updates shared display formatters when the selected language changes", () => {
    for (const language of ["es", "de", "fr", "pt", "hi", "ja", "zh", "ar"]) {
      setPayrollLanguage(language);
      expect(formatCurrency(123456)).toBe(
        new Intl.NumberFormat(language, {
          style: "currency",
          currency: "INR",
          maximumFractionDigits: 0,
        }).format(123456),
      );
      expect(formatMonth(5, 2026)).toBe(
        new Intl.DateTimeFormat(language, { month: "long", year: "numeric" }).format(
          new Date(2026, 4, 1),
        ),
      );
      expect(formatAedAmount(123456)).toBe(
        new Intl.NumberFormat(language, {
          style: "currency",
          currency: "AED",
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(1234.56),
      );
      expect(formatAxisAmount(123456)).toBe(
        new Intl.NumberFormat(language, { notation: "compact", maximumFractionDigits: 1 }).format(
          123456,
        ),
      );
    }
  });
});

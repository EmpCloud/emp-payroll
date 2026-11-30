import { describe, expect, it } from "vitest";
import { professionalTaxAmount } from "@emp-payroll/shared";

describe("verified professional tax schedules", () => {
  it.each([
    ["GJ", 12000, 3, 2022, 200],
    ["GJ", 12000, 4, 2022, 0],
    ["GJ", 12000.01, 11, 2026, 200],
    ["Gujarat", 18000, 11, 2026, 200],
    ["OD", 50000, 4, 2026, 0],
    ["Odisha", 50000, 11, 2026, 0],
    ["WB", 18000, 9, 2026, 130],
    ["WB", 18000, 10, 2026, 0],
    ["WB", 20000, 11, 2026, 0],
    ["WB", 20000.01, 11, 2026, 100],
    ["WB", 30000, 11, 2026, 100],
    ["WB", 30000.01, 11, 2026, 140],
    ["WB", 50000, 11, 2026, 140],
    ["WB", 50000.01, 11, 2026, 170],
    ["WB", 100000, 11, 2026, 170],
    ["West Bengal", 100000.01, 11, 2026, 208],
    ["AS", 12000, 3, 2025, 150],
    ["AS", 12000, 4, 2025, 0],
    ["AS", 15000, 11, 2026, 0],
    ["AS", 15000.01, 11, 2026, 180],
    ["AS", 24999.99, 11, 2026, 180],
    ["Assam", 25000, 11, 2026, 208],
    ["SK", 20000, 11, 2026, 0],
    ["SK", 20000.01, 11, 2026, 125],
    ["SK", 30000, 11, 2026, 125],
    ["SK", 30000.01, 11, 2026, 150],
    ["SK", 40000, 11, 2026, 150],
    ["Sikkim", 40000.01, 11, 2026, 200],
    ["MZ", 5000, 11, 2026, 0],
    ["MZ", 5000.01, 11, 2026, 75],
    ["MZ", 8000.01, 11, 2026, 120],
    ["MZ", 10000.01, 11, 2026, 150],
    ["MZ", 12000.01, 11, 2026, 180],
    ["MZ", 15000.01, 11, 2026, 195],
    ["Mizoram", 20000.01, 11, 2026, 208],
    ["NL", 3999.99, 11, 2026, 0],
    ["NL", 4000, 11, 2026, 35],
    ["NL", 5000, 11, 2026, 75],
    ["NL", 7000, 11, 2026, 110],
    ["NL", 9000, 11, 2026, 180],
    ["Nagaland", 12000, 11, 2026, 208],
    ["Andhra Pradesh", 18000, 11, 2026, 150],
    ["TG", 18000, 11, 2026, 150],
    ["AP", 20000.01, 11, 2026, 200],
    ["TR", 7500, 11, 2026, 0],
    ["TR", 7500.01, 11, 2026, 150],
    ["TR", 15000, 11, 2026, 150],
    ["Tripura", 15000.01, 11, 2026, 208],
    ["Rajasthan", 50000, 11, 2026, 0],
  ] as const)("%s on salary %s in %s/%s returns %s", (state, gross, month, year, tax) => {
    expect(professionalTaxAmount(state, gross, month, year)).toBe(tax);
  });

  it.each([
    ["female", 25000, 2, 2026, 0],
    ["female", 25001, 2, 2026, 300],
    ["female", 25001, 11, 2026, 200],
    ["male", 25000, 2, 2026, 300],
    ["female", 10000, 3, 2023, 0],
    ["female", 10001, 3, 2023, 200],
    ["female", 25000, 4, 2023, 0],
  ] as const)("Maharashtra %s salary %s in %s/%s returns %s", (gender, gross, month, year, tax) => {
    expect(professionalTaxAmount("MH", gross, month, year, gender)).toBe(tax);
  });

  it.each(["DL", "HR", "HP", "JK", "UP", "UK", "AR", "AN", "CH", "DN", "LA", "LD", "RJ"])(
    "keeps the existing no-deduction result for %s",
    (state) => {
      expect(professionalTaxAmount(state, 100000, 11, 2026)).toBe(0);
    },
  );

  it.each(["AP", "TS", "GJ", "AS", "WB", "SK", "NL", "MZ", "TR", "KA", "MH"])(
    "%s stays within the annual cap at a constant high salary",
    (state) => {
      const total = Array.from({ length: 12 }, (_, index) => {
        const month = ((index + 3) % 12) + 1;
        return professionalTaxAmount(state, 1000000, month, month >= 4 ? 2026 : 2027, "male");
      }).reduce((sum, amount) => sum + amount, 0);
      expect(total).toBeLessThanOrEqual(2500);
    },
  );
});

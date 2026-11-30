import { PT_SLABS } from "../constants/india";

// Salary PT sources and outstanding jurisdiction-specific gaps: docs/PROFESSIONAL_TAX_AUDIT.md.
export const INDIA_PT_STATES = [
  { value: "AN", label: "Andaman and Nicobar Islands" },
  { value: "AP", label: "Andhra Pradesh" },
  { value: "AR", label: "Arunachal Pradesh" },
  { value: "AS", label: "Assam" },
  { value: "BR", label: "Bihar" },
  { value: "CH", label: "Chandigarh" },
  { value: "CG", label: "Chhattisgarh" },
  { value: "DN", label: "Dadra and Nagar Haveli and Daman and Diu" },
  { value: "DL", label: "Delhi" },
  { value: "GA", label: "Goa" },
  { value: "GJ", label: "Gujarat" },
  { value: "HR", label: "Haryana" },
  { value: "HP", label: "Himachal Pradesh" },
  { value: "JK", label: "Jammu and Kashmir" },
  { value: "JH", label: "Jharkhand" },
  { value: "KA", label: "Karnataka" },
  { value: "KL", label: "Kerala" },
  { value: "LA", label: "Ladakh" },
  { value: "LD", label: "Lakshadweep" },
  { value: "MP", label: "Madhya Pradesh" },
  { value: "MH", label: "Maharashtra" },
  { value: "MN", label: "Manipur" },
  { value: "ML", label: "Meghalaya" },
  { value: "MZ", label: "Mizoram" },
  { value: "NL", label: "Nagaland" },
  { value: "OD", label: "Odisha" },
  { value: "PY", label: "Puducherry (local-body calculation not supported)", disabled: true },
  { value: "PB", label: "Punjab" },
  { value: "RJ", label: "Rajasthan" },
  { value: "SK", label: "Sikkim" },
  { value: "TN", label: "Tamil Nadu" },
  { value: "TS", label: "Telangana" },
  { value: "TR", label: "Tripura" },
  { value: "UP", label: "Uttar Pradesh" },
  { value: "UK", label: "Uttarakhand" },
  { value: "WB", label: "West Bengal" },
];

const stateAliases: Record<string, string> = {
  BANGALORE: "KA",
  BENGALURU: "KA",
  TG: "TS",
  OR: "OD",
  ORISSA: "OD",
  UT: "UK",
  UTTARANCHAL: "UK",
  PONDICHERRY: "PY",
  PUDUCHERRY: "PY",
  CT: "CG",
  "JAMMU & KASHMIR": "JK",
  "ANDAMAN & NICOBAR ISLANDS": "AN",
  "DADRA & NAGAR HAVELI AND DAMAN & DIU": "DN",
  DD: "DN",
  "DAMAN AND DIU": "DN",
  "DADRA AND NAGAR HAVELI": "DN",
};
for (const state of INDIA_PT_STATES) stateAliases[state.label.toUpperCase()] = state.value;

export function professionalTaxAmount(
  state: string,
  gross: number,
  month: number,
  year: number,
  gender?: string | null,
): number {
  const value = state.trim().toUpperCase();
  const code = stateAliases[value] || value;
  const period = year * 100 + month;
  // Notification F-10/22/2011/CT/V(22) exempts Chhattisgarh from 1 April 2011.
  if (code === "CG" && (year > 2011 || (year === 2011 && month >= 4))) return 0;
  // Odisha Repeal Ordinance 02/2026 preserves earlier liabilities.
  if (code === "OD" && period >= 202604) return 0;
  if (code === "GJ" && period >= 202204) return gross <= 12000 ? 0 : 200;
  if (code === "AS" && period >= 202504) return gross <= 15000 ? 0 : gross < 25000 ? 180 : 208;
  // Current Nagaland notice uses inclusive lower bounds (e.g. exactly 4,000 is taxable).
  if (code === "NL") {
    if (gross < 4000) return 0;
    if (gross < 5000) return 35;
    if (gross < 7000) return 75;
    if (gross < 9000) return 110;
    return gross < 12000 ? 180 : 208;
  }
  // January 2021 amended Form VII confirms the monthly employee schedule.
  if (code === "TR" && period >= 202102) return gross <= 7500 ? 0 : gross <= 15000 ? 150 : 208;
  // WB 1607-F.T.: employee rates start October 2026; business rates start April 2027.
  if (code === "WB" && period >= 202610) {
    if (gross <= 20000) return 0;
    if (gross <= 30000) return 100;
    if (gross <= 50000) return 140;
    return gross <= 100000 ? 170 : 208;
  }
  if (code === "MH" && gender?.trim().toLowerCase() === "female" && period >= 201504) {
    if (gross <= (period >= 202304 ? 25000 : 10000)) return 0;
    return month === 2 ? 300 : 200;
  }
  if (code === "KA" && (year > 2023 || (year === 2023 && month >= 4))) {
    if (gross < 25000) return 0;
    return month === 2 && year >= 2026 ? 300 : 200;
  }
  // Ordered slabs use inclusive upper bounds; fractional wages must not fall into min+1 gaps.
  const tax = PT_SLABS[code]?.find((slab) => gross <= slab.max)?.tax ?? 0;
  return code === "MH" && month === 2 && gross > 10000 ? 300 : tax;
}

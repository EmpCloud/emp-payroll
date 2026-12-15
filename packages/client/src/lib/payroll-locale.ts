let language = "en";

export function setPayrollLanguage(value: string) {
  language = value.split("-")[0];
}

/** English retains Payroll's existing India formatting; other languages follow the selection. */
export function payrollLocale() {
  return language === "en" ? "en-IN" : language;
}

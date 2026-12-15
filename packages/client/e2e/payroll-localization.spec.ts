import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const languages = ["en", "es", "de", "fr", "pt", "hi", "ja", "zh", "ar"];
const dictionary = (code: string) =>
  JSON.parse(fs.readFileSync(path.resolve("src/locales", code + ".json"), "utf8"));
const employee = {
  id: "e1",
  first_name: "Alex",
  last_name: "Colleague",
  email: "alex@example.test",
  employee_code: "EMP008",
  department: "Original department",
  designation: "Original designation",
  status: "active",
  date_of_joining: "2021-01-01",
  dob: "1990-01-01",
  bank_details: {},
  tax_info: {},
  pf_details: {},
  esi_details: {},
};
async function setup(page: Page, code = "es") {
  await page.addInitScript((code) => {
    localStorage.setItem("empcloud-language", code);
    localStorage.setItem("access_token", "local-payroll-localization-test");
    localStorage.setItem(
      "user",
      JSON.stringify({
        id: 1,
        orgId: 1,
        empcloudUserId: 1,
        empcloudOrgId: 1,
        role: "hr_admin",
        firstName: "Test",
        lastName: "Reviewer",
        email: "reviewer@example.test",
      }),
    );
  }, code);
  await page.route("**/api/v1/**", (route) => {
    const apiPath = new URL(route.request().url()).pathname.replace("/api/v1", "");
    let data: unknown = [];
    if (apiPath === "/employees") data = { data: [], total: 0 };
    if (apiPath === "/employees/e1") data = employee;
    if (apiPath === "/self-service/profile") data = employee;
    if (apiPath === "/self-service/dashboard") data = { employee };
    if (apiPath === "/payroll") data = { data: [], total: 0 };
    if (apiPath === "/attendance/summary/bulk") data = { data: [], canUploadOverrides: true };
    if (apiPath.startsWith("/organizations/")) data = { name: "Original company", settings: {} };
    if (apiPath === "/system/health/detailed") data = null;
    if (apiPath === "/global/dashboard") data = {};
    if (apiPath === "/global/employees/g1")
      data = {
        id: "g1",
        name: "Original employee",
        first_name: "Alex",
        last_name: "Colleague",
        status: "active",
        salary_currency: "AED",
        salary_amount: 123456,
        start_date: "2021-01-01",
        country: {
          name: "United Arab Emirates",
          code: "AE",
          currency: "AED",
          compliance_notes: {},
        },
      };
    if (apiPath === "/payroll/r1")
      data = {
        id: "r1",
        month: 5,
        year: 2026,
        status: "draft",
        employee_count: 0,
        total_gross: 0,
        total_deductions: 0,
        total_net: 0,
      };
    if (apiPath.startsWith("/salary-structures/employee/")) data = null;
    if (apiPath.endsWith("/history")) data = [];
    return route.fulfill({ json: { success: true, data } });
  });
}

const routes = [
  "/dashboard",
  "/employees",
  "/employees/new",
  "/employees/import",
  "/employees/e1",
  "/employees/org-chart",
  "/departments",
  "/payroll/structures",
  "/payroll/runs",
  "/payroll/runs/r1",
  "/payroll/analytics",
  "/payslips",
  "/tax",
  "/tax/calculator",
  "/tax/declarations",
  "/attendance",
  "/reimbursements",
  "/holidays",
  "/loans",
  "/reports",
  "/settings",
  "/audit",
  "/system",
  "/announcements",
  "/benefits",
  "/gl-accounting",
  "/pay-equity",
  "/benchmarks",
  "/total-rewards",
  "/earned-wage",
  "/insurance",
  "/global-payroll",
  "/global-payroll/employees",
  "/global-payroll/employees/g1",
  "/global-payroll/runs",
  "/global-payroll/invoices",
  "/global-payroll/compliance",
  "/notifications",
  "/exits",
];
for (const route of routes) {
  test(`Spanish route smoke: ${route}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await setup(page);
    await page.goto(route);
    const main = page.locator("main");
    await expect(main.locator("h1,h2,h3").first()).toBeVisible();
    await expect(main).not.toContainText("[object Object]");
    await expect(main).not.toContainText(
      /(?:payrollCopy|attendancePage|globalPayrollRuns)\.[a-zA-Z]/,
    );
    expect(errors).toEqual([]);
  });
}

for (const code of languages) {
  test(`${code}: changing the language preserves employee drafts and API option values`, async ({
    page,
  }) => {
    await setup(page, "en");
    await page.goto("/employees/new");
    await page.locator("#first_name").fill("Original name");
    await page.locator("#last_name").fill("Original surname");
    await page.locator("#email").fill("unchanged@example.test");
    const optionValues = await page
      .locator("#employment_type option")
      .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
    await page.evaluate(async (code) => {
      const { default: i18n } = await import("/src/lib/i18n.ts");
      await i18n.changeLanguage(code);
    }, code);
    await expect(page.locator("html")).toHaveAttribute("lang", code);
    await expect(page.locator("html")).toHaveAttribute("dir", code === "ar" ? "rtl" : "ltr");
    await expect(page.locator("#first_name")).toHaveValue("Original name");
    await expect(page.locator("#last_name")).toHaveValue("Original surname");
    await expect(page.locator("#email")).toHaveValue("unchanged@example.test");
    await expect(page.locator("main h1")).toHaveText(dictionary(code).payrollCopy["Add Employee"]);
    expect(
      await page
        .locator("#employment_type option")
        .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value)),
    ).toEqual(optionValues);
  });
}

for (const code of languages) {
  test(`${code}: UAE creation preserves the specific translated legal-name validation`, async ({
    page,
  }) => {
    await setup(page, code);
    let creates = 0;
    await page.route("**/api/v1/global/countries", (route) =>
      route.fulfill({
        json: {
          success: true,
          data: [{ id: "ae", code: "AE", name: "United Arab Emirates", currency: "AED" }],
        },
      }),
    );
    await page.route("**/api/v1/global/payroll-runs", async (route) => {
      if (route.request().method() === "POST") creates++;
      await route.fulfill({ json: { success: true, data: [] } });
    });
    const copy = dictionary(code);
    await page.goto("/global-payroll/runs");
    await page.getByRole("button", { name: copy.payrollRuns.createRun, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.locator("#global-payroll-country").selectOption("ae");
    await dialog
      .getByLabel(copy.payrollCopy["Employer address"], { exact: true })
      .fill("Original draft address");
    await dialog.getByRole("button", { name: copy.payrollRuns.createRun, exact: true }).click();
    await expect(
      page.getByText(copy.payrollCopy["Enter the employer’s legal name for payslips."], {
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByText(copy.payrollRuns.createFailed, { exact: true })).toHaveCount(0);
    await expect(
      dialog.getByLabel(copy.payrollCopy["Employer address"], { exact: true }),
    ).toHaveValue("Original draft address");
    await expect(dialog).toBeVisible();
    expect(creates).toBe(0);

    await dialog
      .getByLabel(copy.payrollCopy["Employer legal name"], { exact: true })
      .fill("Original employer");
    await dialog.locator("select").nth(1).selectOption("5");
    await dialog.locator("select").nth(2).selectOption("2026");
    await dialog.getByRole("button", { name: copy.payrollRuns.createRun, exact: true }).click();
    await expect(
      page.getByText(copy.payrollCopy["UAE payroll is supported from June 2026 onward."], {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      dialog.getByLabel(copy.payrollCopy["Employer legal name"], { exact: true }),
    ).toHaveValue("Original employer");
    expect(creates).toBe(0);
  });

  test(`${code}: the PT override translates its empty fallback and preserves a saved state code`, async ({
    page,
  }) => {
    await setup(page, code);
    await page.goto("/employees/e1");
    const copy = dictionary(code).payrollCopy;
    const row = page
      .locator("main dt")
      .filter({ hasText: copy["State (PT override)"] })
      .locator("..");
    await expect(row.locator("dd")).toHaveText(copy["Use org default"]);
    const detail = (label: string) =>
      page.locator("main dt").filter({ hasText: copy[label] }).locator("..").locator("dd");
    await expect(detail("Tax Regime")).toHaveText(copy["New Regime"]);
    await expect(detail("Recorded EPS membership")).toHaveText(copy["Existing rules"]);
    await expect(detail("PF eligibility review wages")).toHaveText(copy["Not recorded"]);
    await expect(detail("Account Type")).toHaveText(copy.Savings);
    await page.route("**/api/v1/employees/e1", (route) =>
      route.fulfill({
        json: {
          success: true,
          data: {
            ...employee,
            tax_info: { state: "KA", regime: "old" },
            bank_details: { accountType: "Original account type" },
            pf_details: {
              exclusionReason: "exempt",
              epsExclusionReason: "ineligible",
              isEpsMember: false,
            },
          },
        },
      }),
    );
    await page.reload();
    await expect(row.locator("dd")).toHaveText("KA");
    await expect(detail("Tax Regime")).toHaveText(copy["Old Regime"]);
    await expect(detail("Recorded EPS membership")).toHaveText(copy.Excluded);
    await expect(detail("PF exclusion reason")).toHaveText(copy["Verified exemption"]);
    await expect(detail("EPS exclusion reason")).toHaveText(copy["Other verified ineligibility"]);
    await expect(detail("Account Type")).toHaveText("Original account type");
    await expect(detail("Current PF coverage")).toHaveText(copy["Not covered"]);
    await expect(detail("Current EPS coverage")).toHaveText(copy["Not covered"]);
  });

  test(`${code}: reports and keyboard navigation localize without changing export contracts`, async ({
    page,
  }) => {
    await setup(page, code);
    const copy = dictionary(code).payrollCopy;
    await page.route("**/api/v1/payroll", (route) =>
      route.fulfill({
        json: {
          success: true,
          data: {
            data: [{ id: "r1", month: 5, year: 2026, status: "paid", employee_count: 1 }],
            total: 1,
          },
        },
      }),
    );
    await page.route("**/api/v1/payroll/r1/reports/pf", (route) =>
      route.fulfill({
        body: "Original statutory export",
        headers: { "content-type": "text/plain", "x-pf-admin-charges-due": "500" },
      }),
    );
    await page.goto("/reports");
    await expect(page.getByText(copy["No TDS data for this run"], { exact: true })).toBeVisible();
    await expect(page.locator("main").getByText(copy.Paid, { exact: true })).toHaveClass(
      /bg-green/,
    );
    const download = page.waitForEvent("download");
    await page
      .locator("h3")
      .filter({ hasText: copy["PF ECR"] })
      .locator("..")
      .getByRole("button", { name: copy.Download, exact: true })
      .click();
    expect((await download).suggestedFilename()).toBe("pf-report.txt");
    const chargePrefix =
      copy["Establishment PF administration charge due: {{value0}}"].split("{{value0}}")[0];
    await expect(page.getByText(chargePrefix, { exact: false })).toBeVisible();
    await page.keyboard.press("?");
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: copy.Navigation, exact: true })).toBeVisible();
    await expect(dialog.getByText(copy["Go to Employees"], { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("g");
    await page.keyboard.press("e");
    await expect(page).toHaveURL(/\/employees$/);
  });

  test(`${code}: CSV warnings and partial import results translate while payloads stay unchanged`, async ({
    page,
  }) => {
    await setup(page, code);
    const copy = dictionary(code).payrollCopy;
    let payload: unknown;
    await page.route("**/api/v1/employees/import", async (route) => {
      payload = route.request().postDataJSON();
      await route.fulfill({
        json: { success: true, data: { total: 2, created: 1, errors: 1, results: [] } },
      });
    });
    await page.goto("/employees/import");
    await page.locator('input[type="file"]').setInputFiles({
      name: "original.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "firstName,lastName,email\nOriginal,Employee,original@example.test\nMissing,Email,\n",
      ),
    });
    await expect(
      page.getByText(copy["Missing CSV field: {{field}}"].replace("{{field}}", "email"), {
        exact: false,
      }),
    ).toBeVisible();
    await page.locator("main").getByRole("button").filter({ hasText: copy.Import }).last().click();
    await expect(
      page.getByText(
        copy["Imported {{value0}}/{{value1}} employees ({{value2}} errors)"]
          .replace("{{value0}}", "1")
          .replace("{{value1}}", "2")
          .replace("{{value2}}", "1"),
        { exact: true },
      ),
    ).toBeVisible();
    expect(payload).toEqual({
      employees: [
        { firstName: "Original", lastName: "Employee", email: "original@example.test" },
        { firstName: "Missing", lastName: "Email" },
      ],
    });
  });
}

test("Spanish employee details preserve saved data and localize amounts", async ({ page }) => {
  await setup(page);
  await page.goto("/employees/e1");
  await expect(page.locator("main")).toContainText("Original department");
  await expect(page.locator("main")).toContainText("Original designation");
  await expect(page.locator("main")).toContainText("Alex Colleague");
  await expect(page.locator("main")).not.toContainText("[object Object]");
  await expect(page.locator("main")).toContainText(dictionary("es").payrollCopy["Not assigned"]);
  await expect(page.locator("main")).not.toContainText("No payslips yet");
});

for (const code of languages) {
  test(`${code}: translating paid labels preserves payroll and payslip status styling`, async ({
    page,
  }) => {
    await setup(page, code);
    const payslip = {
      id: "p1",
      month: 5,
      year: 2026,
      status: "paid",
      first_name: "Alex",
      last_name: "Colleague",
      employee_code: "EMP008",
      gross_earnings: 50000,
      net_pay: 45000,
      deductions: [],
      earnings: [],
    };
    await page.route("**/api/v1/payroll/r1", (route) =>
      route.fulfill({
        json: {
          success: true,
          data: {
            id: "r1",
            month: 5,
            year: 2026,
            status: "paid",
            employee_count: 1,
            total_gross: 50000,
            total_deductions: 5000,
            total_net: 45000,
          },
        },
      }),
    );
    await page.route("**/api/v1/payroll/r1/payslips", (route) =>
      route.fulfill({ json: { success: true, data: { data: [payslip] } } }),
    );
    await page.route("**/api/v1/payslips/employee/e1", (route) =>
      route.fulfill({ json: { success: true, data: { data: [payslip] } } }),
    );
    await page.goto("/payroll/runs/r1");
    const paid = dictionary(code).payrollCopy.Paid;
    const badges = page.locator("main span.rounded-full").filter({ hasText: paid });
    await expect(badges).toHaveCount(2);
    for (const badge of await badges.all()) await expect(badge).toHaveClass(/bg-green-100/);
    await page.goto("/employees/e1");
    const employeeBadge = page.locator("main span.rounded-full").filter({ hasText: paid });
    await expect(employeeBadge).toHaveCount(1);
    await expect(employeeBadge).toHaveClass(/bg-green-100/);
  });
}

for (const code of languages) {
  test(`${code}: sign-in feature labels use the selected language`, async ({ page }) => {
    await page.addInitScript((code) => localStorage.setItem("empcloud-language", code), code);
    await page.goto("/login");
    await expect(
      page.getByText(dictionary(code).payrollCopy["Salary processing"], { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(dictionary(code).payrollCopy["Tax computation"], { exact: true }),
    ).toBeVisible();
  });
}

for (const code of ["es", "ja", "ar"]) {
  test(`${code}: translated bulk updates preserve fixed CSV headers and membership dates`, async ({
    page,
  }) => {
    await setup(page, code);
    let saved: unknown;
    await page.route("**/api/v1/employees/bulk-update", async (route) => {
      saved = route.request().postDataJSON();
      await route.fulfill({
        json: { success: true, data: { updated: 1, failed: 0, results: [] } },
      });
    });
    await page.goto("/employees");
    await page
      .getByRole("button", { name: dictionary(code).employeeList.bulkUpdate, exact: true })
      .click();
    await page.locator('input[type="file"]').setInputFiles({
      name: "membership-dates.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Employee Code,First Name,Gender,PF Membership Date,EPS Membership Date\nEMP008,Original name,female,2020-01-02,2020-01-03\n",
      ),
    });
    const update = dictionary(code).payrollCopy["Update ({{value0}} rows)"].replace(
      "{{value0}}",
      "1",
    );
    await page.getByRole("button", { name: update, exact: true }).click();
    await expect.poll(() => saved).toBeTruthy();
    expect(saved).toMatchObject({
      updates: [
        {
          key: { empCode: "EMP008" },
          user: { firstName: "Original name", gender: "female" },
          pfDetails: { pfMembershipDate: "2020-01-02", epsMembershipDate: "2020-01-03" },
        },
      ],
    });
  });
}

test("Spanish populated health status has no nested English status label", async ({ page }) => {
  await setup(page);
  await page.route("**/api/v1/system/health/detailed", (route) =>
    route.fulfill({ json: { success: true, data: { status: "healthy", checks: {} } } }),
  );
  await page.goto("/system");
  const copy = dictionary("es").payrollCopy;
  await expect(page.locator("main")).toContainText(
    copy["System is {{value0}}"].replace("{{value0}}", copy.Healthy),
  );
  await expect(page.locator("main")).not.toContainText("Healthy");
});

test("Arabic narrow dark-mode employee creation retains a usable form", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page, "ar");
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.goto("/employees/new");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.locator("#first_name").fill("اسم محفوظ");
  await expect(page.locator("#first_name")).toHaveValue("اسم محفوظ");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);
  await page.screenshot({ path: "test-results/payroll-arabic-mobile.png", fullPage: true });
});

test("Spanish settings labels and helper text are localized", async ({ page }) => {
  await setup(page);
  await page.goto("/settings");
  const copy = dictionary("es").payrollCopy;
  await expect(page.locator('label[for="org_name"]')).toHaveText(copy["Company Name"]);
  await page.getByRole("button", { name: copy.Statutory, exact: true }).click();
  await expect(
    page.getByText(copy["Tune rate, wage basis and rupee cap independently below."], {
      exact: true,
    }),
  ).toBeVisible();
  await page.screenshot({ path: "test-results/payroll-spanish-settings.png", fullPage: true });
});

for (const route of [
  "/my",
  "/my/payslips",
  "/my/salary",
  "/my/tax",
  "/my/declarations",
  "/my/reimbursements",
  "/my/profile",
]) {
  test(`Spanish self-service route smoke: ${route}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await setup(page);
    await page.addInitScript(() => {
      const user = JSON.parse(localStorage.getItem("user") || "{}");
      localStorage.setItem("user", JSON.stringify({ ...user, role: "employee" }));
    });
    await page.goto(route);
    await expect(page.locator("main h1, main h2, main h3").first()).toBeVisible();
    await expect(page.locator("main")).not.toContainText("[object Object]");
    expect(errors).toEqual([]);
  });
}

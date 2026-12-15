import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const codes = ["en", "es", "de", "fr", "pt", "hi", "ja", "zh", "ar"];
const dictionaries = Object.fromEntries(
  codes.map((code) => [
    code,
    JSON.parse(fs.readFileSync(path.resolve("src/locales", code + ".json"), "utf8")),
  ]),
);
const sources = Object.fromEntries(
  Object.entries(dictionaries.en.exitManagement)
    .filter(([, value]) => typeof value === "string")
    .map(([key, value]) => [value as string, key]),
);
const text = (code: string, source: string) => dictionaries[code].exitManagement[sources[source]];
const employee = { id: 8, first_name: "Alex", last_name: "Colleague", email: "alex@example.test" };
const baseExit = {
  id: "exit-1",
  employee_id: 8,
  employee_name: "Alex Colleague",
  employee_code: "EMP-008",
  employee_designation: "Original saved designation",
  exit_type: "resignation",
  status: "completed",
  resignation_date: "2026-05-01",
  last_working_date: "2026-05-28",
  reason: "Original saved reason",
  fnf_total: 50000,
  fnf_calculated: true,
  pending_salary: 45000,
  leave_encashment: 4000,
  gratuity: 2000,
  bonus_due: 0,
  deductions: 1000,
  notice_served: true,
  handover_complete: true,
  assets_returned: true,
  access_revoked: true,
  fnf_paid: true,
  experience_letter_issued: true,
  relieving_letter_issued: true,
};
async function setup(page: Page, code = "es", overrides: Record<string, unknown> = {}) {
  await page.addInitScript((code) => {
    localStorage.setItem("access_token", "local-exit-test");
    localStorage.setItem("empcloud-language", code);
    localStorage.setItem(
      "user",
      JSON.stringify({
        id: 1,
        empcloudUserId: 1,
        empcloudOrgId: 1,
        role: "hr_admin",
        firstName: "Test",
        lastName: "Reviewer",
        email: "reviewer@example.test",
      }),
    );
  }, code);
  const state = {
    exit: { ...baseExit, ...overrides },
    failCreate: false,
    failLoad: false,
    requests: [] as { path: string; method: string; data: any }[],
  };
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url()),
      method = route.request().method();
    const apiPath = url.pathname.replace("/api/v1", "");
    const body = method === "GET" ? undefined : route.request().postDataJSON();
    state.requests.push({ path: apiPath, method, data: body });
    const ok = (data: unknown) => route.fulfill({ json: { success: true, data } });
    if (apiPath === "/exits" && method === "GET")
      return state.failLoad
        ? route.fulfill({ status: 503, json: { success: false } })
        : ok(
            url.searchParams.has("status") && url.searchParams.get("status") !== state.exit.status
              ? []
              : [state.exit],
          );
    if (apiPath === "/employees/search") return ok([employee]);
    if (apiPath === "/exits" && method === "POST")
      return state.failCreate
        ? route.fulfill({
            status: 503,
            json: { success: false, error: { message: "Internal English service failure" } },
          })
        : ok({ id: "new-exit" });
    if (apiPath === "/exits/exit-1/uae-settlement") return ok({ isUae: false });
    if (apiPath === "/exits/exit-1" && method === "PUT") {
      state.exit = { ...state.exit, ...body };
      return ok(state.exit);
    }
    if (apiPath === "/exits/exit-1/calculate-fnf")
      return ok({ ...state.exit, fnf_calculated: true, status: "fnf_pending" });
    return ok([]);
  });
  return state;
}

for (const code of codes)
  test(`${code}: navigation, statuses, dates, currency and exit dialogs are localized`, async ({
    page,
  }) => {
    await setup(page, code);
    await page.goto("/exits");
    const copy = dictionaries[code].exitManagement;
    await expect(
      page.getByRole("heading", { name: text(code, "Exit Management"), exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", {
        name: dictionaries[code].sidebar.items.exitManagement,
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByText(copy.status.completed, { exact: true }).first()).toBeVisible();
    await expect(page.getByText(copy.types.resignation, { exact: true }).first()).toBeVisible();
    const locale = code === "en" ? "en-IN" : code;
    await expect(page.getByText(new RegExp("Original saved designation")).first()).toContainText(
      new Intl.DateTimeFormat(locale, { day: "2-digit", month: "short", year: "numeric" }).format(
        new Date(2026, 4, 28),
      ),
    );
    const amount = new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(50000);
    await expect(
      page.getByText(copy.settlementAmount.replace("{{amount}}", amount), { exact: true }),
    ).toBeVisible();
    await page.getByRole("heading", { name: "Alex Colleague", exact: true }).click();
    const detail = page.getByRole("dialog");
    await expect(
      detail.getByRole("heading", { name: text(code, "Offboarding Checklist"), exact: true }),
    ).toBeVisible();
    await expect(detail.getByText("Original saved reason", { exact: true })).toBeVisible();
    await expect(
      detail.getByRole("button", { name: text(code, "Notice Period Served"), exact: true }),
    ).toBeVisible();
    await expect(
      detail.getByRole("heading", { name: text(code, "Full & Final Settlement"), exact: true }),
    ).toBeVisible();
    await detail
      .getByRole("button", { name: dictionaries[code].common.close, exact: true })
      .click();
    await page.getByRole("button", { name: text(code, "Initiate Exit"), exact: true }).click();
    const create = page.getByRole("dialog");
    await expect(
      create.getByRole("heading", { name: text(code, "Initiate Employee Exit"), exact: true }),
    ).toBeVisible();
    await expect(create.getByLabel(text(code, "Exit Type"), { exact: true })).toContainText(
      copy.types.retirement,
    );
    await expect(create.getByPlaceholder(text(code, "Search by name or email..."))).toBeVisible();
    await expect(create.getByLabel(text(code, "Last Working Date"), { exact: true })).toBeVisible();
    if (code === "es")
      await page.screenshot({ path: "test-results/exit-spanish-create.png", fullPage: true });
    if (code === "ar") {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => document.documentElement.classList.add("dark"));
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.screenshot({ path: "test-results/exit-arabic-create.png", fullPage: true });
    }
  });

test("Spanish create errors preserve entries and raw API exit values", async ({ page }) => {
  const state = await setup(page);
  state.failCreate = true;
  await page.goto("/exits");
  await page.getByRole("button", { name: text("es", "Initiate Exit"), exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder(text("es", "Search by name or email...")).fill("Alex");
  await dialog.getByRole("button", { name: /alex@example.test/ }).click();
  await dialog.getByLabel(text("es", "Exit Type"), { exact: true }).selectOption("end_of_contract");
  await dialog.locator('textarea[name="reason"]').fill("Keep this private draft");
  await dialog.getByRole("button", { name: text("es", "Initiate Exit"), exact: true }).click();
  await expect(
    page.getByText(dictionaries.es.exitManagement.createError, { exact: true }),
  ).toBeVisible();
  await expect(dialog.locator('textarea[name="reason"]')).toHaveValue("Keep this private draft");
  await expect(page.getByText("Internal English service failure", { exact: true })).toHaveCount(0);
  expect(
    state.requests.find((request) => request.path === "/exits" && request.method === "POST")?.data,
  ).toMatchObject({
    employeeId: 8,
    exitType: "end_of_contract",
    reason: "Keep this private draft",
  });
});

test("language switching keeps open exit form drafts", async ({ page }) => {
  await setup(page, "en");
  await page.goto("/exits");
  await page.getByRole("button", { name: "Initiate Exit", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("textarea").fill("Unchanged draft");
  await dialog.locator('[name="exitType"]').selectOption("mutual_separation");
  await page.evaluate(async () => {
    const module = await import("/src/lib/i18n.ts");
    await module.default.changeLanguage("es");
  });
  await expect(
    dialog.getByRole("heading", { name: text("es", "Initiate Employee Exit"), exact: true }),
  ).toBeVisible();
  await expect(dialog.locator("textarea")).toHaveValue("Unchanged draft");
  await expect(dialog.locator('[name="exitType"]')).toHaveValue("mutual_separation");
});

test("Spanish filtering, checklist and status updates retain API keys", async ({ page }) => {
  const state = await setup(page, "es", { status: "initiated", fnf_calculated: false });
  await page.goto("/exits");
  await page.getByRole("button", { name: text("es", "Initiated"), exact: true }).click();
  await expect
    .poll(() =>
      state.requests.some((request) => request.path === "/exits" && request.method === "GET"),
    )
    .toBe(true);
  await page.getByRole("heading", { name: "Alex Colleague", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", { name: text("es", "Notice Period Served"), exact: true })
    .click();
  await dialog.getByRole("button", { name: text("es", "Start Processing"), exact: true }).click();
  await expect
    .poll(() =>
      state.requests.some(
        (request) => request.method === "PUT" && request.data?.status === "in_progress",
      ),
    )
    .toBe(true);
  expect(
    state.requests.find((request) => request.method === "PUT" && "notice_served" in request.data)
      ?.data,
  ).toEqual({ notice_served: false });
});

test("Spanish loading failure is localized and can retry", async ({ page }) => {
  const state = await setup(page);
  state.failLoad = true;
  await page.goto("/exits");
  await expect(page.getByRole("alert")).toContainText(dictionaries.es.exitManagement.loadError);
  await expect(page.getByText(text("es", "No exit records found"), { exact: true })).toHaveCount(0);
  state.failLoad = false;
  await page
    .getByRole("button", { name: dictionaries.es.exitManagement.retry, exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "Alex Colleague", exact: true })).toBeVisible();
});

test("Spanish UAE settlement and nested period controls are localized", async ({ page }) => {
  await setup(page, "es", { status: "initiated" });
  await page.route("**/api/v1/exits/exit-1/uae-settlement", (route) =>
    route.fulfill({
      json: {
        success: true,
        data: {
          isUae: true,
          exitId: "exit-1",
          employeeId: 8,
          lastWorkingDate: "2026-05-28",
          warnings: [],
          employees: [
            {
              id: "uae-8",
              name: "Alex Colleague",
              countryId: "AE",
              status: "offboarding",
              startDate: "2021-01-01",
              endDate: null,
              profile: { jurisdiction: "mainland" },
              run: null,
            },
          ],
          prepared: null,
          fnfCalculated: false,
          fnfPaid: false,
        },
      },
    }),
  );
  await page.goto("/exits");
  await page.getByRole("heading", { name: "Alex Colleague", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: text("es", "UAE final settlement"), exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: text("es", "Add leave"), exact: true }).click();
  await expect(dialog.locator('select:has(option[value="annual"])')).toContainText(
    text("es", "Annual leave"),
  );
  await expect(dialog.getByText(text("es", "Final settlement"), { exact: true })).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: text("es", "Prepare UAE settlement"), exact: true }),
  ).toBeVisible();
});

for (const code of ["es", "ar"]) {
  test(`${code} saved UAE settlement formats its period, status, amounts and due date`, async ({
    page,
  }) => {
    await setup(page, code, { status: "in_progress" });
    await page.route("**/api/v1/exits/exit-1/uae-settlement", (route) =>
      route.fulfill({
        json: {
          success: true,
          data: {
            isUae: true,
            exitId: "exit-1",
            employeeId: 8,
            lastWorkingDate: "2026-05-28",
            warnings: [],
            employees: [
              {
                id: "uae-8",
                name: "Alex Colleague",
                countryId: "AE",
                status: "offboarding",
                profile: { jurisdiction: "mainland" },
                run: {
                  id: "run-1",
                  status: "approved",
                  year: 2026,
                  month: 5,
                  fnfCalculated: true,
                  fnfPaid: false,
                  calculation: {
                    netSalary: 123456,
                    paymentDueDate: "2026-06-10",
                    warnings: [],
                    finalSettlement: { gratuity: 100000, leaveEncashment: 23456, noticePay: 0 },
                  },
                },
              },
            ],
            prepared: null,
            fnfCalculated: true,
            fnfPaid: false,
          },
        },
      }),
    );
    await page.goto("/exits");
    await page.getByRole("heading", { name: "Alex Colleague", exact: true }).click();
    const dialog = page.getByRole("dialog");
    const copy = dictionaries[code].exitManagement;
    const render = (key: string, values: Record<string, string>) =>
      copy[key].replace(/{{(\w+)}}/g, (_: string, name: string) => values[name]);
    const aed = (fils: number) =>
      new Intl.NumberFormat(code, {
        style: "currency",
        currency: "AED",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(fils / 100);
    await expect(
      dialog.getByText(
        render("runSummary", {
          period: new Intl.DateTimeFormat(code, { month: "long", year: "numeric" }).format(
            new Date(2026, 4, 1),
          ),
          status: copy.status.approved,
          approved: text(code, "Yes"),
          paid: text(code, "Pending"),
        }),
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      dialog.getByText(
        render("calculationSummary", {
          state: text(code, "Saved"),
          amount: aed(123456),
          date: new Intl.DateTimeFormat(code, {
            day: "2-digit",
            month: "short",
            year: "numeric",
          }).format(new Date(2026, 5, 10)),
        }),
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      dialog.getByText(
        render("calculationBreakdown", {
          gratuity: aed(100000),
          leave: aed(23456),
          notice: aed(0),
        }),
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      dialog.getByText(render("lockedRun", { status: copy.status.approved }), { exact: true }),
    ).toBeVisible();
  });
}

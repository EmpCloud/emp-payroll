import { defineConfig } from "@playwright/test";
import exitConfig from "./playwright.exit-localization.config";

export default defineConfig({
  ...exitConfig,
  testMatch: ["exit-localization.spec.ts", "payroll-localization.spec.ts"],
  workers: 3,
});

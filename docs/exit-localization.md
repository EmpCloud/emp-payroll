# Exit Management localization

The Exit Management page, navigation entry, create/detail dialogs, offboarding checklist, and embedded UAE settlement controls use the selected application language. Resources cover English, Spanish, German, French, Portuguese, Hindi, Japanese, Chinese, and Arabic. Non-English additions are machine-assisted, with a contextual review of payroll terminology; native-language editorial review is still useful.

Dates, checklist counts, and settlement amounts follow the selected locale. Currency codes, stored dates, monetary calculations, API enums, and approval rules retain their existing meaning. Employee names, designations, reasons, and backend-provided warning text remain as supplied.

Verification:

- `node scripts/check-exit-localization.cjs` checks resource coverage, interpolation tokens, and hardcoded interface text in the exit workflow.
- `pnpm --filter @emp-payroll/client build` checks the client production build.
- From `packages/client`, run `pnpm exec vitest run src/lib/utils-localization.test.ts src/lib/uae-payroll.test.ts` for formatting and amount-validation coverage.
- From `packages/client`, run `pnpm exec playwright test --config playwright.exit-localization.config.ts` for the isolated browser suite. It starts Vite on port 5196 and mocks API responses; it does not modify live employee or payroll records. On Windows it uses installed Microsoft Edge.

Browser coverage includes all nine languages, creation errors and draft preservation, live language switching, filters, checklist/status payloads, loading errors/retry, UAE period fields, populated settlement amounts/dates/statuses, and Arabic RTL on a narrow dark-mode viewport.

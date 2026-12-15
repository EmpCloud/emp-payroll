# Payroll localization audit — 15 December 2026

## Status: local implementation completed

The client source audit covers admin, self-service, authentication, onboarding, shared controls, and UAE payroll components. Deployment is outside this change.

Completed changes:

- Connected the remaining authored UI labels, dialogs, notifications, option labels, and client validation messages to a dedicated `payrollCopy` i18next namespace. Literal source keys are readable in code and searchable by translators.
- Made static metadata labels and shared controls respond to live language changes without resetting forms. API option values, identifiers, saved employee content, and business descriptions in requests remain unchanged.
- Updated shared currency, date, month, and chart-axis formatters to follow the selected language. English retains the previous India formatting. UAE display amounts retain two decimal places; amount parsing/calculation remains separate.
- Filled the attendance override and global-country-loading resource gaps in all eight non-English languages locally.
- Translated shared empty states, picker prompts, and session-expiry messages locally. Reused existing translations where the English source matched.
- Localized legacy enum displays in employee/payroll detail screens and kept action-specific localized error fallbacks for unknown service prose.

The `payrollCopy` namespace contains 1,198 active source keys, alongside existing page translations and 211 Exit Management keys. Completed 1,029 locally authored translation groups across Spanish, German, French, Portuguese, Hindi, Japanese, Chinese, and Arabic. Existing translations were reused where applicable. The catalog explicitly records intentionally preserved names, addresses, acronyms, technical values, and fixed import schemas.

Translation work stayed entirely local, as requested. No text from this audit was sent to a public translation endpoint. The external-service helper was removed.

The local translation catalog and stable source-group mapping are in `scripts/payroll-local-translations.jsonl` and `scripts/payroll-local-copy-queue.json`. A single-element catalog row records an intentionally preserved source. Do not reorder the mapping independently of the catalog. Run `node scripts/sync-payroll-copy.cjs` followed by `node scripts/apply-local-payroll-translations.cjs` to synchronize active keys and apply the catalog. The application script validates group coverage and interpolation tokens.

Nested payout summaries, health status, and complete confirmation sentences are localized. Fixed PF/EPS membership-date import lookup so translated screens still accept the same CSV schema. Canonical amount parsing and financial calculations are unchanged.

## Verification

`node scripts/audit-payroll-localization.cjs` checks literal interface text, referenced translation keys, resource coverage, and interpolation tokens. Stable navigation metadata, language endonyms, technical acronyms, and persisted request descriptions are excluded. Singular plural forms may legitimately omit an explicit numeral. A clean structural audit does not mean the English fallbacks have been translated.

`node scripts/check-exit-localization.cjs` retains the focused Exit Management regression audit.

From `packages/client`:

```sh
pnpm exec playwright test --config playwright.payroll-localization.config.ts
pnpm --filter @emp-payroll/shared build
pnpm exec vitest run
```

The browser suite uses isolated mocked APIs and covers 39 admin routes, seven self-service routes, all nine languages during employee form switching, draft preservation, stable option values, Arabic RTL/mobile/dark mode, and the Exit Management workflow. Additional tests cover sign-in labels in all nine languages, populated Spanish employee/health/settings screens, and CSV uploads in Spanish, Japanese, and Arabic with unchanged identifiers, gender values, and PF/EPS membership dates in outgoing requests. It does not exercise production payroll writes. The unit checks cover shared locale formatting and existing UAE money validation. The production client build is also checked.

An AST comparison against the pre-audit source found no changes to existing form `id`, `name`, `type`, `value`, `defaultValue`, `pattern`, `accept`, `min`, `max`, or `step` attributes in the extracted files.

The follow-up functionality review compared 182 API calls against `main` and found unchanged request expressions. No server, shared calculation, migration, or dependency source files changed. After rebuilding the local shared package to refresh stale compiled exports, all 36 client unit tests passed, including PF/CTC calculations, workbook imports, report exports, and UAE amount validation. The original 87 browser checks passed, plus nine new checks covering paid-status styling on payroll-run and employee-payslip screens in every supported language.

The review corrected three badge variants to retain raw status codes while translating only their visible labels. The source audit now rejects dedicated copy translators inside raw control contracts and API request arguments. Backend-provided document/status data, form names, option values, calculations, and imported schema names remain separate from translated presentation text.

Runtime names, notes, custom labels, server-provided warnings, and fixed import/filing schemas remain as supplied. Backend-generated PDF/email translations and native-language editorial review are outside this client-code verification.

PR #448 review follow-up: application-authored, already-localized validation errors use `PayrollValidationError`, so the global UAE payroll handler retains the specific missing-legal-name or unsupported-period explanation. Unknown client/service errors still receive the existing localized fallback. The employee-details PT state override now translates `Use org default`, while recorded state codes remain unchanged. Six error-helper unit regressions and nine-language browser checks cover the specific validation, draft preservation, absence of create requests on failure, translated PT fallback, and preservation of saved state codes.

The final cross-check expands the source audit to rendered expression fallbacks, display tuples, empty-state attributes, and template notifications. It found and corrected employee tax/PF/EPS/bank fallbacks, the joined-date label, CSV validation and partial-import notifications, the TDS empty state, report status labels, and the PF administration-charge notification. Keyboard-help navigation categories now use the same translated labels as their shortcut entries, restoring the previously hidden non-English navigation shortcuts. PF/EPS exclusion codes are translated only for display; stored codes, custom bank values, export filenames, CSV field names, and API payloads remain unchanged.

Final validation: all 132 browser checks and 42 client unit tests passed, as did the production client build, the expanded source/resource audit, and the focused Exit Management audit. The added browser regressions cover reports/keyboard navigation and partial CSV imports in all nine languages. Existing employee-details regressions now cover statutory fallbacks and exclusion labels, and UAE validation checks exercise both missing legal names and unsupported payroll periods without sending create requests. The browser suite uses mocked APIs; these results do not verify production-generated PDF/email content or constitute native-language editorial review.

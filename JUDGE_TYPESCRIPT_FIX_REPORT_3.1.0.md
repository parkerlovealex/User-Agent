# Smartlink 3.1.0 — Judge TypeScript Fix (Neon Query Signature)

## Root cause

`getDatabase()` returns the Neon serverless SQL client (`ReturnType<typeof neon<false, false>>`). Its `query` method's generic parameters configure Neon result modes (boolean flags); they are not a row-shape generic. Therefore `.query<ConversionGoalRow>(...)` and `.query<RedirectRule>(...)` incorrectly supplied object types where Neon expects a boolean mode parameter.

## Corrections

1. `src/app/admin/(console)/conversions/page.tsx`
   - Replaced `.query<ConversionGoalRow>(sql, params)` with the repository's existing Neon tagged-template pattern: `getDatabase()\`SELECT ...\``.
   - Added an explicit `ConversionGoalRow[]` mapping from returned columns. IDs/names/currency/dates are normalized, nullable `link_id` is preserved, enabled is read as a boolean, and aggregate conversions is converted to a number.
   - The goal query returns all fields consumed by `ConversionManager`; no fields were removed.

2. `src/app/admin/(console)/smartlinks/[id]/rules/page.tsx`
   - Replaced both generic `.query<Row>(...)` calls with tagged-template SQL, matching the established project pattern.
   - Maps link data into `LinkDestinationRow` and each rule into the complete `RedirectRule` shape. Null conditions remain null; position is numeric; destination and identifiers are normalized strings.
   - The editor receives the full, ordered rule list and the same default destination.

No casts, `any`, `unknown`-and-cast, `@ts-ignore`, or lint/type suppression were introduced. No behavior, query filtering, redirect ordering, or UI flow was changed.

## Verification actually run in this environment

- `node --test tests/redirect-rules.test.mjs tests/postback-security.test.mjs`: PASS, 4/4.
- `node scripts/check-link-template-seed.mjs`: PASS, all 52 templates and 52 migration upsert rows validated.
- `node scripts/check-device-research-safety.mjs`: PASS.
- `node scripts/check-catalog-routes.mjs`: PASS, 28 assertions.
- Full `npm run typecheck`, lint, stylelint, and production build: NOT VERIFIED. The available Node runtime is 22.16.0 while `package.json` requires Node >=22.22.2; dependencies are not installed in this environment. Run `npm ci`, `npm run typecheck`, `npm run lint`, `npm run stylelint`, and `npm run build` under Node >=22.22.2 in the judge environment.

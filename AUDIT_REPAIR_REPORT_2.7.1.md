# 2.7.1 repair and verification report

## Owner-reported symptoms

- Link Generator showed only Website; searching Telegram returned no enabled template.
- Shortener POST failed for `tg://resolve?domain=telegram` and a public HTTPS destination even when a custom alias was available.
- Link Generator redesign requested: symmetrical icon tiles, minimal text, search, selected-app fields below, preview and Copy/Test/Use actions, using Lucide/brand-style icons rather than emoji.

## Root causes addressed

1. Migration `0016_universal_link_destinations.sql` used `ON CONFLICT DO NOTHING` for the initial template seed. Existing rows with stale/disabled state were not reconciled, and missing rows were not repaired on installations where earlier seed state diverged. Migration `0017_reconcile_public_link_templates.sql` now upserts the complete 16-template documented catalogue, including `telegram-native`, and enables/publishes those entries for this one-time 2.7.1 rollout. The migration runner ledger prevents later deployments from overwriting subsequent admin changes.
2. `GET /api/link-templates` silently returned `['website']` on any database error. This hid schema/database failures as an apparently valid Website-only catalogue. It now returns HTTP 503 with an actionable migration message and an empty list; the UI shows the failure rather than silently hiding the other apps.
3. Public short-link creation previously checked database enablement only for destinations requiring automatic app launch. It now checks every resolved template, including Website, and verifies a selected platform is supported by that template. Policy version must be a positive safe integer.
4. The POST route previously resolved `NEXT_PUBLIC_SITE_URL` after inserting the Smartlink. A missing/invalid canonical production URL could therefore create a database row and then return 503 while building the response. The canonical origin is now validated before rate-limit/database work and before insertion, preventing an orphaned create attempt.
5. The Link Generator UI previously used select controls and text-heavy template cards. It is now a symmetrical responsive icon tile grid with Lucide icons, search/category filters, selected app fields below, optional platform/action controls, compact preview, and Copy/Test/Use actions.

## Files changed

- `src/components/link-generator.tsx`
- `src/app/globals.css`
- `src/styles/tokens.css`
- `src/app/api/link-templates/route.ts`
- `src/app/api/shortener/route.ts`
- `src/lib/smartlinks.ts`
- `db/migrations/0017_reconcile_public_link_templates.sql` (new)
- `scripts/check-link-template-seed.mjs` (new)
- `package.json` and `package-lock.json` (version 2.7.1 and check script)
- `tests/public-cross-browser.spec.ts`
- `tests/support/local-postgres.mjs`
- `README.md`, `DEPLOYMENT_GUIDE.md`, `db/README.md`
- `CHANGELOG_2.7.1.md`, `TEST_REPORT_2.7.1.md`, `AUDIT_REPAIR_REPORT_2.7.1.md`
- `SHA256SUMS.txt` (regenerated)

## Verification executed

- `node scripts/check-link-template-seed.mjs` — PASS; 16 source templates matched 16 upsert seeds, including Telegram native URI and enabled/publication reconciliation.
- `node scripts/check-design-tokens.mjs` — PASS.
- `node scripts/check-catalog-routes.mjs` — PASS; 28 assertions, 55 TSX files scanned.
- `node scripts/check-sql-bind-types.mjs` — PASS; 163 source files and 124 parameterized SQL templates checked.
- `node scripts/check-contrast.mjs` — PASS; all configured contrast pairs pass.
- `node scripts/check-device-research-safety.mjs` — PASS.
- `npm run test:device-research` — PASS; 27/27 tests.
- The PostgreSQL migration test now expects 17 ledger entries, verifies all 16 enabled templates including Telegram, and checks that rerunning the migration runner does not overwrite a later administrator disable/block decision. This integration test could not be executed here because `pg` and a disposable PostgreSQL server are unavailable.
- TypeScript `transpileModule` syntax check — PASS for all five changed TS/TSX files; this is syntax validation only, not typechecking.

## Environment limitations

The environment has Node 22.16.0, while `.nvmrc` and `package.json` require Node 22.22.2 or newer. The project `node_modules` directory is absent. Therefore full Next.js lint/typecheck/build, Playwright, Prettier, Stylelint and PostgreSQL integration tests cannot be honestly reported as passed here. Production migration 0017 has not been applied to the owner's live database. Apply `npm run db:migrate` in the target environment before serving this release.

## No production actions

No production database, GitHub repository, Vercel project, DNS or live Smartlink was modified. This ZIP is a source release candidate, not a production deployment approval.

## Follow-up audit correction: seed-checker parsing

The original checker used line-oriented regular expressions and did not structurally distinguish top-level template IDs from nested field IDs or parse SQL row values. It has been replaced with delimiter-aware parsing for the `LINK_TEMPLATES` array, nested template fields, and migration `VALUES` tuples/`ARRAY[...]` values. It validates 16 unique top-level templates, 21 field definitions (including URL and email recipient fields), 16 unique SQL rows, required seed columns, source URL parity, platform parity, enablement/publication state, Telegram native URI presence and migration-ledger registration. The 16 production seed rows and runtime catalogue were not changed.

Follow-up checks: `npm run check:link-template-seed` PASS; formatting-tolerance fixture PASS; invalid-URL negative fixture correctly rejected; Node syntax check PASS. Other available Node-only audits and 27/27 device-research tests PASS. Full dependency-backed lint/typecheck/build/Playwright checks remain subject to the environment limitations described above.

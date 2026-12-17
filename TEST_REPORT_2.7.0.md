# Test Report — CPA Smartlink 2.7.0

## Latest audit follow-up

### Source repairs

- `src/components/public-shortener-form.tsx`: removed the synchronous effect that copied `draft` props into six pieces of local state. Those values now initialize from `draft` when the form mounts.
- `src/components/public-link-workspace.tsx`: added an event-driven draft revision key. Selecting “Use generated link” updates the draft and increments the key, causing the form to remount with the new draft and clean state. This preserves repeated selection of the same generated draft.
- `src/components/opening-notice.tsx`: changed the cancel control from an internal `<a href="/">` to a button. It is an action (prevent default, cancel locally, then replace the current location), not a navigation link.
- `src/components/public-shortener-form.tsx`, `src/app/admin/(console)/smartlinks/page.tsx`, both catalog source-link pages, `src/components/external-app-launcher.tsx`, and `src/components/link-generator.tsx`: changed same-site and dynamic source/reference/fallback URL navigation to Next.js `Link` components.
- `tests/support/local-postgres.mjs`: updated both the fresh-install and rerun schema migration-count assertions from 15 to 16, matching the 16 SQL migrations through `0016_universal_link_destinations`.

No lint rule was disabled or suppressed. No tests or assertions were deleted, weakened, or bypassed.

### Source inventory notes

The supplied archive originally contained 25 JSX-like `<a>` openings across the whole archive (23 in source and two documentation examples). After this repair, 17 remain (15 in source and two documentation examples). The remaining source anchors are used only for API downloads, a `mailto:` contact, or the in-page `#main` skip link. Those are intentionally native anchors; no remaining source anchor points to an internal Next.js page. Same-site short-URL and dynamic source/reference/fallback navigation use Next.js `Link`; the opening cancel action is a button.

The supplied source contains six `useEffect` calls across four components. The only synchronous state-propagation effect was in `PublicShortenerForm` and has been removed. The remaining effects synchronize with asynchronous external systems (timer/fetch/availability/launch callbacks); they do not synchronously copy props into React state. This source inspection is not a substitute for running the repository ESLint binary.

### Commands and results

Environment:

- System Node: `v22.16.0`; project requires `>=22.22.2`.
- Playwright-bundled Node: `v24.11.1`; Stylelint's locked engine requires `^22.22.2 || ^24.15.0 || >=26.0.0`.
- No compliant Node runtime was found.
- `node_modules` is not complete. An `npm ci --no-audit --fund=false --engine-strict=false --fetch-retries=0 --fetch-timeout=15000` attempt partially unpacked dependencies, then failed with `npm error Exit handler never called!`; the required project binaries (ESLint, Next, Playwright, Prettier and Stylelint) are unavailable.

The following commands are run after the source changes and are recorded with their actual results in the accompanying repair report. A blocked command is not represented as a passing check.

### Scope

No database SQL migration was added or changed. No production, GitHub, Vercel or Neon action was performed. Existing three-second auto-launch, clean homepage, Link Generator templates and generated-link workflow remain in place.

## Executed command results for final2 follow-up

| Command                                         | Exit | Result                                            |
| ----------------------------------------------- | ---: | ------------------------------------------------- |
| `npm run check:tokens`                          |    0 | PASS                                              |
| `npm run check:catalog-routes`                  |    0 | PASS — 9 assertions                               |
| `npm run check:sql-bind-types`                  |    0 | PASS — 163 files / 124 templates                  |
| `npm run check:contrast`                        |    0 | PASS                                              |
| `npm run check:device-research-safety`          |    0 | PASS                                              |
| `npm run test:device-research`                  |    0 | PASS — 27/27                                      |
| `node --check tests/support/local-postgres.mjs` |    0 | PASS                                              |
| TypeScript 5.8.3 syntax parse                   |    0 | PASS — 203 source files, 0 syntax errors          |
| `npm run lint`                                  |  127 | BLOCKED — `eslint: Permission denied`             |
| `npm run check`                                 |  127 | Stops at missing ESLint after earlier checks pass |
| `npm run test:unit`                             |    1 | BLOCKED — missing `@playwright/test/cli.js`       |
| `npm run test:local`                            |    1 | BLOCKED — missing `pg/index.js`                   |
| `npm run typecheck`                             |  127 | BLOCKED — `next: Permission denied`               |
| `npm run build`                                 |  127 | BLOCKED — `next: Permission denied`               |
| `npm run format:check`                          |  127 | BLOCKED — `prettier: Permission denied`           |
| `npm run stylelint`                             |  127 | BLOCKED — `stylelint: Permission denied`          |

The environment has Node 22.16.0 (project minimum 22.22.2) and bundled Node 24.11.1 (below Stylelint's Node 24 minimum 24.15.0). No compliant runtime was found. Registry DNS lookups returned no answers. `npm ci` was attempted under both Node 22.16.0 and bundled Node 24.11.1; both failed with `Exit handler never called!` and `EBADENGINE` warnings. DNS lookups for the npm registry and nodejs.org returned no answers. The incomplete dependency tree was removed before ZIP creation.

## Final3 typed-route follow-up

The previous navigation follow-up converted dynamic and external destinations to Next `Link`; the final3 typed-route audit established that this was too broad for `typedRoutes: true`. The implementation now follows the corrected owner rule: external and runtime/dynamic hrefs are native `<a>` elements, while internal static routes remain `Link`. The admin sidebar's fixed route table is constrained with Next's `Route` type. No unsafe `as Route` casts are used for dynamic destinations.

`npm run check:catalog-routes` now enforces the corrected policy across all 55 TSX source files and passes 17 assertions. It fails if a dynamic `href` expression is passed to `Link` (except the compile-time static typed admin route table), and verifies representative native anchors and static `Link` destinations.

Latest final3 verification under Node v24.11.1:

- PASS: `check:tokens`, `check:catalog-routes` (17 assertions), `check:sql-bind-types`, `check:contrast`, `check:device-research-safety`, `test:device-research` (27/27), TypeScript syntax parse (161 source TS/TSX files, no parse diagnostics).
- BLOCKED: `npm run check` stops at `eslint: Permission denied`; `npm run typecheck` and `npm run build` stop at `next: Permission denied`; `npm run test:unit` cannot find `node_modules/@playwright/test/cli.js`.
- `node_modules` is absent and npm cache is empty, so dependency-backed lint/typecheck/Playwright/build results are not claimed.

## Final4 typed-route and URLObject regression follow-up

- Device and record pagination now serialize `URLSearchParams` into string hrefs while retaining existing filter/query values; the dynamic pagination controls remain native `<a>` elements.
- Admin navigation now type-checks the full item shape (`Route`, `label`, and `LucideIcon`) and still renders `{label}`.
- `npm run check:catalog-routes`: PASS, 28 assertions across 55 TSX files.
- `npm run test:device-research`: PASS, 27/27.
- Global TypeScript parser: PASS, 163 TS/TSX files with zero syntax diagnostics.
- Full `npm run check`, official `npm run typecheck`, Playwright unit tests, PostgreSQL integration tests, and production build remain blocked by unavailable/inaccessible project dependencies. See `AUDIT_REPAIR_REPORT_2.7.0.md` for exact exit codes and errors. No full TypeScript or build pass is claimed.

## Final7 opening-notice and homepage API follow-up

- The opening notice now exposes `Cancel / Go back` as a link and stops the countdown synchronously before the local navigation. Existing workflow coverage expects the link role and verifies that cancellation creates no consent/collection calls.
- The homepage test now explicitly waits for the intentional `GET /api/link-templates` catalogue request, requires HTTP 200, and asserts that it is the only API request made merely by opening the homepage. This preserves database-published template filtering while preventing unrelated API calls from being silently accepted.
- PASS: design-token, catalog/navigation route, SQL bind-type, contrast, device-research safety checks; device-research tests 27/27; Node syntax checks for the local PostgreSQL helper and route-policy checker.
- The full Playwright workflow and dependency-backed lint/typecheck/build were not executable in this environment because project `node_modules` is absent. No full Playwright, TypeScript, lint, or build PASS is claimed.

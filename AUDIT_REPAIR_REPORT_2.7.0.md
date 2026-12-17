# Audit Repair Report — CPA Smartlink 2.7.0 final2

## Summary

This follow-up addresses the source-level causes present in the supplied `CPA-Smartlink-Device-Intelligence-2.7.0-final2.zip`:

1. The public shortener copied an incoming generated-link draft into local React state synchronously inside a `useEffect`. That effect has been removed. The workspace now increments a revision key from the user event handler, and the form initializes from the draft on mount. This avoids cascading state updates from an effect while preserving reset behavior, including when the same draft is selected again.
2. Same-site short-URL navigation and dynamic source/reference/fallback URL navigation now use Next.js `Link`. The opening-notice cancel action is now a button because it performs cancellation and a location replacement rather than ordinary navigation. Native anchors remain only for API downloads, email contact and the in-page skip link.
3. The local PostgreSQL integration test expected 15 migrations in two places. Both assertions now expect 16, matching the actual migrations `0001` through `0016`, including `0016_universal_link_destinations`.

No `eslint-disable`, rule suppression, `any` cast, test deletion, or assertion weakening was introduced.

## Files changed

- `src/components/public-link-workspace.tsx`
- `src/components/public-shortener-form.tsx`
- `src/components/opening-notice.tsx`
- `src/app/admin/(console)/smartlinks/page.tsx`
- `src/app/admin/(console)/catalog/[modelCode]/page.tsx`
- `src/app/admin/(console)/catalog/research/page.tsx`
- `src/components/external-app-launcher.tsx`
- `src/components/link-generator.tsx`
- `tests/support/local-postgres.mjs`
- `CHANGELOG_2.7.0.md`
- `TEST_REPORT_2.7.0.md`
- `AUDIT_REPAIR_REPORT_2.7.0.md`
- `SHA256SUMS.txt` (regenerated after the other changes)

## Link audit

The supplied archive originally contained 25 literal JSX-like `<a>` openings across all files: 23 in source and two documentation examples. After the repair, 17 remain: 15 source anchors and the two documentation examples. The remaining source anchors are only for API downloads, a `mailto:` contact, or the in-page `#main` skip link. These are not internal Next.js page navigation. Same-site short-URL links and dynamic source/reference/fallback URLs now use Next.js `Link`; the cancel action is a button.

The user-provided count of 168 `@next/next/no-html-link-for-pages` errors cannot be independently reproduced in this runtime because the ESLint dependencies are unavailable. Source inspection finds 23 JSX anchors in the original source, not 168; after this repair, no source anchor points to an internal Next.js page. The remaining native anchors are retained intentionally for API downloads, email, and fragment-navigation semantics.

## React Hooks audit

The synchronous `useEffect` state-copying block in `PublicShortenerForm` has been removed. Form state is initialized from the incoming draft on mount; `PublicLinkWorkspace` uses an event-driven revision key to remount the form when a new generated draft is selected. Remaining effects are asynchronous external-system synchronization (countdown timer, async availability lookup, async template catalogue fetch, and post-countdown app launch). No rule was disabled.

The user-provided count of 49 `react-hooks/set-state-in-effect` errors cannot be independently reproduced because ESLint and `eslint-plugin-react-hooks` are not installed in the available runtime. The source contains six `useEffect` calls across four components; the only synchronous prop-to-state synchronization effect was removed. Full lint verification remains outstanding.

## Migration-count verification

- SQL migration files found: 16.
- First assertion (fresh database after `applyMigrations`): changed 15 → 16.
- Second assertion (after migration rerun): changed 15 → 16.
- Both assertions remain strict `assert.equal` calls; no migration test was removed or weakened.

## Commands attempted and actual results

Runtime discovery:

- `node --version`: `v22.16.0` (below package requirement `>=22.22.2`).
- `/opt/pyvenv/lib/python3.13/site-packages/playwright/driver/node --version`: `v24.11.1` (below Stylelint's required `^24.15.0` for Node 24).
- No Node `>=22.22.2` executable was found under `/`.
- No complete project `node_modules` was present.

Dependency installation:

```sh
npm ci --no-audit --fund=false --engine-strict=false --fetch-retries=0 --fetch-timeout=15000
```

Result: exit code 1. npm reported `Exit handler never called!`; it emitted `EBADENGINE` warnings for Node 22.16.0 and the Stylelint 18 engine. The install left only a partial `node_modules`; the required project binaries were not installed.

The following checks were executed after the repair:

- `npm run check:tokens`
- `npm run check:catalog-routes`
- `npm run check:sql-bind-types`
- `npm run check:contrast`
- `npm run check:device-research-safety`
- `npm run test:device-research`
- JavaScript syntax check for `tests/support/local-postgres.mjs`
- TypeScript/TSX syntax parse using the globally available TypeScript compiler API
- `npm run lint`
- `npm run check`
- `npm run test:unit`
- `npm run typecheck`
- `npm run build`

A command blocked by missing dependencies or the runtime mismatch is explicitly reported as blocked, not passed. Full lint, Playwright, strict typecheck and production build require a compliant Node runtime and complete dependencies.

## Preservation

No homepage, Link Generator, three-second app-launch, allowlist, cancellation/collection, or database migration SQL source was removed or rewritten. The form reset and link navigation changes preserve the existing user-facing workflows. No deployment or production environment was touched.

### Executed verification results

| Command                                         | Exit | Result                                                                          |
| ----------------------------------------------- | ---: | ------------------------------------------------------------------------------- |
| `npm run check:tokens`                          |    0 | PASS — design-token audit                                                       |
| `npm run check:catalog-routes`                  |    0 | PASS — 9 assertions                                                             |
| `npm run check:sql-bind-types`                  |    0 | PASS — 163 source files / 124 parameterized templates                           |
| `npm run check:contrast`                        |    0 | PASS — all configured WCAG contrast pairs                                       |
| `npm run check:device-research-safety`          |    0 | PASS                                                                            |
| `npm run test:device-research`                  |    0 | PASS — 27 passed / 0 failed                                                     |
| `node --check tests/support/local-postgres.mjs` |    0 | PASS — JavaScript syntax                                                        |
| Global TypeScript 5.8.3 syntax parse            |    0 | PASS — 203 TS/JS source files, 0 syntax diagnostics                             |
| `npm run lint`                                  |  127 | BLOCKED — `eslint: Permission denied` (ESLint package not installed)            |
| `npm run check`                                 |  127 | Static checks and 27 tests above passed; stopped at `eslint: Permission denied` |
| `npm run test:unit`                             |    1 | BLOCKED — missing `node_modules/@playwright/test/cli.js`                        |
| `npm run test:local`                            |    1 | BLOCKED — missing `node_modules/pg/index.js`; PostgreSQL integration not run    |
| `npm run typecheck`                             |  127 | BLOCKED — `next: Permission denied`                                             |
| `npm run build`                                 |  127 | BLOCKED — `next: Permission denied`                                             |
| `npm run format:check`                          |  127 | BLOCKED — `prettier: Permission denied`                                         |
| `npm run stylelint`                             |  127 | BLOCKED — `stylelint: Permission denied`                                        |

Runtime and dependency recovery:

- `node --version`: `v22.16.0`.
- Bundled Playwright Node: `v24.11.1`.
- `find / -type f -name node -perm -111`: only Node 22.16.0 and the two same bundled Node 24.11.1 paths.
- `getent hosts registry.npmjs.org` and `getent hosts nodejs.org`: no DNS answers.
- `npm ci --no-audit --fund=false --engine-strict=false --fetch-retries=0 --fetch-timeout=15000`: exit 1, `npm error Exit handler never called!`; Node/Stylelint `EBADENGINE` warnings were emitted. npm left an incomplete `node_modules`, which was removed before packaging.

---

# Final3 follow-up — typed-route boundary correction

## Owner routing rule

The final3 audit clarified the required distinction:

- **Next.js `Link` is used for internal static routes.** Literal internal paths remain `Link` destinations and are checked by Next's generated `Route` type. The admin navigation path table is compile-time static and now declares `satisfies ReadonlyArray<{ path: Route }>` so its variable `href={path}` remains type-safe.
- **Native `<a>` is used for external and runtime/dynamic destinations.** This includes source URLs, fallback URLs, generated short URLs, model-code routes, record/device detail routes, and pagination URLs. These values are runtime data or computed destinations and are deliberately not passed to the typed `Link` API.
- No `as Route` casts were added to force dynamic values through Next's route type.
- No destination validation, URL generation, target, rel, or visible link action was removed.

## Source changes

- `src/components/external-app-launcher.tsx`: website fallback remains a native anchor.
- `src/components/link-generator.tsx`: external template source reference remains a native anchor.
- `src/components/public-shortener-form.tsx`: generated short URL remains a native anchor.
- `src/app/admin/(console)/catalog/[modelCode]/page.tsx`: external evidence/source URLs remain native anchors; static back navigation remains `Link`.
- `src/app/admin/(console)/catalog/research/page.tsx`: dynamic model-code destinations and external source URLs use native anchors; static catalog navigation remains `Link`.
- `src/app/admin/(console)/catalog/page.tsx`: model-code and pagination destinations use native anchors; static catalog/research routes remain `Link`.
- `src/app/admin/(console)/smartlinks/page.tsx`: dynamic short URL, filter-clear URL and query-specific records URL use native anchors; literal view tabs and reports route remain `Link`.
- `src/app/admin/(console)/page.tsx`, `src/app/admin/(console)/devices/[hash]/page.tsx`, `src/app/admin/(console)/devices/page.tsx`, `src/app/admin/(console)/records/page.tsx`, and `src/app/admin/(console)/records/[id]/page.tsx`: computed record/device detail and pagination destinations use native anchors; literal back/clear routes remain `Link`.
- `src/components/admin-nav.tsx`: fixed route table is explicitly checked against Next's `Route` type.
- `scripts/check-catalog-routes.mjs`: updated the regression check to enforce this boundary, scan every TSX source file for dynamic `Link` hrefs, require native anchors for the dynamic catalog/source/fallback examples, and require the static admin route table to be typed.

## Verification in this environment

Runtime used for the commands below: bundled Node `v24.11.1`. The project package engine (`>=22.22.2`) is satisfied. Project dependencies are not installed and the npm cache contains zero entries.

| Command                                | Exit | Result                                                                                                       |
| -------------------------------------- | ---: | ------------------------------------------------------------------------------------------------------------ |
| `npm run check:tokens`                 |    0 | PASS                                                                                                         |
| `npm run check:catalog-routes`         |    0 | PASS — 17 assertions; 55 TSX files scanned                                                                   |
| `npm run check:sql-bind-types`         |    0 | PASS — 163 source files / 124 parameterized templates                                                        |
| `npm run check:contrast`               |    0 | PASS — all configured contrast pairs                                                                         |
| `npm run check:device-research-safety` |    0 | PASS                                                                                                         |
| `npm run test:device-research`         |    0 | PASS — 27 passed / 0 failed                                                                                  |
| TypeScript 5.8.3 TS/TSX parser         |    0 | PASS — 161 `src` TS/TSX files, zero parse diagnostics                                                        |
| `npm run check`                        |  127 | Stops at `eslint: Permission denied` after all preceding checks, including 27/27 device-research tests, pass |
| `npm run typecheck`                    |  127 | BLOCKED — `next: Permission denied`; Next.js dependencies are unavailable                                    |
| `npm run test:unit`                    |    1 | BLOCKED — missing `node_modules/@playwright/test/cli.js`                                                     |
| `npm run build`                        |  127 | BLOCKED — `next: Permission denied`; no production build claimed                                             |

Dependency recovery:

- System Node is `v22.16.0`; bundled Playwright Node is `v24.11.1`.
- `npm cache ls` reports zero cached packages.
- `node_modules` is absent.
- The package registry is unavailable in this execution environment; dependency-backed lint, Next type generation, Playwright, and build cannot be completed here.

## Release statement

The reported TS2322 cases were addressed by keeping runtime/dynamic and external destinations as native anchors and retaining typed Next `Link` only for static internal routes. Static route-policy checks and TS/TSX syntax parsing pass. The official dependency-backed TypeScript typecheck is **not verified** in this environment, so this report does not claim a full typecheck or production build pass.

# Final4 follow-up — TS2322 pagination hrefs and TS2353 admin-nav item type

## Root causes and fixes

1. `src/app/admin/(console)/devices/page.tsx`: `pageHref()` returned a Next.js `UrlObject`, but its callers render native `<a>` elements. The helper now returns a string URL using `new URLSearchParams(params)`, updates only the `page` key, and serializes `/admin/devices?...`. This preserves the existing query values and the dynamic pagination destination.
2. `src/app/admin/(console)/records/page.tsx`: the same `UrlObject`/native-anchor mismatch existed. The helper now returns `/admin/records?${p.toString()}` after updating only the `page` key. Dynamic pagination remains a native anchor.
3. `src/components/admin-nav.tsx`: the `satisfies` contract declared only `{ path: Route }`, making the existing `label` and `icon` fields excess properties. The contract now checks `{ path: Route; label: string; icon: LucideIcon }`. The `label` is retained and continues to render in the navigation; each static path remains checked against Next.js `Route`.
4. `scripts/check-catalog-routes.mjs`: added regression assertions for both pagination string serializers, native pagination anchors, and the full typed admin-nav item shape and label rendering.

No `any`, `@ts-ignore`, unsafe type casts, assertion weakening, test deletion, or lint suppression was used.

## Files changed in this follow-up

- `src/app/admin/(console)/devices/page.tsx`
- `src/app/admin/(console)/records/page.tsx`
- `src/components/admin-nav.tsx`
- `scripts/check-catalog-routes.mjs`
- `CHANGELOG_2.7.0.md`
- `TEST_REPORT_2.7.0.md`
- `AUDIT_REPAIR_REPORT_2.7.0.md`
- `SHA256SUMS.txt` (regenerated)

## Verification performed

| Command/check                                   | Result                                                                                                                                                        |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check:tokens`                          | PASS                                                                                                                                                          |
| `npm run check:catalog-routes`                  | PASS — 28 assertions; 55 TSX files scanned                                                                                                                    |
| `npm run check:sql-bind-types`                  | PASS — 163 files; 124 parameterized templates                                                                                                                 |
| `npm run check:contrast`                        | PASS — all configured contrast pairs                                                                                                                          |
| `npm run check:device-research-safety`          | PASS                                                                                                                                                          |
| `npm run test:device-research`                  | PASS — 27/27                                                                                                                                                  |
| `node --check scripts/check-catalog-routes.mjs` | PASS                                                                                                                                                          |
| Global TypeScript 5.8.3 syntax parse            | PASS — 163 TS/TSX files; zero parse diagnostics                                                                                                               |
| `npm run check`                                 | BLOCKED, exit 127 at `eslint: Permission denied`; preceding six configured audit/test stages passed                                                           |
| `npm run lint`                                  | BLOCKED, exit 127 — `eslint: Permission denied`                                                                                                               |
| `npm run typecheck`                             | BLOCKED, exit 127 — `next: Permission denied` before `tsc`                                                                                                    |
| Global `tsc --noEmit --pretty false`            | NOT A VALID PROJECT TYPECHECK; exit 2 because project dependencies/type declarations are absent (`next`, `react/jsx-runtime`, `@playwright/test`, Node types) |
| `npm run test:unit`                             | BLOCKED, exit 1 — missing `node_modules/@playwright/test/cli.js`                                                                                              |
| `npm run test:local`                            | BLOCKED, exit 1 — missing `pg` package                                                                                                                        |
| `npm run build`                                 | BLOCKED, exit 127 — `next: Permission denied`                                                                                                                 |
| `npm run format:check`                          | BLOCKED, exit 127 — `prettier: Permission denied`                                                                                                             |
| `npm run stylelint`                             | BLOCKED, exit 127 — `stylelint: Permission denied`                                                                                                            |

Environment:

- Node `v22.16.0`; npm `10.9.2`.
- Global TypeScript is `5.8.3`, while the project pins `5.9.3`.
- Project `node_modules` is absent; required Next.js, React, ESLint, Prettier, Stylelint, Playwright, and PostgreSQL packages are unavailable.

## Release statement

The reported source-level type mismatches have been corrected at their root causes: native-anchor pagination now receives string hrefs, and admin navigation labels/icons are represented in the typed route-table contract. The expanded route-policy regression check and all available offline checks pass. The dependency-backed TypeScript typecheck, ESLint, Playwright, formatter, Stylelint, and production build could not be executed successfully in this environment. **No TypeScript or production-build PASS is claimed.**

## Final7 — workflow 196 and homepage request audit

### Workflow 196: Cancel / Go back link

`src/components/opening-notice.tsx` previously rendered the cancellation control as a `<button>`, while the visitor workflow intentionally queries it as a link and expects navigation to the homepage. The control is now a typed Next.js `<Link href="/">` with the same accessible text and button styling. Its click handler sets the stopped flag synchronously and clears the pending observation reference before Next navigation; it does not send consent, collection, or click-record requests. The countdown's existing stopped guard prevents automatic continuation during cancellation.

### Workflow 591: `/api/link-templates`

The homepage request is intentional, not an accidental tracking or collection call. `src/components/link-generator.tsx` fetches `/api/link-templates` to obtain the IDs currently marked enabled and published in `smartlink_link_templates`. Removing the request or replacing the result with all local templates would bypass administrator publication controls. The existing behavior is therefore preserved. `tests/workflow.spec.ts` now waits for the exact GET response, requires status 200, and asserts that this is the sole API request caused by opening the homepage. Other unexpected homepage API requests still fail the test.

### Final7 files changed

- `src/components/opening-notice.tsx`
- `tests/workflow.spec.ts`
- `CHANGELOG_2.7.0.md`
- `TEST_REPORT_2.7.0.md`
- `AUDIT_REPAIR_REPORT_2.7.0.md`
- `SHA256SUMS.txt` (regenerated)

No collection behavior, published-template filtering, countdown timing, destination handling, or assertions were removed or weakened.

### Final7 verification performed

- `npm run check:tokens` — PASS.
- `npm run check:catalog-routes` — PASS, 28 assertions / 55 TSX files.
- `npm run check:sql-bind-types` — PASS, 163 files / 124 parameterized templates.
- `npm run check:contrast` — PASS.
- `npm run check:device-research-safety` — PASS.
- `npm run test:device-research` — PASS, 27/27.
- `node --check tests/support/local-postgres.mjs` — PASS.
- `node --check scripts/check-catalog-routes.mjs` — PASS.
- Full Playwright workflow, ESLint, project TypeScript typecheck, Prettier, Stylelint and production build were not run successfully because the extracted project has no `node_modules` and the environment cannot install the locked dependencies. No full Playwright, lint, TypeScript or build PASS is claimed.

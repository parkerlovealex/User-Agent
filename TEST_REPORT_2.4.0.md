# Test report — CPA Smartlink 2.4.0 final source package

## Stage C owner audit findings and source corrections

| Finding                                            | Source correction                                                                                                                                                                                                                         | Rerun status                                                             |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Bulk-import/lifecycle admin API tests returned 401 | The custom API request fixture is initialized from the authenticated browser context `storageState`; `authenticateAdmin()` verifies `ua_admin_session` and only falls back to login if absent; `newLink()` also authenticates defensively | Not rerun in this runtime                                                |
| QR SVG oversized-payload test                      | Encoder now reports the actual capacity for the selected correction level and matches the documented assertion                                                                                                                            | Direct helper assertion passed                                           |
| robots.txt parser test                             | Fixture now uses actual newline-separated directives                                                                                                                                                                                      | Direct parser assertions passed                                          |
| Two ESLint errors                                  | Consolidated the duplicate quarantine-route `@/lib/http` import and rewrote the raw apostrophe in deletion-request JSX; static scan found no duplicate imports, raw JSX quotes, obvious unused imports, explicit `any` or console calls   | Full ESLint executable unavailable; exact project lint rerun not claimed |

The Stage C audit reported **109 passed / 43 failed** (152 tests). The dominant 401 test setup issue and the named QR SVG and robots.txt failures have been addressed in source. Stage D adds seven tests for QR utilities, QR expiry, attribution/cancellation, public QR downloads and dashboard metrics. The expanded suite has not been rerun; no claim is made that all 43 prior failures are now green.

## Checks performed in this runtime

- ZIP extraction and integrity: Stage C input archive passed `ZipFile.testzip()`.
- TypeScript/TSX syntax transpilation: **154 files, zero syntax diagnostics** (transpile-only; not a project typecheck).
- Strict TypeScript compile of `qr.ts`, `qr-design.ts` and `qr-utilities.ts`: **PASS**.
- Direct Node assertions for QR matrices, SVG color/contrast validation, oversized payload errors, logo constraints, Wi-Fi/WEP, vCard, email, SMS, telephone payloads and QR expiry parsing: **PASS**.
- Direct robots.txt parser assertions for disallow, longest-match allow, wildcard and unmatched paths: **PASS**.
- `node scripts/check-design-tokens.mjs`: **PASS** (2 CSS files).
- `node scripts/check-contrast.mjs`: **PASS** (19/19 configured WCAG contrast pairs).
- `node --check scripts/migrate.mjs`: **PASS**.
- `node --check tests/support/local-postgres.mjs`: **PASS**.
- Static source scan: no raw quote characters in JSX text nodes, no obvious unused imports, no explicit `any` types and no console calls.
- Screenshot preview PNGs: created and inspected; they are illustrative static design previews, not running-app screenshots.

## Not run / not claimed

- Full `npm run lint` / `npm run check`: not run; project dependencies are absent and npm registry DNS returned `EAI_AGAIN`.
- Full strict project TypeScript typecheck: not run.
- Next production build for this exact final package: not run. The owner reported the Stage C build passed; that does not establish a Stage D build result.
- PostgreSQL 16 fresh install and populated 2.3.2 upgrade using migration 0010: not run; no PostgreSQL 16 service is available.
- Full Playwright logic/database/browser suite: not run. The known test source corrections are present, but the owner-reported 109/43 suite has not been rerun.
- Live SSRF/DNS rebinding penetration tests: not run; deterministic helper assertions are not a substitute for external penetration testing.
- Live TOTP authenticator app, physical-device UI review and Telegram delivery: not run.
- Live Next.js desktop and 360px screenshot capture: not run; included PNGs are explicitly static design previews.

## Environment

- Node available: `v22.16.0`.
- Required by package: Node `>=22.22.2`, npm `>=10.9.0`.
- npm registry resolution failed with `EAI_AGAIN`; no pinned dependencies could be installed.
- No PostgreSQL 16 service was available.

## Release qualification

This report records source-level and isolated helper verification only. Do not treat the package as production-ready until the pinned dependency-backed check/build, PostgreSQL migration, full Playwright suite, live security review and real application screenshot pass are completed and independently audited.

## Final audit follow-up — December 16, 2026

The owner reported a passing build, four ESLint errors, and setup login failures caused by HTTP 429, cascading into bulk-import 401s. The following source changes were made in response:

| Finding                                   | Correction                                                                                                                                                | Verification boundary                                                          |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Four lint errors                          | Replaced all four native QR/authenticator `<img>` elements with `next/image` components using local data URIs and `unoptimized`                           | Static scan confirms no native `<img>` remains; ESLint itself could not be run |
| Login setup receives 429 across test runs | Added a fresh UUID namespace to test-only administrator IP/account rate-limit keys                                                                        | Source inspection confirms production keys and limits are unchanged            |
| Throttling test contaminates later tests  | Added per-test cleanup of only current-run admin-login bucket hashes for the known test identities and IPs; current and prior 15-minute windows are reset | Requires the disposable PostgreSQL Playwright suite to verify end-to-end       |

The login limit remains **five attempts per 15 minutes for both IP and account buckets**. The dedicated database-backed throttling test still uses the same application endpoint and threshold; the test-only reset occurs between tests, not between attempts inside that test. Production does not receive the test-mode flags and retains its original bucket keys.

### Final verification status

- Four native image elements removed; local QR/authenticator previews remain local data-URI images and are not sent to an image optimizer.
- No native `<img>` tags remain under `src/`.
- No production threshold, migration, three-second notice or collection logic changed.
- Full `npm run lint` and Playwright database suite were not rerun: the runtime is Node `v22.16.0` (package requires `>=22.22.2`) and dependency installation could not complete because registry DNS resolution returned `EAI_AGAIN`.
- The owner's previously reported build PASS applies to the pre-final-audit source; a post-correction build is not claimed.
- The exact four ESLint diagnostic lines were not included in the audit message. The four native image elements were the four clear Next.js lint candidates corrected here; if the reported diagnostics were different, their exact output is needed to reconcile them.

## Final lint audit follow-up — December 16, 2026

The owner reported four ESLint errors: one internal-link rule finding, one render-purity finding, and two React Hooks rule findings around the Playwright request fixture. Source corrections:

| Finding                                                                                                     | Correction                                                                                                      | Verification status                                                      |
| ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `@next/next/no-html-link-for-pages` on `/admin/security`                                                    | Replaced the native internal `<a>` with the already-imported Next.js `Link` component                           | Source-level correction inspected; ESLint not executable in this runtime |
| `react-hooks/purity` for `Date.now()` during QR expiry render                                               | Query now returns `statement_timestamp()::text`; compare the stored QR expiry to that database timestamp        | Source-level correction inspected; ESLint not executable in this runtime |
| `react-hooks/rules-of-hooks` treating Playwright fixture continuation as React `use()` inside `try/finally` | Renamed fixture continuation parameter from `use` to `applyFixture`; fixture behavior and cleanup are unchanged | Source-level correction inspected; ESLint not executable in this runtime |
| `react-hooks/rules-of-hooks` treating Playwright fixture as a non-component hook caller                     | Same fixture callback rename removes the special React `use()` identifier; no hook is called from the fixture   | Source-level correction inspected; ESLint not executable in this runtime |

No lint suppression was introduced. The project ESLint command was not rerun because dependencies are absent in the working runtime and the configured Node engine floor (22.22.2) exceeds the available Node 22.16.0. Do not interpret the source correction as a verified full `npm run lint` PASS.

## Final stylelint and test-login audit follow-up — December 16, 2026

| Audit finding                                                                             | Source correction                                                                                                                                                                                     | Local verification                                                                                                               |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 33 Stylelint errors: `rule-empty-line-before` / `at-rule-empty-line-before`               | Formatted all appended 2.4.0 CSS blocks with standard blank-line separation; no rule suppression                                                                                                      | `tinycss2` AST scan: zero missing rule/at-rule separators across all three source CSS files                                      |
| `no-descending-specificity` between privacy paragraphs and lifecycle/QR result paragraphs | Lowered privacy section/paragraph selector specificity using `:where()` without changing matched elements                                                                                             | `cssselect2` specificity inspection: privacy selectors `(0,0,1)`; later `.revision-row p` and `.shortener-qr-result p` `(0,1,1)` |
| Setup login still returns 429                                                             | Added strict per-run UUID namespace helper used by both actual IP and account buckets; setup asserts exact namespace from the running server; current-run hashed buckets are reset before setup login | Source path and HMAC inputs inspected; focused regression tests added, not executed                                              |
| Namespace could silently fall back to production keys if run UUID missing                 | Test mode now fails closed unless a valid UUID is present                                                                                                                                             | Source inspection plus missing-UUID regression test added                                                                        |
| Test flags could accidentally be set for deployment                                       | Deployment environment checker rejects `SMARTLINK_TEST_MODE` and `SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN`                                                                                                | Source check only; deploy checker not executed                                                                                   |

### Test-login invariants

- Playwright generates a fresh `randomUUID()` on each run.
- Both local Next.js web servers receive `SMARTLINK_TEST_MODE=1` and that exact UUID through `webServer.env`.
- `adminLoginRateLimitNamespace()` validates the UUID and returns `playwright:<run-id>:`; `allowAdminLoginAttempt()` uses this namespace for both IP and account keys.
- The login endpoint returns the exact namespace prefix in a response header only in test mode; the setup test checks it against the Playwright process run UUID.
- Setup clears only the current run's hashed keys using the same test secret, key strings and 15-minute window-start calculation as the limiter.
- `tests/rate-limit.spec.ts` checks run-to-run isolation, unchanged production key names and fail-closed missing configuration.
- Production remains at five attempts per 15 minutes for both IP and account buckets. No bypass or threshold increase was added.

### Verification not performed

- Full `npm run stylelint` and `npm run check`.
- Full Playwright logic/setup/database suite, including actual setup login and rate-limit regression tests.
- Post-change Next production build.
- These commands require the project's pinned dependencies; this working runtime has no `node_modules`, no Stylelint binary and Node 22.16.0 (below the declared >=22.22.2 engine).

## Verification performed for the latest stylelint/login correction checkpoint

- TypeScript/TSX syntax transpilation: **158 files, zero syntax diagnostics** (transpile-only, not strict project typecheck).
- PostCSS parser: **all three CSS files parsed successfully**.
- CSS AST spacing scan (`tinycss2`): **zero** missing `rule-empty-line-before` and top-level `at-rule-empty-line-before` separators across `globals.css`, `admin-login.module.css` and `tokens.css`.
- Selector specificity inspection (`cssselect2`): privacy section and paragraph selectors are `(0,0,1)`; later `.revision-row p` and `.shortener-qr-result p` are `(0,1,1)`.
- Design-token script: **PASS**.
- Contrast audit: **19/19 PASS**.
- Deployment checker and migration runner syntax: **PASS**.
- Actual TypeScript `allowAdminLoginAttempt()` runtime assertion with a mock database client: **PASS**. Both IP and account buckets used the `playwright:<run-uuid>:` prefix and their HMACs matched the expected keys.
- Reset helper HMAC inputs were compared to the application's actual `hashRateLimitKey()` function: **PASS**.
- Production key preservation and fail-closed missing test UUID runtime assertions: **PASS**.
- The new setup test now asserts the exact namespace header returned by the running login endpoint, and resets only the current run's buckets before the first login. This Playwright HTTP setup test has **not** been executed in this runtime.

## Remaining unverified

- Full Stylelint CLI / `npm run stylelint` (Stylelint package is not installed; npm registry access unavailable).
- Full `npm run check`, strict TypeScript project typecheck, Next.js production build after these exact changes.
- Actual Playwright setup login HTTP 200 and full logic/database/browser suite.
- PostgreSQL 16 migration execution and live SSRF/TOTP/Telegram integrations.

The per-run namespace source and mock-database execution confirm the application limiter uses the test scope. They do not substitute for the outstanding end-to-end setup login test. Production remains five attempts per 15 minutes per IP/account; no production bypass or key change is introduced.

## Final TypeScript environment-type correction — December 16, 2026

- Fixed the reported TS2739 errors at `adminLoginRateLimitNamespace()` and `adminLoginRateLimitBucketKey()` by changing `AdminLoginRateLimitEnvironment` to `NodeJS.ProcessEnv & { SMARTLINK_TEST_MODE?: string; SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN?: string }`.
- Both test-only environment properties are explicitly optional, while the intersection preserves compatibility with `process.env` and its `NodeJS.ProcessEnv` index signature.
- Runtime behavior is unchanged: test mode still requires a valid run UUID and fails closed if it is absent; production still uses the original unprefixed keys.
- Strict TypeScript check of the complete `src/lib/rate-limit.ts` file passed using local dependency type stubs. This specifically verifies the two default `process.env` arguments that previously raised TS2739.
- No CSS, rate-limit thresholds, migrations, production configuration, or three-second notice behavior changed in this correction.

## Final TS2345 environment argument compatibility correction — December 16, 2026

- Replaced the intersection-only `AdminLoginRateLimitEnvironment` with a union of `NodeJS.ProcessEnv` and a plain object containing the two optional test-only properties.
- This accepts direct object literals in `tests/rate-limit.spec.ts` and `process.env` as the default or an explicitly supplied argument.
- Strict TypeScript check passed for the actual `src/lib/rate-limit.ts` and `tests/rate-limit.spec.ts` together (using local type stubs only for external dependencies).
- No runtime logic changed: the test namespace still requires a valid UUID, production keys remain unprefixed, and the five-attempt/15-minute IP and account limits remain unchanged.
- No migrations, production settings, or three-second notice behavior changed.

## Final Stylelint specificity and shared Playwright namespace correction — December 16, 2026

### Stylelint

- Moved the two intentionally low-specificity privacy-page rules (`:where(.privacy-page) section` and `:where(.public-page .privacy-page section) p`) ahead of component selectors that target the same element types. Their declarations and match scope are unchanged.
- Scoped the revision-row content rule through its existing `.revision-list` parent (`.revision-list .revision-row > div`), bringing its specificity to `(0,2,1)`, equal to the earlier component div selectors that triggered the reported descending-specificity finding.
- No Stylelint rules were disabled and no suppression comments were added.

### One shared test-run namespace

- Added `scripts/run-playwright.mjs`. It generates one UUID in the parent process and passes it to the Playwright CLI process as `SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN`, together with `SMARTLINK_TEST_MODE=1`.
- `test:e2e` and `test:unit` now use this runner. The Playwright config no longer generates a second UUID; it validates and consumes the inherited run ID and passes that exact value to both Next.js webServer processes.
- The setup test reads the same inherited environment variable, checks that the server response header contains the same namespace, and resets only that run's hashed test buckets.
- The disposable PostgreSQL test harness also generates one UUID before spawning Playwright and passes it to the CLI child, so `npm run test:local` uses the same namespace for the test worker and both app servers.
- A runner smoke test with a temporary Playwright CLI stub confirmed the child receives `SMARTLINK_TEST_MODE=1` and one valid UUID. Source inspection confirms the config forwards that exact value to both webServer entries and setup compares the same inherited value.

### Security invariants

- Production rate-limit keys and thresholds are unchanged: five attempts per 15 minutes for both IP and account.
- No production bypass, migration change, or three-second notice change.
- Direct Playwright CLI invocation without a run UUID now fails early with instructions to use the supported npm test commands, preventing silent namespace divergence.

#### Log markers for the next local rerun

- `[smartlink-test-postgres-error]` — authoritative PostgreSQL `sqlstate`, constraint metadata, failing transaction query index, and SQL text (bound values excluded).
- `[smartlink-test-api-error]` — nested Neon/PostgreSQL error objects and SQLSTATE from route catch paths.
- `[smartlink-test-browser-api-failure]` — browser API 403/5xx status and response body.
- `[smartlink-test-origin-rejected]` — request Origin versus expected origin and Fetch Metadata.
- `[smartlink-test-postgres-transport-rejected]` — test transport 403 reason without exposing connection credentials.

## Verification boundary

- CSS AST parse and spacing checks pass; selector ordering/specificity for the three reported areas was inspected.
- Shared runner smoke test passes; Playwright config and local PostgreSQL harness syntax checks pass.
- Full Stylelint CLI, full Playwright database/browser suite, strict project typecheck, and post-change production build were not run in this dependency-free working runtime.

## Final no-descending-specificity and single Playwright namespace correction — December 16, 2026

### CSS specificity

- Moved the two low-specificity privacy page rules to the start of `globals.css`, immediately after the global margin reset. Their selectors remain `:where(.privacy-page) section` and `:where(.public-page .privacy-page section) p`, with the same declarations and matching scope. They now precede the later `.detail-grid section` and `.opening-panel > p` component rules rather than appearing after higher-specificity selectors.
- Updated the revision content selector to `.revision-list .revision-row > div`. The DOM confirms `.revision-row` is a child of `.revision-list`; this keeps the same matched content and raises specificity to `(0,2,1)`, equal to the earlier component `div` selectors that caused the reported descending-specificity error.
- No stylelint suppression or rule configuration changes.

### Shared test namespace

- Added `scripts/run-playwright.mjs` as the parent process for `test:e2e` and `test:unit`. It creates one UUID and five test secrets before launching the Playwright CLI; the CLI, test workers, and app servers inherit those exact values.
- The Playwright config no longer creates a second UUID. It validates the inherited `SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN` and passes that exact value to both Next.js webServer processes.
- The setup test reads the same inherited value and compares it to the namespace header returned by the login endpoint.
- The disposable PostgreSQL harness now creates one UUID and the same test-secret set before spawning Playwright directly. It passes those values in the child environment, so `npm run test:local` follows the same single-namespace contract.
- The wrapper smoke test confirmed a single valid UUID and all five test secrets reach the Playwright CLI child. Syntax checks passed for the wrapper, local PostgreSQL harness, migration script, and deployment checker.

### Security invariants

- The production IP and account limits remain five attempts per 15 minutes; production bucket keys remain unprefixed.
- No test bypass, migration change, production configuration change, or three-second notice change.
- Direct Playwright CLI execution without a pre-established UUID now fails early with instructions to use the supported npm scripts, preventing the server/test namespace mismatch.

### Verification boundary

- CSS parsing: all three CSS files parsed; CSS blank-line AST scan found zero spacing violations. Specificity and source order for the three reported rules were inspected.
- Shared runner smoke test: PASS; the child received `SMARTLINK_TEST_MODE=1`, one valid UUID, and all five test secrets.
- JavaScript syntax checks: PASS. TypeScript syntax transpilation and complete Playwright/Stylelint runs were not rerun here because project dependencies are absent. Full Stylelint CLI, Playwright database/browser suite, strict project typecheck, and post-change production build remain unverified.

## Final audit follow-up: CSS cascade ordering and shared test-run UUID — December 16, 2026

- The privacy page section and paragraph rules were moved immediately after the global margin reset. They retain their original low-specificity `:where()` selectors and declarations, but now precede later `.detail-grid section`, `.opening-panel > p`, and other component rules. This addresses the reported descending-specificity order without increasing specificity or changing their match scope.
- The revision content rule now uses `.revision-list .revision-row > div`. The component markup confirms `.revision-row` is nested under `.revision-list`; selector specificity is `(0,2,1)`, equal to the earlier component `div` selectors implicated in the report.
- Added `scripts/run-playwright.mjs`: the parent runner creates one UUID and all five test secrets, then exports them before launching the Playwright CLI. `test:e2e` and `test:unit` use this runner.
- The Playwright config now requires and consumes the inherited UUID; it no longer creates a second UUID. Both Next.js webServer processes receive that exact value, while Playwright workers inherit it from their parent CLI process. The setup test compares the server response header to the same inherited environment value.
- `npm run test:local` also creates one UUID and the five test secrets before spawning Playwright, passing them to the child environment. This avoids the separate local-database path bypassing the shared runner.
- A smoke test using a temporary CLI stub verified the runner passes one valid UUID, test mode, and all five test secrets to the child process. JavaScript syntax, package JSON, TypeScript syntax, CSS parsing, CSS spacing, design-token, and contrast checks passed.
- Full Stylelint CLI, Playwright database/browser tests, strict project typecheck, and post-change production build were not executed in this dependency-free runtime. No Stylelint suppression was added.
- Production rate limits remain five attempts per 15 minutes per IP/account; production bucket keys are unchanged. No production change, migration change, or three-second notice change.

## December 16 owner audit — bulk, lifecycle and security failures

### Owner-reported baseline

- `npm run check`: PASS.
- Production build: PASS.
- Playwright: 131 passed / 59 failed.
- Reported failures include bulk-import expected HTTP 201 but received 400, lifecycle/security-database failures, and unexpected 403/503 responses.
- The supplied audit summary did not include the exact failing test names, response bodies, PostgreSQL SQLSTATE/constraint details, or test command. No original Playwright report or server log was present in the release ZIP or the available Library search results.

### Corrections in this package

- Fixed MFA recovery-code verification and recovery-code consumption to accept the exact generated `XXXX-XXXX-XXXX` format. The old pattern expected a different grouping and rejected generated recovery codes. Added a test assertion for the generated format; the existing test still checks successful one-time use and rejects reuse.
- Reworked bulk-job idempotency creation into one PostgreSQL statement using `INSERT ... ON CONFLICT ... DO UPDATE ... RETURNING`. Identical concurrent submissions return the same job (201 for creator, 200 for replay); a reused key with a different payload returns 409. Job rows and audit events are inserted only for the creator, in the same statement.
- Introduced typed bulk validation/conflict errors. Validation remains 400, idempotency conflict is 409, and unexpected database/worker errors are logged in test mode and returned as 503 rather than being misreported as client validation errors.
- Added test assertions that include actual response bodies for bulk-import, lifecycle and security API status failures. Bulk worker assertions include the full returned job state/error message.
- Added test-only server diagnostics for database errors, including SQLSTATE, message, constraint, schema/table/column and hint fields. Added test-only origin-rejection diagnostics containing request URL, host, Origin, computed expected Origin, Fetch Metadata and forwarded protocol. These diagnostics are disabled outside `SMARTLINK_TEST_MODE=1`.
- Added structured test-mode error logging to bulk, lifecycle, security, session, audit and deletion-request API catch paths. Public responses remain generic for infrastructure errors; no database detail is exposed to clients.
- Security/MFA expected validation failures remain 400. Unexpected MFA database/configuration failures now return 503 instead of being incorrectly classified as invalid user input.

### Verification boundary

- Source syntax checks and TypeScript/TSX syntax transpilation are run after these changes.
- The full `npm run check`, production build, Playwright/PostgreSQL suite, and Stylelint were not run after this patch. This runtime has Node 22.16.0 while the package requires Node >=22.22.2; dependencies are not installed and npm registry DNS is unavailable. PostgreSQL client/server binaries are not available here.
- Therefore this package is a corrected diagnostic candidate, not a claim that all 59 failures have been eliminated. The added response-body assertions and test-only server diagnostics are intended to capture the exact remaining API and SQL failure causes on the supported test runtime.
- No production deployment, production database access, GitHub/Vercel changes, migration change, paid service, or three-second notice change was made.

### Static verification performed after this patch

- JavaScript syntax: 7/7 `.mjs` files passed `node --check`.
- TypeScript/TSX syntax transpilation: 159 files, zero syntax diagnostics (this is not a strict semantic typecheck).
- `package.json`: valid JSON.
- CSS parsing: all 3 CSS files parsed without syntax errors.
- Design-token check: PASS.
- Configured contrast check: PASS.
- Recovery-code format assertions: generated `XXXX-XXXX-XXXX` examples match; ungrouped and malformed lengths reject.
- Full build, strict typecheck, Stylelint CLI, PostgreSQL migration tests, and Playwright suite remain unrun after this patch.

# 2.4.0 lifecycle, QR and workflow audit follow-up

## Latest owner-reported result — December 16, 2026

- `npm run check`: PASS.
- Production build: PASS.
- Playwright: **150 passed / 42 failed**, improved from **131 passed / 59 failed**.
- Remaining reported issues: lifecycle save returns `503 Could not save lifecycle settings`; QR workflow and browser workflow failures; additional 403/503 responses.
- No new Playwright output, server stderr, API response bodies, or PostgreSQL SQLSTATE/constraint log was supplied or found in the conversation/library artifacts. The exact SQLSTATE is therefore not yet established; it must not be guessed.

## Changes in this candidate

### Lifecycle / PostgreSQL diagnostics

- The lifecycle save route already used a test-only diagnostic hook; the logger now unwraps nested Neon errors, `cause`, `originalError`, and `AggregateError.errors`, retaining PostgreSQL SQLSTATE (`code`), severity, message, detail, hint, constraint, schema/table/column, position, routine, and SQL text when available.
- The local disposable PostgreSQL HTTP transport now logs the **actual PostgreSQL error** before converting it to the Neon-compatible HTTP response. It includes SQLSTATE, constraint metadata, the failing batch query index, and SQL text, but never logs bound parameter values.
- Test transport 403 rejections now log the non-secret connection host/path and expected host/path, making a proxy/auth mismatch distinguishable from a PostgreSQL SQL error.
- Lifecycle and bulk-lifecycle transactions explicitly request `READ COMMITTED` and `readOnly: false`. This makes the intended write transaction contract explicit; it is not represented as the confirmed cause of the reported 503.

### QR workflow

- QR design rendering/validation failures remain HTTP 400.
- QR database lookup/save failures now log SQLSTATE and return HTTP 503 instead of being incorrectly classified as HTTP 400 with a database error message.
- Admin and public QR event endpoints now log database failures.
- QR-attribution failures during successful collection/continuation are logged in test mode but remain non-fatal to the user's completed redirect.

### Collection / browser workflow / 403-503

- Collection, consent, and continuation API catch paths now emit test-only structured diagnostics.
- Additional test-only SQLSTATE diagnostics cover public shortener creation/availability/reporting, password verification, admin settings/reports/export, bulk retry/cancel/failed-row export, device deletion, and the remote-security rate-limit database path.
- Browser workflow tests capture the response body for API 403/5xx responses and log failed API network requests.
- QR workflow and lifecycle API status assertions include response bodies when the expected status differs.
- Existing same-origin protections remain strict. No CSRF bypass or relaxed origin acceptance was added.

## Verification boundary

- Static syntax and repository checks are run after the patch.
- The latest owner-reported `check PASS` and `build PASS` apply to the prior candidate, not this patched candidate.
- The full Playwright/PostgreSQL suite was not rerun here: this runtime has Node 22.16.0 while the package requires Node >=22.22.2; project dependencies are not installed, PostgreSQL binaries are unavailable, and no test database connection is present.
- Therefore the SQLSTATE instrumentation is ready to capture the exact failing statement on the next supported local audit, but the actual SQLSTATE and final lifecycle/QR/workflow pass count remain unverified. No database schema change or speculative SQL constraint alteration was made.

## Preserved constraints

- Version remains 2.4.0; migration 0010 is retained and no migration 0011 is added.
- The three-second notice behavior and its privacy/consent sequence are unchanged.
- No production database, deployment, GitHub, Vercel, or paid-service changes.

## PostgreSQL parameter-type audit correction — December 16, 2026

### Owner-reported audit baseline

- Owner reported `npm run check`: PASS and production build: PASS on the prior candidate.
- Playwright: **130 passed / 62 failed**.
- Root cause supplied by owner: PostgreSQL SQLSTATE `42P08` (`inconsistent types deduced for parameter`) in folder creation:
  `INSERT INTO smartlink_folders(name,created_by) SELECT $1,$2 WHERE $1::text IS NOT NULL ...`
  The same bind was constrained to `text` by the predicate and to `varchar` by the target `name` column.

### Root-cause fixes

1. **Lifecycle folder creation:** both the single-link lifecycle save and bulk lifecycle folder-creation statements now use `SELECT $1::varchar,$2::text` and `WHERE $1::varchar IS NOT NULL`.
2. **Folder lookup consistency:** lifecycle save and bulk lifecycle folder lookup predicates explicitly cast the folder-name binds to `varchar`, matching `smartlink_folders.name`.
3. **Second conflicting bind discovered in the repository-wide scan:** destination rollback used `$2::bigint` to select the revision and `$2::text` to build the history reason. The reason now uses `($2::bigint)::text`, so the bind itself has only one inferred type.
4. **Regression coverage:** the lifecycle database test already exercises folder creation and destination rollback; it now additionally asserts that bulk folder creation assigns the new folder to both selected links.
5. **Permanent guard:** added `scripts/check-sql-bind-types.mjs` and wired `npm run check:sql-bind-types` into `npm run check`. It scans source SQL templates for conflicting explicit casts, and enforces consistent casts in both folder INSERTs, both folder lookups, and the rollback revision query.

### Repository-wide SQL review

- Scanned **139 source files** and **70 parameterized SQL templates**.
- The explicit-cast scan found one additional conflicting bind: rollback revision `$2` (`bigint` versus `text`); fixed as above.
- The INSERT-plus-text-cast review found the two folder INSERTs where a bind was inferred as text but inserted into a varchar target; both fixed.
- Remaining reviewed cases use the same parameter type or compare text-typed binds against text columns / expressions; no additional mixed explicit parameter casts were found by the static scan.
- Current guard result: **PASS**, 139 source files / 70 parameterized templates / 2 folder INSERTs checked.

### Verification boundary

- JavaScript syntax check: all 8 `.mjs` files pass `node --check`.
- TypeScript/TSX syntax transpilation: 159 files, zero syntax diagnostics.
- SQL bind-type guard: PASS.
- Design-token check: PASS.
- Contrast check: PASS.
- Full `npm run check`, production build, and Playwright/PostgreSQL suite were not rerun in this environment. This runtime has Node 22.16.0 while the project requires Node >=22.22.2; project dependencies are not installed and a PostgreSQL test runtime is unavailable. The owner-reported 130/62 result remains the last full-suite result; no new test pass count is claimed.
- The folder/lifecycle/rollback integration tests are present, and the bulk-folder assignment assertion was strengthened, but database execution is still required for final confirmation.

### Preserved constraints

- Version remains 2.4.0; migration 0010 is unchanged and no migration 0011 was added.
- The three-second notice source is byte-identical to the preceding candidate.
- No production database, deployment, GitHub, Vercel, or paid-service changes.

## December 16 audit — SQLSTATE 42P18 bind typing correction

### Owner-reported baseline

- `npm run check`: PASS.
- Production build: PASS.
- Playwright: **133 passed / 59 failed**.
- Remaining failures concentrated in QR workflow (28), workflow (28), lifecycle (1), and security database (2).
- The reported PostgreSQL diagnostics were SQLSTATE **42P18** (`could not determine data type of parameter $1/$3`, four occurrences). The supplied summary did not include the exact four SQL statements, so this correction addresses every ambiguous positional bind and polymorphic JSON argument in the QR, collection, lifecycle, and security paths rather than guessing which four callsites triggered it.

### Corrections in this candidate

- Collection/consent:
  - Explicitly typed every positional bind in `recordChoice`, `recordRejection`, `recordServerOnlyClick`, and `saveClick`.
  - Rate-limit bucket hashes use `char(64)`; UUIDs, revision integers, timestamps, JSONB, inet, fingerprint text/version, and trust fields now have explicit matching types.
  - Active-policy, fallback, QR-attribution and request-rate-limit keys are explicitly typed.
- QR / shortener workflow:
  - Explicit types added to public/admin QR event format and slug binds.
  - Explicit types added to standard Smartlink creation, public shortlink creation, alias lookup, shortlink password lookup, and abuse-report binds.
  - QR design lookup/save retain UUID/JSONB casts.
- Lifecycle:
  - Explicit casts added to all positional parameters for lifecycle save, folders/tags, event/audit writes, rollback, archive/recycle/favorite/pin, permanent deletion, duplicate, bulk edits and revisions.
- Security:
  - Explicit types added to quarantine IDs/actors, security-check classifications/providers/explanations, domain mutations, deletion-request IDs/actors/record UUID arrays, MFA/session token/email/hash parameters, audit filters and security event values.
  - Polymorphic `jsonb_build_object` values now have explicit `text`, `boolean`, `uuid`, integer or bigint types as appropriate.
- Regression prevention:
  - Expanded `scripts/check-sql-bind-types.mjs`, which runs as part of `npm run check`, to reject any uncast positional bind in the critical QR/collection/lifecycle/security files and any untyped bound argument passed to `jsonb_build_object`.
  - The SQL guard itself passes against the complete source tree: 139 source files and 78 parameterized templates.

### Verification after this patch

- SQL bind-type guard: PASS, including critical-path explicit-cast checks and polymorphic JSONB checks.
- JavaScript/MJS syntax: 8/8 files pass.
- TypeScript/TSX syntax transpilation: 159 files, zero syntax diagnostics (not a semantic typecheck).
- Design-token check: PASS.
- Configured contrast check: PASS.
- Full `npm run check`, production build, Stylelint, and Playwright/PostgreSQL suite were not rerun in this runtime. Node is 22.16.0 while the project requires >=22.22.2; project dependencies and a PostgreSQL test runtime are unavailable here. The reported 133/59 result is the previous candidate's result, not a post-fix result.

### Preserved constraints

- Version remains 2.4.0; migration 0010 retained; no migration 0011.
- Three-second opening notice source is unchanged.
- No production database, deployment, GitHub, Vercel or paid-service changes.

## December 16 owner audit — final three workflow/lifecycle corrections

### Owner-reported baseline

- `npm run check`: PASS.
- Production build: PASS.
- Playwright: **170 passed / 22 failed**.
- Remaining reported issues:
  1. Lifecycle revision history stored the reason in `actor_email` and actor email in `reason`.
  2. Smartlink workflow statistics omitted the `Cancelled 50.0%` rate text.
  3. Continue workflow test expected HTTP 302 from a bare opening token but received HTTP 403.

### Root causes and fixes

#### 1. Lifecycle revision actor/reason positional binding

- `updateLink()` supplied its parameter array as `[... reason, actorEmail]`, but the SQL selected `$6` into `actor_email` and `$7` into `reason`.
- Corrected the SQL to bind `$6::text` as `actor_email` and `$7::varchar(500)` as `reason`.
- Corrected the lifecycle-event audit actor to `$6::text`.
- Added a regression assertion for both `actor_email` and `reason` on the generated revision row.

#### 2. Missing cancellation percentage

- Smartlink cards previously showed the cancelled visit count only.
- Added `Cancelled <percentage>` using cumulative `cancelled_visits / notice_openings`, with retained-record fallback when no opening count exists.
- Preserved the cancelled visit count alongside the percentage. The existing workflow test asserts `Cancelled 50.0%`.

#### 3. Continue workflow 403

- `/api/continue` intentionally rejects a bare opening token with HTTP 403. A redirect requires an explicit `fallback=1` cancellation/fallback request or `noscript=1` no-script continuation.
- The failing test requested the bare URL but expected 302, so it did not exercise the supported fallback path.
- Corrected the test to assert that a bare request is rejected with 403, then request `fallback=1` and assert the expected 302 destination.
- No API bypass was introduced; the three-second notice behavior and fallback policy remain intact.

### Verification performed on this candidate

- Focused source assertions for all three corrections: PASS.
- JavaScript/MJS syntax: 8/8 files PASS.
- TypeScript/TSX syntax transpilation: 159 files, zero syntax diagnostics (not a semantic typecheck).
- `npm run check:sql-bind-types`: PASS (139 source files, 78 parameterized templates).
- `npm run check:tokens`: PASS.
- `npm run check:contrast`: PASS.
- Full `npm run check`, production build and Playwright/PostgreSQL tests were not rerun in this runtime. Node is 22.16.0 while the package requires >=22.22.2, and project dependencies/PostgreSQL test runtime are not installed here. The owner-reported 170/22 result is the previous candidate's result, not a post-fix result.

### Preserved constraints

- Version remains 2.4.0; migration 0010 retained; no migration 0011.
- Three-second opening notice source remains unchanged.
- No production database, deployment, GitHub, Vercel or paid-service changes.

## December 16 owner audit — paused collection, TOTP and disabled-link corrections

### Owner-reported pre-fix result

- `npm run check`: PASS.
- Production build: PASS.
- Playwright: **183 passed / 15 failed**.
- Remaining failures:
  1. Paused collection redirected to the destination instead of the configured declined fallback.
  2. TOTP Security Center database workflow.
  3. Disabled Smartlinks returned HTTP 200 instead of 404, including public/QR browser coverage.

### Corrections

#### 1. Paused collection fallback

- `src/components/smartlink-interstitial.tsx`: when global collection is paused, the interstitial now redirects to `link.fallback_url`, not `link.destination_url`.
- Public-shortener links continue to use their destination as fallback because their stored fallback is the destination. Admin-created links use the configured declined destination.
- Existing database regression checks the paused-collection redirect against the declined fallback.
- The three-second notice is not changed; paused collection still does not show or collect through the notice.

#### 2. TOTP enrollment and disable atomicity

- `src/lib/admin-mfa.ts`: replaced the multi-query transaction sequence with single-statement PostgreSQL CTE workflows.
- Enrollment atomically promotes the currently pending encrypted secret, clears previous recovery hashes, inserts the new ten recovery-code hashes, and writes the `mfa_enabled` audit event.
- Enrollment verifies that exactly ten recovery hashes and one audit event were committed before returning the one-time plaintext recovery codes.
- A superseded pending secret cannot be enabled because the update is guarded by the exact pending ciphertext read and verified.
- Disable atomically clears both secret fields and enabled state, removes all recovery codes, and writes the `mfa_disabled` audit event.
- Existing TOTP/recovery-code integration assertions are retained; the test now also asserts the durable disable audit record.
- The exact failing SQLSTATE/HTTP body from the 183/15 owner run was not supplied, so this environment cannot claim to have reproduced that specific failure. The replacement removes the fragile multi-statement completion path.

#### 3. Disabled Smartlink enforcement

- `updateAbuseReport()` now locks the report and linked Smartlink together, updates the linked Smartlink to `inactive`, and marks the report reviewed only when the disable mutation returns the linked Smartlink.
- The query returns the disabled Smartlink ID and audit count so the disable path is explicitly coupled rather than reporting success based only on the report row.
- Workflow and engine regressions now assert the database status is `inactive` before asserting the public URL returns HTTP 404.
- Public cross-browser QR regression now disables a public short URL and asserts HTTP 404 for both the plain short URL and `?qr=1`.
- `playwright.config.ts` now includes `public-cross-browser.spec.ts` in the browser projects so the test runs in Chromium-family, Firefox, WebKit, Android-emulated and iOS-emulated projects, subject to installed browser availability.

### Verification performed on this candidate

- SQL bind-type audit: PASS — 139 source files, 80 parameterized templates.
- Design token audit: PASS.
- WCAG contrast audit: PASS.
- TypeScript/TSX syntax transpilation: 158 files, zero syntax diagnostics.
- Full semantic `npm run check`, production build and PostgreSQL/Playwright tests were not rerun in this runtime. Node here is 22.16.0 while the package requires >=22.22.2; project dependencies and PostgreSQL are not installed. The owner-reported 183/15 result is the pre-fix result, not a post-fix result.

### Preserved constraints

- Version remains 2.4.0.
- Migration 0010 remains the final migration; no migration 0011.
- Three-second notice source is byte-identical to the previous candidate.
- No production database, GitHub, Vercel, deployment, DNS or paid-service changes.

## Latest owner audit correction — December 16, 2026

### Owner-reported pre-fix result

- Production build: PASS.
- Playwright: **192 passed / 15 failed**.
- `npm run check`: failed because `tests/workflow.spec.ts` did not match Prettier formatting.
- Workflow failure: abuse-report Disable Link showed the report as reviewed, but the linked Smartlink remained `active` instead of becoming `inactive`.

### Abuse-disable mutation correction

- Reworked `updateAbuseReport()` into an ordered, row-locked Neon transaction.
- The transaction first locks the abuse-report and linked Smartlink rows.
- For the `disable` action, it now updates `smartlinks.status='inactive'` in its own transaction statement and increments `link_revision` when transitioning from active.
- Only after that statement succeeds does the following statement mark the report reviewed and write `smartlink_disabled_for_abuse` to the admin audit log.
- The report update is conditional on the Smartlink being inactive, so the report cannot appear reviewed when the disable transition did not persist.
- `review` and `dismiss` actions retain their existing report-status/audit semantics.
- Existing workflow coverage verifies the persisted database status and HTTP 404 for both the canonical public short URL and legacy `/s/[slug]` URL.

### Formatting correction

- Reflowed `tests/workflow.spec.ts` to the repository's configured Prettier layout (`printWidth: 88`), including multiline test declarations, callback indentation, long locator assertions, and request objects.
- The Prettier CLI was not available in this workspace because project `node_modules` are absent; therefore a post-fix `prettier --check` result is not claimed.

### Verification performed on this correction candidate

- Design-token audit: PASS.
- SQL bind-type audit: PASS (139 source files, 83 parameterized templates).
- WCAG contrast audit: PASS.
- TypeScript syntax transpilation: 3 changed TS files, zero syntax diagnostics.
- Full production build and PostgreSQL/Playwright were not rerun in this runtime. The owner-reported 192/15 and build PASS are pre-fix results, not post-fix results.

### Preserved

- Version remains 2.4.0.
- Migration 0010 remains final; no migration 0011.
- Three-second notice source remains byte-identical to the previously delivered candidate.
- No production database, GitHub, Vercel, deployment, DNS, or paid-service changes.

## Final follow-up — atomic abuse-disable correction (December 16, 2026)

### Owner-reported candidate result

- `check`: PASS; production build: PASS.
- Playwright: **191 passed / 16 failed**.
- The remaining abuse-report Disable Link regression expected the linked Smartlink to be
  `inactive` but observed `active` across browser workflow coverage. The previously
  delivered multi-statement transaction patch did not resolve the defect.

### Superseding implementation

- Replaced the multi-query `sql.transaction()` path in `updateAbuseReport()` with one
  PostgreSQL statement for the `disable` action.
- A materialized, row-locked target CTE identifies and locks the report and linked
  Smartlink.
- The `disabled` data-modifying CTE changes the Smartlink to `inactive`, increments
  `link_revision` only when transitioning from `active`, and returns the changed link ID.
- The report can become `reviewed` only by joining that returned link ID. The audit CTE
  then writes `smartlink_disabled_for_abuse` from the reviewed report row. All three
  writes are part of the same atomic SQL statement; a failed disable cannot produce a
  reviewed report or a success response.
- `review` and `dismiss` retain their existing status/audit semantics, each in a single
  atomic SQL statement.

### Regression coverage

- Strengthened `tests/workflow.spec.ts` to assert the persisted Smartlink status is
  `inactive`, the report status is `reviewed`, exactly one abuse-disable audit event
  exists, and `link_revision` increments once.
- The same workflow continues to require HTTP 404 from both the canonical short URL and
  the legacy `/s/[slug]` URL after disable.

### Verification in this build environment

- Design-token audit: PASS.
- SQL bind-type audit: PASS (139 source files, 82 parameterized templates).
- WCAG contrast audit: PASS (all configured pairs).
- TypeScript/TSX syntax transpilation: PASS for both changed TypeScript files; zero syntax
  diagnostics.
- Full `npm run check`, production build, and PostgreSQL/Playwright suite were not run
  here: the available Node version is 22.16.0 (project requires >=22.22.2), project
  dependencies are not installed, and no local PostgreSQL server is available. The
  owner-reported 191/16 and prior build PASS are pre-fix results, not post-fix results.

### Preserved release constraints

- Version remains 2.4.0; migration `0010_advanced_link_platform.sql` remains final.
  No migration 0011 was added.
- The three-second notice implementation files and migration 0009 are unchanged.
- No production database, GitHub, Vercel, deployment, DNS, or paid-service changes.

## Final admin abuse-disable route correction — December 16, 2026

- Final16 owner audit evidence was `disable_audit_count=0`, report `pending`, and
  Smartlink `active`; the 192/15 result therefore showed no durable disable from the
  tested UI path. The new workflow assertion now fails immediately unless the exact
  dedicated POST request is observed and returns 204 before database-state checks.

- Traced the rendered `Disable link` button in `AbuseReportActions`: it previously
  posted `{ action: "disable" }` to the generic `PATCH /api/admin/reports/[id]`
  endpoint. The earlier database correction therefore did not prove that the real UI
  action was reaching a dedicated disable handler.
- The button now calls `POST /api/admin/reports/[id]/disable`; the dedicated handler
  authenticates the administrator and invokes the same atomic disable/report/audit
  mutation. The generic report PATCH now accepts only `review` and `dismiss`.
- All three report action buttons are explicitly `type="button"`. The shared mutation
  helper now sends same-origin credentials, disables cache, and rejects redirects so
  a login/page redirect cannot be mistaken for a successful API write.
- Workflow coverage captures and asserts the exact POST endpoint returns HTTP 204, then
  queries the exact report ID and asserts Smartlink `inactive`, report `reviewed`, one
  `smartlink_disabled_for_abuse` audit row, one revision increment, and HTTP 404 for
  both canonical and legacy short URLs.
- Static checks run in this workspace: design tokens PASS; SQL bind types PASS (140
  source files, 82 templates); configured WCAG contrast pairs PASS. Full lint, typecheck,
  production build, PostgreSQL, and Playwright were not rerun: project dependencies could
  not be installed because registry access returned `EAI_AGAIN`, and the available Node
  version is 22.16.0 while the project requires >=22.22.2.
- Version 2.4.0 and migration 0010 are unchanged. The three-second notice implementation
  is unchanged. No production, GitHub, Vercel, or database changes were made.

## Final follow-up — public shortener test rate-limit isolation (December 16, 2026)

- Owner-reported final17 baseline: `check` PASS, build PASS, **198 passed / 9 failed**.
- Root cause addressed: the create/availability/report buckets were shared across all
  browser projects using the same local test IP, so accumulated test requests exhausted
  production-shaped thresholds before the duplicate-alias and ready-state assertions.
- Added per-Playwright-run namespace and per-test cleanup for the three public shortener
  buckets. Production key names and thresholds are unchanged outside explicit test mode.
- Added unit tests for namespace isolation, production invariance, and invalid test-run
  UUID rejection. WebKit/Android ready-state checks remain unchanged and still require
  successful public short URL creation.
- Post-fix static checks: design tokens PASS; SQL bind types PASS (140 source files, 82
  parameterized templates); WCAG contrast PASS; changed `.mjs` syntax PASS; TypeScript
  syntax transpilation PASS for five changed TS files; runtime namespace assertions PASS.
- Full post-fix Playwright/build results are not claimed: Node 22.16.0 is below the
  required 22.22.2, project dependencies are absent, and no local disposable PostgreSQL
  instance is available.

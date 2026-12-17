# 3.0.1 current status

- Restored three-second automatic navigation, independently of consent/collection. Manual app/browser choices and Cancel remain. Native external protocols remain subject to browser/OS rules.
- No new migration or dependency changes; 3.0.0 final3 and previous fixes retained. See `TEST_REPORT_3.0.1.md` for actual verification.

---

# 3.0.0 historical status

- Implemented app/content link detection, canonical HTTPS storage, allowlisted Android routing, HTTPS-first iOS routing, safe short-link expansion and a three-choice visitor interstitial.
- Countdown is highlight-only; no auto-launch or timer navigation.
- WhatsApp label is now “WhatsApp share link”; legacy key compatibility is retained.
- TechAPI type fix and disabled-by-default source setting are preserved.
- Research limitations and interpretation are in `RESEARCH_FINDINGS_3.0.0.md`; verification details are in `TEST_REPORT_3.0.0.md`.

---

## Historical progress — CPA Smartlink 2.6.0

- **Package at that checkpoint:** 2.6.0 built from the owner-audited 2.5.0 final ZIP.
- **Scope at that checkpoint:** retain the 30-field catalog, consent and Stage 3 signal matching; keep Wikipedia; add official Wikidata exact-model research and a pilot-derived API-Anything-compatible GSMArena tier-1 adapter.
- **Migration at that checkpoint:** `0014_research_source_adapters.sql` and `0015_enable_gsmarena_candidate_source.sql` follow 0011–0013; all migrations are forward-only.
- **Source policy at that checkpoint:** per-host robots cache/check, fixed HTTPS host/path allowlist, DNS/public-IP validation and pinned redirects, 30/7-day cache, serial processing, per-source hourly/daily budgets, retry-after/cooldown, exact model match, candidate-grade only.
- **GSMArena at that checkpoint:** no slug guessing; only a Wikidata P4723 phone ID can create a `model-<id>` target. Exact model-code token must independently match GSMArena's `models` row. Ships enabled under owner approval; 15s interval, 4/hour, 8/day; robots denial/termination auto-blocks. Source date only from Last-Modified; source license not asserted.
- **Wikidata at that checkpoint:** official Query Service, exact P13351 model-number lookup; CC0 structured data; 10s interval, 10/hour, 30/day. Ambiguous items and unknown units remain empty.
- **Batch at that checkpoint:** maximum three model codes, serial, 42-second worker budget; remaining lookups defer safely.
- **Testing at that checkpoint:** adapter/core/robots unit tests and static audits were run in the authoring environment. Full build, PostgreSQL 16 and Playwright remained owner-environment verification because Node 22.16.0 was below the project requirement and dependencies were not installed.
- **Production at that checkpoint:** OFF. No GitHub, Vercel, Neon, DNS, credentials or live Smartlink changes.

## 2.6.0 implementation notes

- The API-Anything pilot text was supplied, but its original local HAR and `~/.api-anything/sites/gsmarena.json` were not. The package includes a reconstructed API-Anything-compatible operation spec matching the pilot's documented request and selector shape. The production worker executes that same recipe through the safe pinned fetcher; it does not install or shell out to `npx`.
- Wikipedia remains configured but is robots-gated. If its REST paths remain disallowed, the source is disabled without a bypass.
- No candidate is automatically promoted to verified catalog fields; Stage 3 signal matches do not prove physical device identity.

---

## Historical progress — CPA Smartlink 2.5.0 Stages 1–3

- **Current package:** 2.5.0 Stages 1–3 continuation built from the owner-audited Stage 1 fixed ZIP.
- **Release version:** 2.5.0 Stages 1–3.
- **Current stage:** Stage 1 owner-reported PASS; Stage 2 queue/cache/review infrastructure and Stage 3 hardware signal consistency/review implemented. Stage 2 source execution is paused by robots/licensing; full new build/PostgreSQL/Playwright audit required.
- **Migrations:** `0011_device_catalog.sql` and `0012_device_research_matching.sql`, forward-only after 0010.
- **Source status:** Wikipedia REST adapter is robots-blocked before data fetch; no active public research source is currently approved. Wikidata/GSMArena are not enabled. TechAPI is pending owner approval of CC BY-SA 4.0 share-alike terms.
- **Remaining:** A robots-allowed, license-compatible free source and dependency-backed 2.5.0 verification are not complete.
- **Baseline lineage:** completed 2.3.2 source and Stage A/B/C checkpoints. Historical migrations 0001–0010 are retained.
- **Production:** OFF. No production GitHub, Vercel, Neon, DNS, credential or live Smartlink changes.

## 2.5.0 Stages 1–3 continuation

- Stage 1 typed-route correction was owner-audited PASS for check/build/222 tests (owner handoff report).
- Stage 2 adds the MediaWiki REST candidate research worker, exact-code parsing, 30/7-day cache, robots/SSRF/rate controls, retries, source metadata and field-level admin review. The only configured source is currently blocked by robots; no research facts are fetched. Aggregated signal rows expire after 90 days.
- Stage 3 adds accepted-observation GPU/CPU/RAM/screen consistency comparisons, conflict flags and admin review; no auto-merge or catalog writes.
- Migration 0012 adds queue leases, source/cache/candidate/history/match tables and audit vocabulary.
- New core + robots-policy unit suite: 17/17 PASS, including current Wikipedia robots-block fixture; static research safety audit PASS.
- Research admin page's four NeonQueryPromise TS2352 casts removed; targeted strict type check passed with actual Neon query type contract. Full build, PostgreSQL and Playwright are pending because dependencies/runtime/database are unavailable here.
- No production or live source request.

## Stage A — link lifecycle

Implemented in the source: expiration/timezone, scheduled activation/deactivation, total/completed visit caps, password gate, single-use redemption, archive/recycle/restore/permanent delete, favourites, pinning, folders/tags, private notes, bulk edits, destination revisions and rollback. Stage A audit corrections include route action-union narrowing, Next Route redirect casts, scrypt callback typing and lifecycle test typing.

## Stage B — bulk imports and QR Studio

Implemented in the source: CSV/XLSX import, bounded import jobs, progress, retry, idempotency, cancellation, failed-row CSV export; QR encoding, customization, PNG/SVG/JPG/PDF exports and bounded ZIP export. Stage B audit fixes include a storageState-backed Playwright API request fixture, QR capacity error and robots.txt fixture corrections.

## Stage C — Link Tools and Security Center

Implemented in the source: URL expansion/redirect/broken-link/OG/SSL/safety tools with SSRF defenses; blocked/allowed domains, safety checks, quarantine, TOTP/recovery codes, session revocation, deletion workflow, audit search and optional Telegram notifications.

## Stage D — dashboard, QR utilities, analytics and final reports

- Added operational dashboard metrics.
- Added QR-only expiration in existing design JSON metadata; plain short URLs remain separate.
- Added aggregate QR completed-visit attribution after three-second notice completion and rate-limited admin/public QR download analytics.
- Added local Wi-Fi, vCard, email, SMS and telephone QR payload generation and local QR image decoding where Barcode Detection API is supported.
- Added dashboard and QR Studio static design-preview PNGs/HTML sources.
- Added dashboard, QR utility, QR expiration, QR attribution and cancellation tests.
- Final audit: replaced four native QR/authenticator image elements with unoptimized Next Image data-URI previews.
- Final audit: isolated test admin-login buckets with a fresh per-run UUID; the actual IP/account limiter uses the namespace helper, the login response reports the exact test-only scope, and setup asserts it. The setup test resets only the current run's test buckets before login.
- Added focused rate-limit regression tests for run isolation, unchanged production keys and fail-closed missing test UUIDs. The production limit remains five attempts per 15 minutes per IP/account.
- Fixed reported CSS stylelint spacing and descending-specificity issues. `tinycss2` spacing scan reports zero missing rule/at-rule separators; `cssselect2` confirms privacy selectors have lower specificity than the later component selectors.
- Added deployment guard rejecting test-only login-rate-limit flags outside local tests.
- Updated final reports and SHA256 manifest.

### Log markers for the next local rerun

- `[smartlink-test-postgres-error]` — authoritative PostgreSQL `sqlstate`, constraint metadata, failing transaction query index, and SQL text (bound values excluded).
- `[smartlink-test-api-error]` — nested Neon/PostgreSQL error objects and SQLSTATE from route catch paths.
- `[smartlink-test-browser-api-failure]` — browser API 403/5xx status and response body.
- `[smartlink-test-origin-rejected]` — request Origin versus expected origin and Fetch Metadata.
- `[smartlink-test-postgres-transport-rejected]` — test transport 403 reason without exposing connection credentials.

## Verification boundary

- 158 TypeScript/TSX files syntax-transpiled with zero diagnostics after the latest audit changes.
- Static lint-candidate scan: no native `<img>`, duplicate imports, explicit `any`, console calls, debugger statements, TODO/FIXME comments or raw JSX quote/entity characters remain.
- Strict TypeScript compile and direct runtime assertions passed for pure QR/QR-utility modules.
- Direct robots.txt parser assertions passed.
- Design-token checks and 19/19 contrast checks passed. PostCSS parsed all three CSS files; the CSS AST spacing scan found zero missing rule/at-rule separators.
- `node --check` passed for migration runner and local PostgreSQL support script.
- Owner's Stage C audit reported build PASS and 109 passed / 43 failed. Known 401 admin test setup, QR SVG error-message and robots fixture causes were corrected in source; database API tests now inherit the authenticated setup storageState. The full Playwright suite was not rerun here.
- Full ESLint/Stylelint, full project typecheck, post-final-correction Next build, PostgreSQL 16 migration execution, full Playwright rerun (including actual setup login) and live-app desktop/360px screenshots remain NOT VERIFIED because runtime Node is 22.16.0 (required >=22.22.2), project dependencies are absent, npm registry DNS returned EAI_AGAIN and PostgreSQL 16 was unavailable. The four native image lint candidates were replaced, but the exact ESLint diagnostics were not supplied and the ESLint executable could not be installed for a full rerun.
- Included screenshot PNGs are illustrative static design previews, not live-app screenshots.

See `COMPLETION_REPORT_2.4.0.md` and `TEST_REPORT_2.4.0.md` for qualifications.

**Await owner audit. Do not deploy or run production migrations.**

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

### Verification boundary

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

## Audit-correction package checkpoint — December 16, 2026

- Candidate package includes the bulk idempotency correction, MFA recovery-code format correction, test-only SQL/origin diagnostics, and response-body assertions in bulk/lifecycle/security tests.
- Static verification after these changes: JavaScript syntax 7/7; TypeScript/TSX syntax transpilation 159 files with zero diagnostics; package JSON valid; CSS syntax parse 3/3; design-token check PASS; configured contrast check PASS.
- Owner's last reported full run on the prior package: check PASS, build PASS, tests 131 passed / 59 failed.
- The 131/59 suite was not rerun after this patch. Full Playwright/PostgreSQL tests, strict TypeScript check, Stylelint, and production build remain unverified because this runtime has Node 22.16.0 (project minimum 22.22.2), no installed project dependencies, no PostgreSQL binaries, and no npm registry DNS access.
- This ZIP is a correction/diagnostic candidate for owner audit, not a claim that all 59 failures have been eliminated. Exact API bodies and SQLSTATE logs are now emitted by the targeted tests/server test-mode diagnostics.
- No production deployment, production database change, GitHub/Vercel change, migration change, paid service, or three-second notice change.

- Packaged candidate: `CPA-Smartlink-Device-Intelligence-2.4.0-bulk-lifecycle-security-audit-fix.zip`.
- Final archive size and SHA-256 are recorded in the delivery message and sidecar checksum file.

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

## Lifecycle / QR / workflow audit-correction checkpoint — December 16, 2026

- Latest owner-reported prior-candidate result: check PASS, build PASS, Playwright 150 passed / 42 failed (previously 131 passed / 59 failed).
- This candidate adds authoritative SQLSTATE and failing-query-index logging in the disposable PostgreSQL test transport, nested Neon/PostgreSQL error unwrapping, browser API 403/5xx response-body logging, and broader workflow/security/QR diagnostics.
- QR design DB failures are classified as 503, while invalid QR render/design input remains 400. QR attribution failures are logged but do not interrupt a successful redirect.
- Lifecycle/bulk lifecycle transactions explicitly use READ COMMITTED and read-write mode.
- The exact lifecycle SQLSTATE was not present in the owner-provided audit summary or available files. No SQLSTATE is claimed as found; the next local rerun will emit it.
- Static verification: 159 TypeScript/TSX files transpiled with zero syntax diagnostics; JavaScript/MJS syntax passed; package JSON valid; design-token and contrast checks passed.
- Full build, strict typecheck, Stylelint, and Playwright/PostgreSQL suite were not rerun in this environment (Node 22.16.0 vs project minimum 22.22.2; dependencies and PostgreSQL server unavailable).
- The three-second opening notice source and migration 0010 are byte-identical to the preceding candidate. No migration 0011, production/Neon/GitHub/Vercel change, or paid service.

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

# 2.5.0 Stage 1 — device catalog foundation

- Baseline: user-provided `CPA-Smartlink-Device-Intelligence-2.4.0-final18.zip`.
- Added migration 0011, `deep_ua_signals`, exact-UA model-code extraction, build/PDA/patch/SKU parsing, WebView/app/vendor token parsing and derived screen/DPI fields.
- Added model-code-keyed catalog with 27 data fields + three proof fields, field evidence metadata, completeness scoring, missing-field queue and retained-visit capture bindings.
- Added Admin Device Catalog with seven sections and per-section JSON/CSV exports.
- Catalog auto-upsert runs only after successful accepted collection and only for exact model-code tokens in the User-Agent. No historical catalog backfill.
- Unknown specifications remain empty; browser-derived CPU/RAM/GPU are candidates, screen/DPI are derived; suffix does not prove sales region.
- Three-second notice and all inherited 2.4.0 functionality are retained.
- Full required Node/PostgreSQL/build/Playwright verification remains pending in the authoring runtime. No production or deployment action.

## 2.5.0 owner audit repair — admin audit actions

- Added forward-only migration 0013 to restore the full cumulative `admin_audit_events.action` allowlist after the incomplete 0012 replacement.
- 29 allowed actions cover the complete 0002/0007/0010/0012 union, including MFA/session actions.
- Expanded the local PostgreSQL test to simulate the old 0012 state, apply 0013, accept all known actions and reject an unknown action.
- ZIP packaging is now flat: `package.json` is at archive root.
- PostgreSQL 16 integration execution remains an owner-side verification because this build environment has no local PostgreSQL server.

## Owner-audit correction — source seed consistency and GSMArena enablement

- The original source-list assertion included Wikidata but its expected array order did not match the SQL `ORDER BY source_key`. It now expects `gsmarena`, `wikidata_wdqs`, `wikipedia_en`, with all three enabled states and budgets asserted.
- Migration 0014 seeds GSMArena enabled=true; migration 0015 upgrades databases that already applied the earlier paused candidate and forces a fresh robots check.
- GSMArena remains 15s minimum / 4 per hour / 8 per day. Migration 0015 preserves any stricter existing administrator settings.
- Re-run: 26/26 focused tests and all static audits PASS. Full build, PostgreSQL integration and Playwright remain pending due missing project dependencies and local PostgreSQL in this environment.

## Second 2.6.0 owner-audit correction — runtime seed and test consistency

- Corrected the actual runtime registry in `src/lib/device-research.ts`: all three sources declare `source_key` plus `enabled: true`; runtime code uses `source.source_key` rather than the old `key` field.
- Strengthened the safety script to assert the runtime GSMArena/Wikidata/Wikipedia enabled declarations and enabled migration seeds.
- Expanded the PostgreSQL deep-equal expectation to include all three source rows and their hostnames, adapters, active states and rate budgets. Wikidata is explicitly asserted, not omitted.
- Re-run checks: research safety PASS; 26/26 focused tests PASS; tokens, typed routes, SQL bind audit, WCAG contrast, PostgreSQL harness syntax and TypeScript syntax PASS.
- Full Next build and PostgreSQL integration not run: Node 22.16.0, dependencies absent, PostgreSQL server unavailable. No production changes.

## Third 2.6.0 owner-audit correction — newline-tolerant test regex

- Root cause fixed: `scripts/check-device-research-safety.mjs` no longer assumes `source_key` and `enabled: true` share one line. All three runtime source regexes now accept arbitrary whitespace/newlines via `\s*`.
- Confirmed explicit multiline fixtures for GSMArena, Wikidata and Wikipedia.
- Research safety PASS; focused tests 26/26 PASS; design tokens, catalog routes, SQL bind audit, contrast, TypeScript syntax and PostgreSQL harness syntax PASS.
- `npm run format` was attempted before tests but Prettier is unavailable/denied in this environment; the changed files were manually formatted. Full `npm run check` stops at ESLint permission denied; build stops at Next permission denied. PostgreSQL integration/Playwright not run.

## 2.6.1 — homepage cleanup

- Removed owner-listed explanatory homepage text and redundant labels, including the intro hero, shortener explainer, inline agreement sentence, alias help paragraph, metadata label and opening-notice explainer.
- Preserved live User-Agent/IP values and copy actions, URL shortener form and availability logic, QR/result flow, header navigation and footer Privacy Policy link.
- Preserved actual three-second opening notice behavior. Layout now uses equal request cards and a centered 720px-max shortener form, stacking cleanly on mobile.
- Updated homepage E2E assertions; package and lockfile version 2.6.1. No database migration or production change.

### Historical 2.7.0 owner-rule update — superseded by 3.0.0 explicit visitor choices

- External notice now identifies the app/handler and displays the exact destination before the three-second countdown.
- When the countdown completes, the existing collection flow (if enabled) completes and the signed HTTPS landing automatically attempts the allowlisted URI/Android intent or explicitly templated HTTPS app link.
- The landing retains retry and an always-visible HTTPS website-fallback button for blocked/failed app launches.
- Cancel/close before countdown completion is local-only: no consent/collection request, visitor cookie, device probes or click record. Browser observations/cookie and notice-open counting are deferred until completion.

# Stage D — Stage C audit fixes and final feature checkpoint

## Stage C audit findings addressed in source

1. **Admin API tests returning 401:** `tests/helpers.ts` now exposes `authenticateAdmin()` which logs in through `/api/admin/login` and relies on the Playwright API request context cookie jar. Database-backed suites call it in `beforeEach`; `newLink()` also ensures authentication. This avoids assuming that browser `storageState` is automatically copied to the isolated API request fixture.
2. **QR SVG test:** oversized payload rejection now reports the maximum UTF-8 byte capacity for the selected correction level, matching the encoder contract and test assertion.
3. **robots.txt test:** fixture now joins actual lines with newline characters; the parser is verified against disallow, longest-match allow, wildcard and unmatched-path cases.
4. **Lint cleanup:** merged the duplicate `@/lib/http` import in the quarantine route and rewrote the raw apostrophe in the deletion-request JSX text. Static scans now find no duplicate imports, raw quote characters in JSX text, obvious unused imports, explicit `any` types or console calls.

## Stage D features

- Dashboard platform-operations metrics.
- QR expiration in existing design JSONB metadata, enforced only on QR-marked entry.
- QR completed-visit analytics after the notice flow completes; no event on cancel.
- Local Wi-Fi, vCard, email, SMS and telephone QR payload generators.
- Browser-local QR image decoding where Barcode Detection API is supported.
- Dashboard and QR Studio layout-preview images with editable HTML sources.
- Tests for QR payload generation, QR design expiration, QR attribution and dashboard metric rendering.

## Known limitations and verification boundary

- The `qr=1` marker is an aggregate attribution label, not proof of a physical camera scan.
- QR Reader support depends on the browser's Barcode Detection API. No third-party decoder or image upload is used.
- Dashboard screenshots are static illustrative design previews, not live Next.js screenshots. A live desktop and 360px browser screenshot pass remains pending.
- Full ESLint, full project typecheck, Next production build, PostgreSQL 16 migration and Playwright database/browser rerun could not be executed in this runtime because dependencies are not installed, npm registry DNS resolution failed, and runtime Node is 22.16.0 while the project requires >=22.22.2.
- No production changes were made.

## Final audit follow-up

- Replaced the four native QR/authenticator `<img>` previews with `next/image` using `unoptimized` data-URI sources, addressing the four `no-img-element` candidates without introducing remote image optimization or data upload.
- Added `SMARTLINK_TEST_MODE` plus a fresh UUID `SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN` to Playwright's local web-server environment. Only test mode adds the run UUID to administrator IP/account bucket keys.
- Added a helper-suite `beforeEach` cleanup that deletes only the current run's administrator-login bucket hashes for the known test identities and IPs. It clears the current and immediately previous 15-minute windows so the dedicated throttling test remains isolated while retaining the real five-attempt assertion.
- Production remains on the original `admin-ip:*` and `admin-account:*` keys with the unchanged limit of five attempts per 15 minutes. No bypass, threshold increase, public request header, or production flag was added.
- The exact four lint diagnostics were not included with the audit message. The four native image elements were the four obvious Next.js lint candidates and have been replaced. Full ESLint and DB-backed Playwright reruns remain unverified in this runtime because the pinned dependency install could not complete (registry DNS `EAI_AGAIN`) and the available Node version is below the declared engine floor.

## Final lint audit follow-up — December 16, 2026

- Internal Security Center Clear navigation now uses Next.js `Link` instead of a raw internal anchor.
- QR expiry render logic compares against a database-returned `statement_timestamp()` rather than calling `Date.now()` during render.
- Playwright fixture continuation argument renamed from `use` to `applyFixture`, so React Hooks lint rules do not mistake Playwright's fixture callback for React's special `use()` API.
- No rule suppressions or production behavior changes. Full ESLint rerun remains pending due the unavailable pinned dependency runtime.

## Latest stylelint and test-login audit — December 16, 2026

### Stylelint source fixes

- Added the required blank line before each subsequent 2.4.0 selector rule and before each top-level `@media` rule. First nested rules and selectors immediately following single-line section comments retain the standard exceptions.
- Reduced `.privacy-page section` and `.public-page .privacy-page section p` specificity with `:where()` while preserving the matching scope. Both privacy selectors now have `(0,0,1)` specificity; `.revision-row p` and `.shortener-qr-result p` remain `(0,1,1)`.
- PostCSS parses all three CSS files. A `tinycss2` rule-list scan reports zero missing `rule-empty-line-before` / top-level `at-rule-empty-line-before` separators. Full Stylelint CLI execution is unavailable in this runtime; no full Stylelint PASS is claimed.

### Test login namespace source fixes

- `adminLoginRateLimitNamespace()` validates the UUID and fails closed if `SMARTLINK_TEST_MODE=1` but the run UUID is absent/invalid.
- `adminLoginRateLimitBucketKey()` is used by the real login limiter for both IP and account buckets. A new focused test verifies different run UUIDs yield different bucket keys and production mode retains the original unprefixed keys.
- Playwright generates one fresh UUID and passes it to both local Next.js servers. The login route returns the exact test-only namespace prefix; `setup.spec.ts` asserts the live server returned the same prefix.
- Setup explicitly resets only current-run IP/account bucket hashes before its first login. The reset utility was extracted into `tests/support/admin-login-rate-limit.ts` so it can be called without registering Playwright hooks.
- Actual `allowAdminLoginAttempt()` was run with a mock database client: both generated HMAC bucket keys matched the expected per-run IP/account namespace. The reset helper's HMAC calculation matched the application's `hashRateLimitKey()` implementation.
- Production stays at five attempts per 15 minutes for both IP and account buckets. No bypass, threshold increase or production key change. Deployment checks reject test-only flags outside local tests.

### Verification boundary

- 158 TypeScript/TSX files transpile with zero syntax diagnostics.
- PostCSS CSS parse: PASS; CSS spacing AST scan: zero findings.
- Design-token checks: PASS; contrast: 19/19 PASS.
- Focused runtime namespace/HMAC assertions: PASS.
- Full Stylelint and Playwright setup/database tests (including actual HTTP 200 setup login) were not run here. The full Next build and strict project typecheck were also not rerun after these final changes.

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

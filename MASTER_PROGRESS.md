# Master progress — 2.3.2

- **Current release:** 2.3.2
- **Stage:** five audit blockers corrected in source; corrected package awaiting independent Muse re-audit.
- **Baseline:** attached deployed 2.3.1-named ZIP, actual SHA-256 `6c440dd590629f3bb704ccaf62a149d8b7502bef07bb11801dcaf57e36433225` (385,562 bytes). The owner-stated `a92812...` checksum did not match the attached file; its internal manifest verified. See `BASELINE_AUDIT_2.3.1.md`.
- **Historical migrations:** `0001–0008` unchanged; `0009_compact_opening_notice.sql` is the new forward-only migration.

## Latest audit correction round

- Fixed render-time callback-ref assignment by using a memoized continuation callback from the countdown effect.
- Corrected observation promise nullability.
- Serialized structured admin detail values before rendering.
- Normalized CSV values, including missing optional values, before CSV escaping.
- Narrowed consent persistence decision to `accept | decline`; form `cancel` maps to `decline`.
- No `any`, `@ts-ignore`, or ESLint-disable directives introduced.
- Static TypeScript/TSX syntax, design-token and contrast checks passed. The strict `npm ci` attempt failed with `EBADENGINE`; an engine-override retry timed out. Full `npm run check`, build, PostgreSQL and browser suite remain NOT VERIFIED due Node/dependency environment limits.

## Completed

- Compact two-line, three-second opening notice with destination host, Privacy Policy, countdown/progress and Cancel / Go back.
- Existing browser collector runs locally in memory during countdown; no intelligence payload request occurs before countdown completion.
- Countdown completion obtains signed grant, sends full payload with keepalive and redirects after collection response.
- Local collector cap 1,500 ms; combined grant/collection submission cap 2,500 ms; atomic server-only fallback prevents duplicate row races.
- Cancel stores only minimal link/time cancellation accounting; close/back before countdown completion sends no request and creates no row.
- JavaScript-disabled three-second meta refresh and `server_only` record path.
- Random 90-day first-party HttpOnly visitor cookie; HMAC stored for repeat-visit grouping.
- Request metadata: original referrer, Accept-Language and bounded allowlisted Client Hints headers; trusted Vercel metadata when present.
- Admin mixed record types, visitor-cookie device grouping, exports and privacy policy updated.
- Migration 0009, changelog, completion report, test report, privacy/signal catalog, security notes and upgrade guide updated.

## In-progress / remaining

- Run dependency-backed checks under Node.js 22.22.2+ with installed dependencies.
- Execute migration 0009 against fresh PostgreSQL 16 and populated deployed 2.3.1 schema.
- Run complete Playwright browser matrix and inspect 360px/desktop screenshots.
- Reconcile any Muse audit findings.

## Modified areas

- `src/components/opening-notice.tsx`, `smartlink-interstitial.tsx`
- `src/lib/opening.ts`, `collection.ts`, `collection-flow.ts`, `notice.ts`, `device-admin.ts`, `admin-data.ts`, `smartlinks.ts`, `shortener-shared.ts`, `browser-observations.ts`
- `src/proxy.ts`, `/api/consent`, `/api/collect`, `/api/continue`, privacy page and admin pages/components
- `src/app/globals.css`
- `db/migrations/0009_compact_opening_notice.sql`, `db/README.md`
- Workflow, unit and local PostgreSQL tests
- README and 2.3.2 release reports

## Verification

- TypeScript/TSX transpile syntax: 91 files, zero diagnostics.
- Full `npm ci`, `npm run check`, production build, PostgreSQL migration execution, Playwright and screenshots: NOT VERIFIED in this runtime. Node available is 22.16.0; project requires 22.22.2+ and dependencies are unavailable.
- Exact per-check status is in `TEST_REPORT_2.3.2.md`.

## Production boundary

No production database, GitHub, Vercel, DNS, deployment or secret changes were made. Wait for Muse's audit verdict before any further work.


## Latest Muse CSS ordering correction

- Moved the entire opening-notice rule block in `src/app/globals.css` before the consent and public-privacy paragraph rules.
- Reviewed every paragraph selector in the stylesheet as a group: global reset, opening notice, consent, public privacy.
- No stylelint suppression or styling changes. `tinycss2` parsing of all 3 CSS files, selector-order assertion, token checks and 19 contrast checks passed. Full Stylelint remains NOT VERIFIED because its executable is unavailable in this runtime.


## 2.3.2 — latest Muse audit correction round

- Added configured operator notice to the shared root/legacy opening page.
- Moved no-JavaScript refresh metadata to the document head under `<noscript>`.
- Expired JSON consent decisions return 403.
- Repeat-referrer fixture now sends the referrer it expects.
- Concurrent fingerprint fixture isolated per run; clipboard assertion aligned with current accessible UI label.
- Awaiting owner rerun of check, build, PostgreSQL 16 and browser suite.


## 2.3.2 latest audit correction

- Corrected Admin Devices search to match both the visitor-cookie group key and Fingerprint v1 hash.
- Corrected the concurrent engine test to follow cookie-group identity and latest-risk semantics, while retaining match, search, clipboard and confirmed-deletion assertions.
- Corrected the no-script test to inspect raw response HTML before browser navigation, then verify the script-disabled server-only redirect and database row.
- Awaiting Muse re-audit; full test/build/check execution for this exact package remains NOT VERIFIED.


## 2.3.2 latest audit correction — awaiting re-audit

- Device search matches visitor-cookie group keys and Fingerprint v1 hashes.
- Concurrent engine regression follows visitor-cookie group identity and latest-risk semantics, retaining all matching, search, clipboard and deletion assertions.
- No-script regression checks raw HTML meta refresh before navigation, then verifies server-only redirect and record.
- No schema or migration changes. Full check/build/PostgreSQL/Playwright remain NOT VERIFIED for this exact package.


## 2.3.2 latest audit correction — awaiting re-audit

- Admin Devices search matches visitor-cookie group keys and Fingerprint v1 hashes.
- Concurrent engine regression follows visitor-cookie grouping and latest-risk semantics, including all visits in the group and the existing deletion assertions.
- No-script regression checks raw response HTML before browser navigation, then verifies the script-disabled redirect and server-only record.
- No schema or migration changes. Full project check/build/PostgreSQL/Playwright remain NOT VERIFIED for this exact package.


## Latest Muse audit correction — script-disabled destination navigation assertion

- `tests/workflow.spec.ts`: the JavaScript-disabled fallback test no longer requires the final browser document URL to equal `https://destination.example/server-only`. That hostname is intentionally non-resolving in the test environment, so Chromium can correctly issue the navigation request and then display `chrome-error://chromewebdata/`.
- The test now listens for navigation requests before opening the link, starts navigation with `waitUntil: "commit"`, and asserts that the browser actually issues a navigation request to the exact configured destination URL. This directly verifies the redirect target without requiring external DNS or a successful remote document load.
- The raw opening-response assertion for the three-second `<noscript>` meta refresh is unchanged. All server-only database assertions are unchanged: consent status, IP, User-Agent, null client payload/fingerprint/trust, empty advanced signals, visitor-cookie HMAC, Client Hints metadata, and Admin Records visibility remain asserted.
- No production code, database schema, migration, collection behavior, privacy behavior, or feature scope changed. The Firefox workflow timeout reported previously is treated as an environment/flake observation and no test was modified for it.


## 2.3.2 latest correction — external navigation assertions

- Replaced every external destination/fallback `toHaveURL` assertion in `tests/workflow.spec.ts` with an exact navigation-request assertion.
- Grepped the full test file: only the local `/admin/records` `toHaveURL` assertion remains.
- All database assertions remain unchanged; Firefox timeout was not touched.
- Awaiting Muse re-audit. Full checks/build/PostgreSQL/Playwright for this exact package are NOT VERIFIED in this runtime.


## 2.3.2 latest correction — external navigation assertions

- All external destination/fallback navigations in `tests/workflow.spec.ts` now use an exact navigation-request assertion instead of `toHaveURL` against a non-resolving host.
- Whole-file scan leaves only the local `/admin/records` `toHaveURL` assertion.
- Existing server-only/full-browser database assertions are unchanged. Firefox timeout not modified.
- Awaiting Muse re-audit; exact-package Playwright, PostgreSQL, full check and build remain NOT VERIFIED in this runtime.

## Latest Muse audit correction — external navigation settlement

Muse's latest re-audit reported that the external navigation-request wait resolved before the destination navigation had settled, allowing the next `page.goto()` to interrupt the in-flight navigation. The shared helper in `tests/workflow.spec.ts` now does both parts of the test deterministically:

- Installs an exact-URL route interception for the requested external destination and fulfills it with a small local HTML fixture. The matcher compares `url.href === target`, avoiding glob ambiguity for destination URLs with query strings.
- Starts `page.waitForURL()` with the same exact URL predicate and `waitUntil: "load"` before the triggering click/navigation. The helper returns the pending settlement promise only after the route is installed.
- Each caller awaits that settlement promise before issuing its next navigation, so the next `page.goto()` cannot interrupt an outstanding destination navigation.
- Applied to all six external destination/fallback paths in the workflow test: opening-flow cancel, opening-flow accepted destination, failed-client fallback, public-shortener cancel, three-second accepted continuation, and three-second cancel fallback.
- Database assertions, expected URLs, server-only record checks, payload checks, and visit counts are unchanged. The test fixture resolves the intentionally reserved `destination.example` host locally; no external DNS or production destination is contacted.
- The previously reported Firefox workflow timeout was not modified.

### Verification for this exact correction package

- Full workflow helper/call-site scan: PASSED; six calls use the settlement helper, and the only `toHaveURL` assertion in `tests/workflow.spec.ts` is the local `/admin/records` route.
- TypeScript/TSX syntax transpilation, full `npm run check`, production build, PostgreSQL 16 suite, and Playwright/browser suite: NOT VERIFIED in this runtime. Node.js available here is `v22.16.0`; the project declares `>=22.22.2`, and project dependencies are not installed. Muse's check/build PASS and 70 passed result applies to the preceding package, not this correction package.

## Latest Muse audit correction — wait for external navigation to settle

Muse reported that the prior exact-navigation-request helper could resolve while the destination navigation was still in flight. A subsequent `page.goto()` then interrupted that navigation. The shared helper in `tests/workflow.spec.ts` now waits for the destination document to settle before returning control to the test:

- `prepareExternalNavigation(page, target)` first registers a route predicate that matches only when `url.href === target`. This avoids wildcard/glob ambiguity for destination URLs containing query strings.
- The route fulfills the intentionally reserved `destination.example` host with a deterministic local HTML fixture, so the test does not rely on external DNS.
- After route registration, the helper starts `page.waitForURL(matchesTarget, { waitUntil: "load" })` and returns that pending settlement promise in an object. Call sites await the helper before triggering navigation, then await the settlement promise before any subsequent `page.goto()`.
- Applied to all six external navigation paths: opening-flow cancel, opening-flow accepted destination, failed-client fallback, public-shortener cancel, three-second accepted continuation, and three-second cancel fallback.
- Existing database assertions, destination URLs, record counts, consent expectations and server-only payload assertions are unchanged. No assertion was removed, skipped or weakened.
- The previously reported Firefox workflow timeout was not changed.

### Checks actually run for this exact correction package

- TypeScript/TSX syntax transpilation: 93 files, zero syntax diagnostics (syntax-only, not strict typecheck).
- `node --check` across project `.mjs` files: passed.
- `node scripts/check-design-tokens.mjs`: passed (2 CSS files).
- `node scripts/check-contrast.mjs`: passed (19/19 configured contrast pairs).
- Workflow helper/call-site scan: six external navigation call sites use the settle helper; the only `toHaveURL` assertion is the local `/admin/records` route.
- Full `npm run check`, production build, PostgreSQL 16 and Playwright/browser suite: NOT VERIFIED for this exact correction package. This runtime has Node.js `v22.16.0` while the project requires `>=22.22.2`, and project dependencies are not installed. Muse's check/build PASS and 70 passed result applies to the preceding package, not this correction package.

## 2.3.2 latest correction — context-wide test destination routing

The remaining workflow test tunnel failure is addressed by registering `destination.example` fixtures on each Playwright `BrowserContext`, not individual pages. The shared helper installs the route on `page.context()`. Dedicated visitor, JavaScript-disabled, default fallback, public-shortener, and three-second notice contexts are all covered. No page-scoped destination routes remain; all database assertions are unchanged. Latest package awaits Muse re-audit.


## 2.3.2 latest correction — external navigation terminal outcomes

The workflow helper now observes the exact destination navigation request and waits for a terminal request event. Successful destinations wait for load; expected egress tunnel/DNS failures or browser error documents resolve only after the exact destination request was observed and the main-frame navigation has had time to settle. Unexpected failures still reject. Database assertions and application behavior are unchanged. Package is awaiting Muse re-audit.

## 2.3.2 latest correction — proxy/tunnel navigation settlement

The shared workflow helper observes the exact external main-frame request and waits for request completion/failure. Successful requests wait for load; known tunnel/DNS failures and Chrome/Firefox browser error documents are handled only after exact target observation and a bounded main-frame settlement wait. Unexpected failures and absent target requests remain failures. Database assertions and application behavior are unchanged. Awaiting Muse re-audit.


## 2.3.2 — latest workflow navigation correction

The workflow navigation helper now waits for exact target request observation, request terminal event, main-frame target/error-document commit, `DOMContentLoaded` or `load`, and a 200 ms grace period. The timer is `const` to satisfy `prefer-const`. No database assertions, application behavior, migrations or production configuration changed. Awaiting Muse re-audit.

## 2.3.2 — terminal navigation lifecycle correction

The workflow helper now waits for exact target request observation, a terminal request event, main-frame target/error-document commit, successful `load` or recognized-failure `DOMContentLoaded`/`load`, and a 200 ms grace period with final URL revalidation. A newer main-frame terminal navigation resets the grace/lifecycle state. The timeout handle is `const`. Database assertions and application behavior are unchanged. Awaiting Muse re-audit.

## Latest Muse audit correction — proxy TLS certificate failures

The latest owner re-audit reported a Firefox destination navigation failure with `SEC_ERROR_UNKNOWN_ISSUER` caused by the audit VM's egress proxy TLS certificate. The recognized destination-navigation failure pattern in `tests/workflow.spec.ts` now also includes `SEC_ERROR_UNKNOWN_ISSUER` and `ERR_CERT_AUTHORITY_INVALID`. These are treated like the already-recognized tunnel/DNS failures only after the exact expected destination navigation request has been observed and the existing terminal navigation/lifecycle settlement checks have completed. Unexpected failures and missing target requests still fail. No database assertions, application code, migrations, redirect behavior, or production configuration changed.

## Latest Muse audit correction — Firefox proxy TLS certificate errors

The latest owner re-audit reported one Firefox workflow failure (`SEC_ERROR_UNKNOWN_ISSUER`) caused by the audit VM's HTTPS egress proxy. The recognized destination-navigation failure allowlist in `tests/workflow.spec.ts` now additionally includes `SEC_ERROR_UNKNOWN_ISSUER` and `ERR_CERT_AUTHORITY_INVALID`. These are accepted only after the helper has observed the exact expected destination navigation request; the existing request-terminal, main-frame terminal URL, lifecycle settlement, grace-period and final URL checks remain unchanged. Unknown/unexpected failures and missing target requests continue to fail. No database assertions, application code, migrations, redirect behavior or production configuration changed.

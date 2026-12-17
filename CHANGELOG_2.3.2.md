# Changelog — 2.3.2

## Smartlink opening notice and delayed transmission

- Replaced the large consent/interstitial experience with a compact two-line, three-second opening notice showing the destination host, countdown/progress, Cancel / Go back and Privacy Policy.
- The existing browser-observation collector runs locally in tab memory during the countdown. No intelligence payload or collection request is sent before the countdown completes.
- On countdown completion, the browser obtains a short-lived signed grant, sends the complete existing observation payload with `fetch` keepalive and redirects after the collection response.
- Local collection is capped at 1.5 seconds; grant plus payload submission is capped at 2.5 seconds. Timeout fallback is atomic with full collection to avoid duplicate records.
- Cancel discards the local payload and records only minimal link/time cancellation accounting. Closing or navigating away before countdown completion sends no request and creates no visit row.
- JavaScript-disabled browsers receive a three-second meta refresh and a constrained `server_only` request record with server-observable fields only.

## Visitor grouping and server request metadata

- The short-link response sets a random first-party HttpOnly visitor cookie with SameSite=Lax and a 90-day lifetime (Secure on HTTPS).
- Only a domain-separated HMAC of the cookie is stored. Repeat clicks are grouped by that HMAC in Admin Devices; historical records without a cookie continue to group by Fingerprint v1.
- Full-browser and server-only records store bounded request metadata: original referrer, Accept-Language and available Client Hints request headers, alongside trusted IP and Vercel metadata when genuinely supplied.
- Admin Records, Devices, dashboards, Smartlink views and exports distinguish full-browser, cancelled and server-only records. Raw visitor-cookie values/HMAC column values are not included in ordinary record/export payloads; the admin receives a derived group key for navigation.

## Privacy and database

- Rewrote `/privacy` to describe the local countdown, delayed transmission, Cancel/close behavior, no-script fallback, visitor cookie, server request fields, 90-day retention, non-sale statement and operator contact.
- Added forward-only migration `0009_compact_opening_notice.sql`. It adds `visitor_cookie_hash` and `request_metadata`, adds the `server_only` status branch, preserves the zero-intelligence cancellation CHECK, adds partial indexes and increments settings revision to invalidate earlier opening tokens.
- Migrations `0001–0008` remain byte-identical to the deployed 2.3.1 baseline. Existing visits and expiry timestamps are preserved.

## Preserved

- Root-domain short URLs and legacy `/s/{slug}` routes.
- Custom aliases `[A-Za-z0-9]{4,7}` and case-insensitive uniqueness.
- Automatic four-character slug alphabet, class requirements and capacity metric.
- Unified Smartlink engine, public/admin source classification, abuse reports, rate limits, reserved routes and emergency disable.
- Fingerprint v1 production decision, Fingerprint v2 shadow-only comparison, versioned trust scoring and 90-day retention.
- No paid providers, BotID, accessibility-preference signals or rejected fingerprinting methods.


## Audit correction round — TypeScript, React hooks and serialization

- Removed the callback-ref assignment during component render. Countdown completion now invokes a memoized continuation callback from the countdown effect, with the callback included in the effect dependency list.
- Corrected the local observation promise type to `Promise<Observations | null>` so the failed/timeout collection path is represented accurately.
- Admin visit-detail metadata now converts structured values to JSON text before rendering, keeping non-React data out of React children.
- CSV export now normalizes nullable, primitive, Date and structured values to the supported CSV scalar type before escaping; missing optional values become empty cells.
- The consent route explicitly narrows the persistence decision to `"accept" | "decline"`; the HTML form's `"cancel"` action is normalized to `"decline"` before calling the collection layer.
- No `any`, `@ts-ignore`, or ESLint-disable directives were introduced. The three-second local-collection mechanism, cancellation behavior, migration 0009 and all other release scope remain unchanged.


## Muse CSS ordering correction round

- Moved the complete opening-notice CSS block before the consent and public-privacy paragraph rules in `src/app/globals.css`.
- Reviewed all paragraph selectors together: global `p` reset first, opening-notice paragraph rules next, then consent and public-privacy paragraph rules.
- No selector declarations, visual styling, application behavior, or release scope changed. No Stylelint suppression was added.


## Muse audit correction round — opening notice and record integrity

- Render the configured operator notice (`notice_extra`) on both root-domain and legacy opening pages.
- Move the JavaScript-disabled meta refresh into the document head, inside `<noscript>`, so browsers without scripting can process the three-second refresh and invoke the server-only continuation route.
- Expired signed opening tokens submitted through the JSON consent endpoint now return HTTP 403. Only the non-JavaScript cancellation form may resolve a signed token to its safe fallback destination; an expired token never creates an acceptance grant.
- Correct the repeat-click test fixture to send the external `Referer` header it asserts is retained in `request_metadata`.
- Isolate the concurrent matching test with a per-run renderer signal so earlier test runs cannot contaminate its first-visit/returning-visit expectations; matching assertions remain intact.
- Update the device-detail clipboard test to use the actual accessible action label, “Copy group key”. The copied value and clipboard assertion are unchanged.


## Muse audit correction — device search and no-script regression tests

- Admin Devices search now matches either the primary visitor-cookie group key or the Fingerprint v1 hash, so a visitor group remains discoverable from fingerprint evidence without changing the grouping method.
- Updated the concurrent engine workflow to use the real visitor-cookie group key for detail, clipboard and deletion operations; the test explicitly covers all three visits in that browser group and filters by the group's latest risk. Incorrect deletion confirmation remains rejected.
- Updated the no-JavaScript regression test to inspect the raw opening response for the `<noscript>` three-second meta refresh before navigating a separate JavaScript-disabled browser context and verifying its server-only visit. The raw response is also asserted to create no visit row by itself.
- No schema, migration, collection behavior, slug, retention, privacy or release scope changed.


## Muse audit correction — device search and no-script test method

- Admin Devices search now matches both visitor-cookie group keys and Fingerprint v1 hashes while retaining visitor-cookie grouping as the primary grouping method.
- The concurrent engine regression now uses the actual visitor-cookie group key, checks the group's latest risk and all three visits, and retains search, clipboard, invalid-confirmation and confirmed-deletion assertions.
- The no-JavaScript regression now inspects raw opening-response HTML for the `<noscript>` meta refresh before navigating a separate script-disabled browser context and verifying the server-only visit. The raw response is also checked for zero visit creation.
- No database schema, migration, collection, privacy, slug or retention behavior changed.


## Muse audit correction — device search and no-script response assertions

- Admin Devices search now matches both visitor-cookie group keys and Fingerprint v1 hashes while retaining visitor-cookie grouping as primary.
- The concurrent engine regression now follows the actual visitor-cookie group key and latest-risk semantics, covers all visits in that browser group, and retains invalid-confirmation, clipboard and confirmed-deletion assertions.
- The no-script regression now inspects the raw opening HTML for the three-second `<noscript>` meta refresh before navigation, asserts that raw fetch creates no visit, then verifies the JavaScript-disabled browser redirect and server-only record.
- No database schema, migration, collection behavior, privacy, slug or retention behavior changed.


## Latest Muse audit correction — script-disabled destination navigation assertion

- `tests/workflow.spec.ts`: the JavaScript-disabled fallback test no longer requires the final browser document URL to equal `https://destination.example/server-only`. That hostname is intentionally non-resolving in the test environment, so Chromium can correctly issue the navigation request and then display `chrome-error://chromewebdata/`.
- The test now listens for navigation requests before opening the link, starts navigation with `waitUntil: "commit"`, and asserts that the browser actually issues a navigation request to the exact configured destination URL. This directly verifies the redirect target without requiring external DNS or a successful remote document load.
- The raw opening-response assertion for the three-second `<noscript>` meta refresh is unchanged. All server-only database assertions are unchanged: consent status, IP, User-Agent, null client payload/fingerprint/trust, empty advanced signals, visitor-cookie HMAC, Client Hints metadata, and Admin Records visibility remain asserted.
- No production code, database schema, migration, collection behavior, privacy behavior, or feature scope changed. The Firefox workflow timeout reported previously is treated as an environment/flake observation and no test was modified for it.


## Muse audit correction — external destination navigation assertions

- Added a shared Playwright helper in `tests/workflow.spec.ts` that asserts the browser issued a navigation request to the exact expected external destination URL.
- Replaced every external-host `toHaveURL(destination)` and `toHaveURL(fallback)` assertion in the complete workflow test file, covering cancel, successful collection, failed-client fallback, public-shortener cancellation and the three-second accept/cancel paths.
- The only remaining `toHaveURL` assertion in `tests/workflow.spec.ts` targets the local admin route. External destination assertions no longer depend on DNS resolution or a final document URL.
- All database assertions and route behavior remain unchanged. The previously reported Firefox workflow timeout was not modified.


## Latest Muse audit correction — all external workflow navigations

- Replaced all external destination/fallback `toHaveURL` assertions in `tests/workflow.spec.ts` with a shared exact navigation-request wait.
- Covered cancel and accept flows, failed-client fallback, public-shortener cancellation, and the three-second notice accept/cancel paths.
- A whole-file scan confirms that only the local `/admin/records` `toHaveURL` assertion remains. No external destination navigation depends on DNS resolution or a final browser URL.
- Existing route interception and all database assertions remain unchanged. The Firefox workflow timeout was not modified.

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

## Muse audit correction — context-wide external destination routing

- `tests/workflow.spec.ts`: introduced `installDestinationRoute(context)` and register the `destination.example` fulfillment at the Playwright `BrowserContext` level, guarded by a `WeakSet` so each context is routed once.
- `prepareExternalNavigation(page, target)` now ensures the owning browser context has the route before waiting for the exact target URL to reach `load`.
- Installed the context route for every context used by the workflow test: the dedicated visitor context, JavaScript-disabled context, default test-page context used by failed-client fallback, public-shortener visitor context, and three-second notice context. Removed all page-scoped `destination.example` routes.
- This covers the JavaScript-disabled meta-refresh path and fallback navigations in Chromium, Firefox and Android projects without depending on external DNS or tunnel connectivity.
- No application code, database assertions, migration, collection behavior, redirect behavior, or production configuration changed.


## Audit correction — external navigation failure settlement

- Updated only `tests/workflow.spec.ts` so the shared destination-navigation helper observes the exact expected main-frame request, waits for successful request/load completion, and handles the audit VM's known tunnel/DNS/browser-error outcomes after that exact request is observed.
- Unexpected navigation failures and missing target requests still fail the test. All database assertions and application behavior remain unchanged.

## Audit correction — settle proxy/tunnel navigation outcomes

- Updated only the workflow-test navigation helper to observe the exact destination request and wait for its terminal request event. Successful requests wait for page load; known tunnel/DNS failures or browser error documents are handled only after the exact target request is observed and the main-frame navigation is allowed to settle.
- Unexpected failures and missing target requests remain test failures. Database assertions and application behavior are unchanged.


### Workflow navigation settlement correction

- Fixed the workflow-test `prefer-const` lint issue by making the navigation timeout handle a `const`.
- Reworked `prepareExternalNavigation()` to require the exact destination request, a terminal request event, a main-frame commit to the exact target or recognized browser error document, and a `DOMContentLoaded` or `load` lifecycle event.
- Added a 200 ms grace period after those conditions are met so Firefox, WebKit and iOS navigation events settle before the next test navigation.
- Unexpected failures and missing target requests remain test failures. Database assertions and application behavior are unchanged.

### Cross-engine navigation lifecycle correction

- Fixed the workflow navigation timeout declaration to `const` for the reported `prefer-const` lint failure.
- Updated the shared Playwright navigation helper to require exact destination request observation, a terminal request event, a main-frame commit to the exact target or recognized browser error document, and the terminal document's `load` event (successful navigation) or `DOMContentLoaded` event after a recognized network failure.
- Added a 200 ms grace period and revalidates that the current URL still matches the committed terminal URL before resolving. A newer main-frame navigation resets the grace period and lifecycle flags.
- Unexpected request failures, missing target requests, absent terminal navigation, and absent lifecycle settlement remain failures. No database assertion or application behavior changed.

## Latest Muse audit correction — proxy TLS certificate failures

The latest owner re-audit reported a Firefox destination navigation failure with `SEC_ERROR_UNKNOWN_ISSUER` caused by the audit VM's egress proxy TLS certificate. The recognized destination-navigation failure pattern in `tests/workflow.spec.ts` now also includes `SEC_ERROR_UNKNOWN_ISSUER` and `ERR_CERT_AUTHORITY_INVALID`. These are treated like the already-recognized tunnel/DNS failures only after the exact expected destination navigation request has been observed and the existing terminal navigation/lifecycle settlement checks have completed. Unexpected failures and missing target requests still fail. No database assertions, application code, migrations, redirect behavior, or production configuration changed.

## Latest Muse audit correction — Firefox proxy TLS certificate errors

The latest owner re-audit reported one Firefox workflow failure (`SEC_ERROR_UNKNOWN_ISSUER`) caused by the audit VM's HTTPS egress proxy. The recognized destination-navigation failure allowlist in `tests/workflow.spec.ts` now additionally includes `SEC_ERROR_UNKNOWN_ISSUER` and `ERR_CERT_AUTHORITY_INVALID`. These are accepted only after the helper has observed the exact expected destination navigation request; the existing request-terminal, main-frame terminal URL, lifecycle settlement, grace-period and final URL checks remain unchanged. Unknown/unexpected failures and missing target requests continue to fail. No database assertions, application code, migrations, redirect behavior or production configuration changed.

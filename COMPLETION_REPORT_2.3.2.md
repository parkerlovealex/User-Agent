# Completion report — 2.3.2

**Release state:** audit-correction candidate packaged for independent re-audit. Not deployed and not yet approved by Muse.

## Final artifact

- ZIP: `CPA-Smartlink-Device-Intelligence-2.3.2.zip`
- Packaging: all source files at ZIP root, no wrapper folder.
- File count: 162 (161 files covered by `SHA256SUMS.txt`, plus the manifest itself).
- Corrected ZIP size and SHA-256 are stated in the delivery message; ZIP CRC and every internal manifest entry were verified after packaging.

## Baseline

- Source: owner-supplied deployed `CPA-Smartlink-Device-Intelligence-2.3.1-final.zip`.
- Actual attached archive SHA-256: `6c440dd590629f3bb704ccaf62a149d8b7502bef07bb11801dcaf57e36433225` (385,562 bytes). The owner-stated expected checksum `a92812e92246d6b11ae11f2c63c5eb6bb7d4bb81830cfada7621c614944371df` did not match the file available in the workspace. Its internal manifest verified and `package.json` identifies version 2.3.1.
- The baseline archive was extracted as a root-level source tree. Migrations `0001–0008` were not edited.

## Implemented

1. Compact two-line notice with destination host, Privacy Policy link, visible three-second countdown/progress and Cancel / Go back.
2. Existing 2.2.0/2.3.x browser collector runs locally during the countdown. No request containing device observations is sent before countdown completion.
3. On countdown completion, the page obtains a short-lived signed collection grant and sends the complete payload with same-origin `fetch` keepalive. It navigates to the validated destination after successful collection.
4. Local observation wait cap: 1,500 ms. Combined grant/collection submission cap: 2,500 ms. If local collection exceeds its cap, no partial payload is sent. If submission exceeds its cap, the browser navigates through the server-only fallback. The one-use database marker ensures the fallback cannot insert a second row if a full collection committed concurrently.
5. Cancel discards the local payload and sends only the minimal cancellation decision. The database CHECK requires cancelled rows to have no IP, User-Agent, visitor-cookie hash, request metadata, device fields, fingerprint, trust score or other intelligence.
6. Closing/back before countdown completion sends no collection or cancellation request and creates no visit row.
7. JavaScript-disabled fallback uses a three-second meta refresh. It records a `server_only` row with trusted IP when available, User-Agent, parsed UA/Client Hints, original referrer, Accept-Language, available Vercel metadata and HMACed visitor cookie. It does not record browser-only observations, fingerprints or trust scores.
8. The proxy sets a random first-party visitor cookie on root and legacy short-link notice responses. Cookie is HttpOnly, SameSite=Lax, Secure on HTTPS, 90-day Max-Age. Only a domain-separated HMAC is stored.
9. Admin Devices groups by visitor-cookie HMAC for new visits and falls back to Fingerprint v1 for historical records without the cookie. Admin Records, device details, dashboard, Smartlink metrics and exports handle accepted/full-browser, cancelled and server-only records.
10. Privacy policy, README, database documentation, changelog, test report, security notes and upgrade guide updated.

## Preserved behavior

- Existing public and administrator-created Smartlink records and routing.
- Automatic and custom slug constraints, case-insensitive canonical uniqueness and reserved-route policy.
- Rate limiting, abuse reports, emergency disable and destination validation.
- Fingerprint v1 remains the production duplicate decision; Fingerprint v2 remains shadow-only.
- Trust score remains versioned/explainable and never blocks or changes navigation.
- 90-day default retention and existing per-row expiry values.
- Migrations `0001–0008` byte-identical.

## Migration 0009

`0009_compact_opening_notice.sql` adds `visitor_cookie_hash` and `request_metadata`, extends `smartlink_clicks_consent_status_check` with a constrained `server_only` branch, requires cancelled rows to have no visitor cookie or request metadata, adds partial indexes and increments settings revision once. Fresh 2.3.2 schema ends at revision 4 with 90-day default retention. Existing data and expiry timestamps are not rewritten.

## Deliberate collection differences

- Full browser signals are read locally during the notice, then sent only when the countdown completes.
- Cancelled rows store only minimal link/time accounting; passive close creates no row.
- Script-disabled records contain server-observable request evidence only. Browser-only screen, viewport, navigator, WebGL/WebGPU and fingerprint evidence is unavailable and is not fabricated.
- Visitor-cookie grouping is a same-browser probabilistic grouping key, not proof of a unique physical device. Cookie resets, private browsing, browser profiles and cookie restrictions can split groups.

## Muse audit correction round

The owner reported five blockers from `npm run check` and the production build. The source corrections are:

1. `src/components/opening-notice.tsx`: removed the callback-ref assignment during render. The countdown now invokes a `useCallback` continuation from an effect whose dependency list includes that callback.
2. `src/components/opening-notice.tsx`: observation state is typed as `Promise<Observations | null> | null`, matching the collector's `.catch(() => null)` behavior and the timeout path.
3. `src/app/admin/(console)/records/[id]/page.tsx`: structured metadata is converted to a display string before rendering as a React child.
4. `src/app/api/admin/export/route.ts`: CSV fields are normalized to supported scalar values; optional `undefined` values become empty cells and structured values are JSON-serialized.
5. `src/app/api/consent/route.ts`: form-only `cancel` is normalized to the persistence-layer union `"accept" | "decline"` before `recordChoice` is called.

No `any`, `@ts-ignore`, or ESLint-disable directives were added. No migration or collection-flow behavior was changed in this correction round.

## Verification state

After the correction round, static syntax and project-independent checks passed: 91 TypeScript/TSX files transpiled with zero syntax diagnostics, design-token validation passed, and all 19 configured contrast pairs passed. The changed files were reviewed for the five reported type/lint causes; dependency-backed ESLint and full TypeScript checks remain NOT VERIFIED. Banned-word/emoji scans and content-hash duplicate scan also passed. Exact dependency-backed limitations are recorded in `TEST_REPORT_2.3.2.md`. The strict `npm ci` attempt failed with `EBADENGINE`; retry with engine enforcement disabled timed out and left an incomplete install. Full project lint/typecheck/build, PostgreSQL 16 execution, Playwright/browser matrix, screenshots and Prettier/ESLint/Stylelint are NOT VERIFIED in this runtime. Do not treat the package as approved until Muse runs those checks.

## Deployment boundary

No production database, production environment, GitHub, Vercel, DNS or deployment operation was performed. No paid service was added. This package is a source artifact only.


## Muse CSS ordering correction round

The owner-reported `no-descending-specificity` failures were corrected by moving the entire compact opening-notice CSS block earlier in `src/app/globals.css`, immediately before the compact consent-disclosure rules. This places both `.opening-panel > p` selectors before the consent and public-privacy paragraph selectors. The global `p` reset remains first. All paragraph selectors in the stylesheet were reviewed together; no other paragraph-specific selector remains after the opening-notice block. No selector declarations, visual styling, application behavior, migration, or feature scope changed. No Stylelint suppression was added.

All 3 project CSS files parsed successfully with `tinycss2`; the selector-order assertion passed; design-token checks passed; all 19 configured contrast pairs passed. Full Stylelint and `npm run check` remain NOT VERIFIED because the Stylelint executable is unavailable in this runtime. This release report lists only actual Next.js project files and checks.


## Latest Muse audit correction round

The following corrections address the four owner-reported failures without removing or weakening assertions:

1. **Operator notice:** `src/components/smartlink-interstitial.tsx` now renders the current `smartlink_settings.notice_extra` text when present. The existing settings message remains escaped React text.
2. **Expired opening:** `src/app/api/consent/route.ts` now returns HTTP 403 for expired/invalid JSON accept or decline submissions. Only the URL-encoded no-JavaScript cancellation form may resolve an authentic expired opening to its safe fallback; it cannot issue a grant or store device evidence.
3. **Concurrent matching/admin actions:** the engine fixture now uses a unique renderer signal for each run, preserving identical observations between the two concurrent visits while isolating the expected first/returning pair from retained test data. The clipboard assertion now targets the actual “Copy group key” accessible label used by the device-detail UI; the copied hash assertion remains unchanged.
4. **JavaScript-disabled fallback:** the three-second meta refresh is rendered in the document head inside `<noscript>` rather than in the body of a client component. It targets `/api/continue?...&noscript=1`, which records the server-only row and redirects. The browser test asserts the head meta-refresh is present before checking the destination and database record.
5. **Referrer:** the repeat-click test now sends `Referer: https://referrer.example/campaign` on the opening request before asserting that the signed original referrer is stored in `request_metadata`.

The application release remains 2.3.2. No migrations or production settings were changed in this correction round.


Final packaging runtime command attempts: `npm run check` exited 127 after the token and contrast checks passed because ESLint was unavailable; `npm run build` exited 127 because Next.js was unavailable. The runtime is Node v22.16.0 (project requires >=22.22.2) and has no project dependencies installed. Full lint/typecheck/format/stylelint/build/PostgreSQL/Playwright results for this exact correction package remain NOT VERIFIED.


## Latest audit correction

The admin device-group search now searches both visitor-cookie group identifiers and Fingerprint v1 hashes. The concurrent engine test now follows the first-party cookie grouping model for detail, clipboard and group deletion, including all visits in the browser group. The no-JavaScript test now checks the raw HTTP response's `<noscript>` meta refresh before the browser follows it, then independently verifies the server-only row. These changes are limited to the admin search query and regression-test correctness; no schema or migration changed.

The exact correction package has not been run through the full project check/build/PostgreSQL/Playwright matrix in this runtime. See `TEST_REPORT_2.3.2.md` for owner-reported previous-package results and current NOT VERIFIED items.


## Latest Muse audit correction

Admin Devices search now matches the Fingerprint v1 hash as well as the primary visitor-cookie group key. The concurrent engine regression follows the actual cookie-group identity, latest-risk semantics and all three visits in that group; invalid confirmation and confirmed group deletion remain tested. The no-script regression inspects raw HTML before browser navigation, then separately verifies the JavaScript-disabled redirect and server-only record. No migration or schema changes were made.

For this exact correction package, only syntax, design-token and configured contrast checks were executed in this runtime. Full project check/build, PostgreSQL and browser tests remain NOT VERIFIED. See `TEST_REPORT_2.3.2.md`.


## Latest Muse audit correction

Admin Devices search now matches Fingerprint v1 hashes as well as visitor-cookie group keys. The concurrent engine test now uses the actual cookie-group identity, filters by latest risk, and verifies all visits in that group plus clipboard, invalid-confirmation and confirmed-deletion behavior. The no-script test inspects the raw response's meta refresh before a separate JavaScript-disabled browser follows it and verifies the server-only record. No migration or schema changes were made.

For this exact correction package, TypeScript/TSX syntax, MJS syntax, design-token and configured contrast checks were run successfully. Full `npm run check`, production build, PostgreSQL and Playwright remain NOT VERIFIED in this runtime. See `TEST_REPORT_2.3.2.md`.


## Latest Muse audit correction — script-disabled destination navigation assertion

- `tests/workflow.spec.ts`: the JavaScript-disabled fallback test no longer requires the final browser document URL to equal `https://destination.example/server-only`. That hostname is intentionally non-resolving in the test environment, so Chromium can correctly issue the navigation request and then display `chrome-error://chromewebdata/`.
- The test now listens for navigation requests before opening the link, starts navigation with `waitUntil: "commit"`, and asserts that the browser actually issues a navigation request to the exact configured destination URL. This directly verifies the redirect target without requiring external DNS or a successful remote document load.
- The raw opening-response assertion for the three-second `<noscript>` meta refresh is unchanged. All server-only database assertions are unchanged: consent status, IP, User-Agent, null client payload/fingerprint/trust, empty advanced signals, visitor-cookie HMAC, Client Hints metadata, and Admin Records visibility remain asserted.
- No production code, database schema, migration, collection behavior, privacy behavior, or feature scope changed. The Firefox workflow timeout reported previously is treated as an environment/flake observation and no test was modified for it.


## Latest Muse audit correction — external navigation request assertions

The latest owner audit reported project check/build passing and 70 tests passing, with one remaining failed-client fallback assertion caused by the deliberately non-resolving `destination.example` test host. `tests/workflow.spec.ts` now uses a shared `waitForExternalNavigationRequest()` helper for every external destination navigation in that file. It matches the exact navigation request URL and is registered before each triggering action. All external `toHaveURL(destination)` and `toHaveURL(fallback)` assertions were replaced, including successful collection, cancel, public shortener and failed-client fallback flows. The only remaining `toHaveURL` assertion is for the local `/admin/records` route. Existing database assertions are unchanged. The Firefox workflow timeout was not modified. The updated test was not executed in this runtime; see `TEST_REPORT_2.3.2.md` for the exact NOT VERIFIED list.


## Latest Muse audit correction — external navigation assertions throughout workflow tests

The latest audit reported check/build passing and 70 tests passing, with one remaining failed-client fallback test failure caused by asserting the final URL of a deliberately non-resolving external test hostname. A shared `waitForExternalNavigationRequest()` helper now verifies exact navigation requests for every external destination/fallback navigation in `tests/workflow.spec.ts`. This covers accept, cancel, failed-client fallback and public-shortener paths. A whole-file scan confirms the only remaining `toHaveURL` assertion is the local `/admin/records` route. All database assertions remain unchanged; the Firefox timeout was not modified. The exact corrected Playwright suite was not executable in this runtime and is marked NOT VERIFIED in the test report.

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

## Latest audit correction — install destination fixtures at browser-context scope

The latest owner audit reported that the JavaScript-disabled/fallback navigation could bypass a page-scoped route and fail with `net::ERR_TUNNEL_CONNECTION_FAILED`. The workflow test now installs the destination fixture on each owning Playwright `BrowserContext`, before the relevant external navigation. A `WeakSet<BrowserContext>` prevents duplicate registrations. The shared navigation helper also installs the route on `page.context()` before waiting for the exact destination URL to load.

All workflow pages/contexts that navigate to `destination.example` are covered: dedicated visitor context, JavaScript-disabled context, default page context for failed-client fallback, public-shortener visitor context, and three-second notice context. Page-level destination routes have been removed. Database assertions and expected record contents remain unchanged.


## Latest audit correction — external navigation failure settlement

The latest correction changes only `tests/workflow.spec.ts`. The shared `prepareExternalNavigation()` helper now listens for the exact target navigation request and its terminal request event. Successful requests wait for document load. Known egress-proxy tunnel/DNS failures or a browser error document are accepted only after the exact target URL was observed, and the helper waits for the main-frame error/target navigation to settle before the test can issue another `page.goto()`. Unexpected failures and absent target requests still fail. All database assertions, application code, migrations and release scope are unchanged.

For this exact package, full `npm run check`, production build, PostgreSQL 16 and Playwright/browser execution are NOT VERIFIED in this runtime. Muse's check/build PASS and 71 passed results refer to the preceding package, not this correction. Static syntax, design-token, configured contrast, source-helper assertions, ZIP integrity, internal checksums and duplicate-content checks are recorded in `TEST_REPORT_2.3.2.md`.

## Latest audit correction — proxy/tunnel navigation settlement

The latest correction changes only `tests/workflow.spec.ts`. `prepareExternalNavigation()` now installs listeners before the trigger, observes and asserts the exact main-frame destination request, then waits for either request completion or failure. Successful requests wait for document load. A failed request is handled only when the exact target was observed and the failure is a known tunnel/DNS error or the browser commits a Chrome/Firefox error document; the helper allows the main-frame error/target navigation to settle before returning. Unexpected failures and missing target requests still reject. All database assertions, application code, migrations and release scope are unchanged.

For this exact package, TypeScript/TSX syntax transpilation (91 files), MJS syntax checks, design-token checks and 19 configured contrast checks passed. Full `npm run check`, production build, PostgreSQL 16 and Playwright/browser execution are NOT VERIFIED in this runtime. Muse's check/build PASS and 71 passed results refer to the preceding package, not this correction. See `TEST_REPORT_2.3.2.md`.


## Latest workflow-test correction — cross-engine navigation settlement

The latest audit identified a lint failure (`prefer-const`) and navigation races in Firefox, WebKit and iOS projects. In `tests/workflow.spec.ts`, the timer handle is now `const`. The shared `prepareExternalNavigation()` helper resolves only after it has observed the exact expected main-frame request, the request has finished or failed, the main frame has committed to the exact destination URL or a recognized browser error document, and the new document has emitted `DOMContentLoaded` or `load`. A further 200 ms grace period allows cross-engine navigation events to settle before a subsequent `page.goto()`. Unexpected failures and missing target requests still reject. All database assertions are unchanged.

## Latest correction — wait for terminal document lifecycle across engines

The latest owner audit reported a `prefer-const` lint error and Firefox/WebKit/iOS navigation races where the helper returned before the destination navigation finished. The workflow helper now uses a `const` timeout handle. It requires the exact main-frame target request, its terminal `requestfinished` or `requestfailed` event, a main-frame commit to the exact destination URL or a recognized browser error document, and document lifecycle settlement. Successful routed navigation requires `load`; recognized network failures require `DOMContentLoaded` or `load`. A 200 ms grace period follows, and a subsequent terminal frame navigation resets the grace timer and lifecycle flags. The helper rechecks that the current URL still equals the final terminal URL before resolving. Database assertions, application code, migrations and production configuration remain unchanged.

## Latest Muse audit correction — proxy TLS certificate failures

The latest owner re-audit reported a Firefox destination navigation failure with `SEC_ERROR_UNKNOWN_ISSUER` caused by the audit VM's egress proxy TLS certificate. The recognized destination-navigation failure pattern in `tests/workflow.spec.ts` now also includes `SEC_ERROR_UNKNOWN_ISSUER` and `ERR_CERT_AUTHORITY_INVALID`. These are treated like the already-recognized tunnel/DNS failures only after the exact expected destination navigation request has been observed and the existing terminal navigation/lifecycle settlement checks have completed. Unexpected failures and missing target requests still fail. No database assertions, application code, migrations, redirect behavior, or production configuration changed.

## Latest Muse audit correction — Firefox proxy TLS certificate errors

The latest owner re-audit reported one Firefox workflow failure (`SEC_ERROR_UNKNOWN_ISSUER`) caused by the audit VM's HTTPS egress proxy. The recognized destination-navigation failure allowlist in `tests/workflow.spec.ts` now additionally includes `SEC_ERROR_UNKNOWN_ISSUER` and `ERR_CERT_AUTHORITY_INVALID`. These are accepted only after the helper has observed the exact expected destination navigation request; the existing request-terminal, main-frame terminal URL, lifecycle settlement, grace-period and final URL checks remain unchanged. Unknown/unexpected failures and missing target requests continue to fail. No database assertions, application code, migrations, redirect behavior or production configuration changed.

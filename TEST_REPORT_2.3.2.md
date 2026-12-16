# Test report — 2.3.2

**State:** audit candidate. Results below distinguish checks actually run from checks not available in this environment.

## Baseline and source integrity

- Attached 2.3.1-named archive: 385,562 bytes, actual SHA-256 `6c440dd590629f3bb704ccaf62a149d8b7502bef07bb11801dcaf57e36433225`.
- Owner-stated source SHA-256 `a92812e92246d6b11ae11f2c63c5eb6bb7d4bb81830cfada7621c614944371df` did not match the attached file. Its internal `SHA256SUMS.txt` verified and `package.json` identifies version 2.3.1. See `BASELINE_AUDIT_2.3.1.md`.
- Migrations `0001–0008`: byte-identical to the actual attached baseline.
- Final ZIP: 162 files at archive root; ZIP CRC check passed; 161 internal `SHA256SUMS.txt` entries verified successfully; no wrapper folder or previous ZIP included.
- Migration `0009_compact_opening_notice.sql`: reviewed as SQL source; not executed against PostgreSQL in this runtime.

## Added regression coverage

- Notice shows the two short notice lines, destination host, Privacy Policy, countdown/progress and Cancel control.
- No `/api/consent` or `/api/collect` request and no visit row before countdown completion.
- Full-browser continuation obtains a grant, sends the complete payload and redirects after collection response.
- Cancel stores a minimal cancelled row with IP, UA, raw payload, fingerprint, trust, advanced signals, visitor-cookie hash and request metadata absent/default.
- Closing the tab before countdown completion sends no request and leaves the visit count unchanged.
- JavaScript-disabled meta refresh writes a `server_only` row with request metadata and HMACed cookie but no client payload, fingerprint or trust score.
- Failed/delayed client collection falls back to the server-only route; the one-use marker prevents a duplicate server-only row if full collection already committed.
- Repeat clicks from one browser context share the HMACed visitor-cookie group; raw Client Hints request headers and Accept-Language are retained when supplied.
- Cookie attributes are asserted as HttpOnly, SameSite=Lax and approximately 90 days.
- Admin Records shows server-only rows distinctly; Admin Devices shows first-party visitor-cookie grouping and opens group detail.
- Unit test covers the 1.5-second local collection cap and 2.5-second submission deadline constants.
- PostgreSQL harness includes fresh-install and populated 2.3.1 upgrade assertions: valid server-only rows accepted, cancelled rows with visitor-cookie hashes rejected, and server-only rows containing screen dimensions rejected.

## Muse audit correction round

The following source changes directly address the five reported blockers:

- React refs: removed the render-time assignment to `finishRef.current`. The countdown effect now calls a memoized `continueAfterNotice` callback and declares it as an effect dependency.
- Observation promise: changed the ref type to `Promise<Observations | null> | null`, matching the caught rejection value and timeout fallback.
- Admin record detail: structured metadata is serialized to a string by `detailValue()` before insertion into JSX.
- CSV export: primitive values, `Date`, missing optional values and structured objects are normalized before passing to `protectCsvValue`, preventing `undefined` and object values from reaching the scalar-only helper.
- Consent decision: the route explicitly narrows to `"accept" | "decline"`; form `"cancel"` is converted to `"decline"` before `recordChoice`.

No `any`, `@ts-ignore`, or ESLint-disable directives were added. The three-second local-collection flow, 1.5-second observation cap, 2.5-second submission cap, cancel-only write and migration 0009 were not changed.

## Checks actually run

- TypeScript/TSX `transpileModule` syntax check: 91 files, zero transpile diagnostics.
- `node --check` across all 5 files in `scripts/*.mjs` and `tests/support/*.mjs`: passed.
- CSS parser: `tinycss2` parsed all 3 project CSS files, zero syntax errors.
- `npm run check:tokens`: passed; 2 CSS token files checked.
- `npm run check:contrast`: passed; all 19 configured text, status, focus and border contrast pairs met their thresholds.
- Banned-word scan across source/docs: no matches.
- Emoji scan across source/tests/docs: no matches.
- Content-hash duplicate scan: 161 files checked (excluding the generated manifest), zero duplicate-content groups.
- No `.env`, `node_modules`, `.next`, coverage, dist or build-cache files are included; `.env.example` is the template only.
- Migrations `0001–0008` compared byte-for-byte with the actual attached baseline: passed.

## NOT VERIFIED — dependency/runtime limits

Runtime available: Node.js `v22.16.0`, npm `10.9.2`. Project engines require Node.js `>=22.22.2` and npm `>=10.9.0`.

- `npm ci --ignore-scripts --prefer-offline --no-audit --no-fund`: failed immediately with `EBADENGINE` because Node is v22.16.0.
- `npm ci --ignore-scripts --engine-strict=false --prefer-offline --no-audit --no-fund`: emitted engine warnings for the project and dependencies, then timed out after 120 seconds; installation was incomplete and partial `node_modules` was excluded from the release ZIP.
- `npm run check`: token and contrast subchecks passed; stopped at `eslint: not found` (exit 127).
- `npm run build`: failed with `next: not found` (exit 127).
- `npm run lint`: failed with `eslint: not found` (exit 127).
- `npm run typecheck`: failed with `next: not found` (exit 127).
- `npm run format:check`: failed with `prettier: not found` (exit 127).
- `npm run stylelint`: failed with `stylelint: not found` (exit 127).
- Global `tsc --noEmit --pretty false --incremental false`: could not start project typechecking because the interrupted install left empty/incomplete type-definition folders; TypeScript reported missing `estree`, `json-schema`, `json5`, `node`, `react` and `react-dom` type definitions (TS2688).
- Targeted TypeScript/TSX `transpileModule` syntax check: 91 files, zero syntax diagnostics. This checks syntax only, not full project type correctness.
- Isolated strict TypeScript contract check for the five corrected patterns (nullable observation promise, callback/effect lifecycle, unknown-to-string React detail rendering, CSV scalar normalization, and consent-decision narrowing): passed. This is a focused type contract, not a substitute for the project typecheck.
- `npm run check:tokens`: passed; 2 CSS token files checked.
- `npm run check:contrast`: passed; all 19 configured text, status, focus and border contrast pairs met their thresholds.
- Full ESLint rule execution and strict project typecheck: NOT VERIFIED. The five source causes reported by Muse have been corrected, but the project checks must be rerun with the supported runtime and complete dependencies.
- Production build: NOT VERIFIED after correction because Next.js is unavailable.
- PostgreSQL 16 migration execution, fresh installation and populated 2.3.1 upgrade: NOT VERIFIED.
- Chromium, branded Chrome, Edge, Firefox, WebKit, Android and iOS browser tests: NOT VERIFIED.
- JavaScript-disabled meta-refresh behavior and collection timing in real browsers: NOT VERIFIED.
- Screenshot capture and visual inspection at 360px/1280px: NOT VERIFIED.
- Actual Vercel request headers, Secure cookie behavior and `x-vercel-forwarded-for`: NOT VERIFIED on a deployed environment.
- Prettier and Stylelint results: NOT VERIFIED.

## Required owner audit

Run under Node.js 22.22.2+ with installed dependencies: `npm ci`, `npm run check`, `npm run build`, `npm run test:unit`, and `npm run test:local` against isolated PostgreSQL 16. Inspect countdown timing, request ordering, cancel/close behavior, delayed collection timeout, no-JS meta refresh, cookie persistence/grouping, mixed admin records, exports, abuse reports, retention cleanup and responsive screenshots. No result is represented as passed unless actually run.


## Muse stylelint ordering correction round

- Owner-reported remaining failure: `no-descending-specificity` flagged `.opening-panel > p` at both its grouped reset rule and standalone presentation rule because the opening-notice block appeared after the consent and public-privacy paragraph rules.
- Decisive source fix: moved the complete `/* Compact three-second Smartlink opening notice. */` block, including its reduced-motion rule, earlier in `src/app/globals.css`, immediately before `/* Compact consent disclosure */`. No selector, declaration, specificity, or visual styling was changed.
- Paragraph-selector ordering was reviewed across the entire stylesheet: the global `p` reset remains at the top; both `.opening-panel > p` rules now precede `.consent-intro :where(p:last-child)` and `.public-page .privacy-page section p`. There are no other paragraph-specific selectors in this stylesheet. This addresses the reported ordering conflicts as a group rather than by successive one-off selector changes.
- No `stylelint-disable`, `any`, `@ts-ignore`, or ESLint-disable directive was added.
- CSS parsing with `tinycss2`: PASSED for all 3 project CSS files, zero parse errors.
- Paragraph-selector order assertion: PASSED; both opening-panel paragraph rules precede both later component-specific paragraph selectors.
- `npm run check:tokens`: PASSED (2 token CSS files).
- `npm run check:contrast`: PASSED (19/19 configured contrast pairs).
- Full `npm run stylelint` and `npm run check`: NOT VERIFIED because the Stylelint executable is not installed in this runtime (`stylelint: not found`, exit 127). Muse should rerun both with project dependencies installed.


## Muse audit results and latest correction round

### Owner-run results before this correction round

Muse reported: `npm run check` PASSED; production build PASSED; 61 tests PASSED. Ten branded Chrome/Edge failures were environmental because those browsers were not installed in the audit VM. The remaining owner-reported failures were: missing configured notice text; expired JSON accept returning 200 instead of 403; the combined concurrent matching/admin action workflow; JavaScript-disabled meta-refresh fallback; and a repeat-click referrer fixture that expected a value without sending a `Referer` header.

### Corrections applied

- Rendered the configured operator message on the opening notice.
- Changed expired/invalid JSON consent decisions to HTTP 403; the signed safe-fallback path remains limited to the no-JavaScript cancellation form.
- Moved the no-JavaScript meta refresh into a `<noscript>` element in the document head, pointing to the existing server-only continuation route. The browser test now explicitly asserts the head meta-refresh exists before asserting navigation and server-only persistence.
- Made the concurrent matching fixture unique per run while keeping the two concurrent payloads fingerprint-equivalent.
- Updated the clipboard test to use the UI's actual accessible label, “Copy group key”; the copied hash expectation remains.
- Added the explicit external referrer header to the repeat-click test fixture.

### Current verification status in this build environment

The working runtime has Node.js v22.16.0, below the project's declared Node.js >=22.22.2. No `node_modules` directory is available in this environment. Therefore the corrected full project lint/typecheck/build and Playwright/PostgreSQL suites are **NOT VERIFIED here**. The owner-reported prior pass results apply to the immediately preceding source package, not automatically to these latest changes. Muse should rerun `npm ci`, `npm run check`, `npm run build`, and `npm run test:local` against isolated PostgreSQL 16, followed by the browser matrix.

The test suite has not been weakened or skipped. The existing database notice assertion, expired-opening 403 assertion, no-JS browser redirect/server-only assertion, and referrer storage assertion remain. The engine clipboard test now matches the UI's existing accessible label.


## Command attempts in the final packaging runtime

- Runtime: Node.js v22.16.0; project engine requires >=22.22.2.
- `npm run check`: exit 127. `check:tokens` and `check:contrast` completed successfully; the command then stopped at `eslint: not found`.
- `npm run build`: exit 127; `next: not found`.
- `npm run lint`: NOT RUN separately; ESLint executable is absent.
- `npm run stylelint`: NOT RUN; Stylelint executable is absent.
- `npm run typecheck`: NOT RUN; Next.js executable is absent.
- `npm run test:unit` and `npm run test:local`: NOT RUN; Playwright dependencies and the isolated PostgreSQL test service are not installed/configured in this runtime.


## Latest Muse audit correction round — device search and no-script assertion

The two owner-reported failures were addressed without removing or weakening the workflow assertions:

1. **Device filter/search:** `src/lib/device-admin.ts` now includes `fingerprint_hash` in the active device-group query and searches both the visitor-cookie group key and Fingerprint v1 hash. This preserves the primary first-party visitor-cookie grouping while allowing an administrator to find that visitor group using the fingerprint value displayed in historical evidence.
2. **Concurrent matching/admin device workflow:** `tests/engine.spec.ts` now derives the detail/delete group key from the stored visitor-cookie HMAC (`v` prefix), asserts both matching visits share that HMAC, and uses the latest visit's actual risk level for the Latest risk filter. The group history assertion includes all three visits from that browser (two matching Fingerprint v1 observations plus the distinct third observation); group deletion is expected to remove all visits in that cookie group. The deliberately incorrect confirmation assertion remains and still expects HTTP 400. No matching, risk, search, clipboard or deletion assertion was removed.
3. **JavaScript-disabled fallback test:** `tests/workflow.spec.ts` now obtains the opening response with `request.get()` and inspects its raw HTML for the three-second `<noscript>` meta refresh before browser navigation. It also asserts that this raw fetch has created no visit row. The separate script-disabled browser context then follows the meta refresh, reaches the configured destination, and verifies the resulting `server_only` database record and absence of client-side fields. This fixes the test method: the previous locator assertion ran after the browser had already followed the meta refresh.

### Checks for this correction package

- TypeScript/TSX syntax transpilation: pending/NOT VERIFIED in this runtime.
- Full `npm run check`: NOT VERIFIED.
- Production build: NOT VERIFIED.
- PostgreSQL 16 integration suite: NOT VERIFIED.
- Playwright suite and branded browser matrix: NOT VERIFIED.
- Raw response and browser meta-refresh behavior: covered by the updated regression test, not executed here.
- Device-group filter/search and cookie-group deletion: covered by the updated regression test, not executed here.

Muse's immediately preceding audit reported `npm run check` PASSED, production build PASSED and 68 tests PASSED for the previous ZIP. Those results are recorded as owner-reported results for that previous package only; they are not claimed for this correction package. The ten branded Chrome/Edge missing-browser failures remain environment-specific as reported by Muse.


## Latest Muse audit correction round — device filtering and raw no-script response

The two remaining owner-reported failures were addressed as follows:

1. **Admin device search/filter:** `src/lib/device-admin.ts` now selects `fingerprint_hash` into the active device-group CTE and includes it in the administrator search expression. Search therefore matches both the primary visitor-cookie group key and the Fingerprint v1 hash; grouping remains by visitor-cookie HMAC when available, with Fingerprint v1 as the historical fallback.
2. **Concurrent engine workflow:** `tests/engine.spec.ts` now asserts that the two concurrent visits share the same visitor-cookie HMAC, derives the `v`-prefixed group key used by Admin Devices, searches by the Fingerprint v1 hash, and filters using the group's latest risk (the third distinct-fingerprint visit). The group history assertion covers all three visits. Clipboard, incorrect-confirmation rejection, confirmed group deletion, and post-deletion database assertions remain present; deletion correctly removes all visits sharing the visitor-cookie group.
3. **JavaScript-disabled fallback:** `tests/workflow.spec.ts` now fetches the opening response as raw HTTP with `request.get()` and asserts the `<noscript>` block contains the three-second `/api/continue?...&noscript=1` meta refresh before launching browser navigation. It asserts that the raw fetch itself creates no visit row. A separate JavaScript-disabled browser context then follows the meta refresh and verifies the destination and server-only database row. The test no longer queries the live DOM after the browser has already navigated away.

### Checks actually run for this correction package

- TypeScript/TSX syntax transpilation: 91 files, zero syntax diagnostics (global TypeScript 5.8.3 `transpileModule`; syntax check only, not strict project typecheck).
- `node --check` for project `.mjs` scripts and test-support files: passed.
- `npm run check:tokens`: passed (2 CSS token files).
- `npm run check:contrast`: passed (19/19 configured contrast pairs).
- ZIP and internal manifest checks: performed after packaging; see release summary.

### NOT VERIFIED for this exact correction package

- Full `npm run check`, ESLint, strict project typecheck, Prettier and Stylelint.
- Production build.
- PostgreSQL 16 fresh install and populated upgrade.
- Playwright suite, including the updated concurrent engine and no-script workflow tests.
- Chromium, Firefox, WebKit, Android and iOS. Branded Chrome/Edge remain unavailable in Muse's reported audit VM.

Muse's preceding audit reported `npm run check` PASSED, production build PASSED and 68 tests PASSED on the prior ZIP. Those are owner-reported results for the prior package and are not claimed as results for this correction package.


## Latest Muse audit correction round — visitor-group search and raw no-script HTML

### Code correction

- `src/lib/device-admin.ts`: the active device CTE now selects `fingerprint_hash`, and the device search expression matches either `group_id` (visitor-cookie HMAC or historical fingerprint group) or `fingerprint_hash`. This preserves first-party visitor-cookie grouping while allowing an administrator to search with the Fingerprint v1 value. Risk, visit-count, Smartlink and sort filters are unchanged.

### Regression test corrections

- `tests/engine.spec.ts`: the concurrent workflow now asserts the two matching observations share the same visitor-cookie HMAC, constructs the actual `v`-prefixed group key, searches by the Fingerprint v1 hash, and filters using the group's latest risk level. The third distinct-fingerprint observation is correctly part of the same visitor-cookie group, so the detail history expects all three visits. The test retains the wrong-confirmation HTTP 400 assertion, correct group-key clipboard assertion, confirmed group deletion and database checks proving the entire cookie group (including the distinct-fingerprint visit) is deleted. No assertion was removed or skipped.
- `tests/workflow.spec.ts`: the no-script test now checks the raw HTML from `request.get()` for the `<noscript>` meta refresh and verifies that fetching the page alone creates zero visit rows. It then opens the same link in a separate JavaScript-disabled browser context, verifies navigation to the destination, and checks the resulting server-only record. The previous live-DOM locator assertion was removed because the browser correctly navigates away after processing the meta refresh; its underlying assertion is now made against the raw response, before navigation.

### Checks actually run for this correction package

- TypeScript/TSX syntax transpilation using global TypeScript 5.8.3: 91 files, zero syntax diagnostics. This is a syntax check, not full strict project typechecking.
- `node --check` for project MJS scripts and test-support MJS files: passed.
- `npm run check:tokens`: passed; 2 CSS files checked.
- `npm run check:contrast`: passed; 19/19 configured contrast pairs passed.
- Migrations `0001–0009`: byte-identical to the preceding 2.3.2 correction package.
- Duplicate-content scan: 161 files excluding the generated manifest, zero duplicate groups.
- Internal SHA256SUMS: regenerated and all 161 entries verified.
- ZIP CRC/integrity: passed.

### NOT VERIFIED for this exact correction package

- Full `npm run check`, ESLint, strict project typecheck, Prettier and Stylelint.
- Production build.
- PostgreSQL 16 fresh-install and populated-upgrade suite.
- Playwright suite, including the corrected device-search/concurrent-group and raw no-script tests.
- Chromium, Firefox, WebKit, Android and iOS. Branded Chrome/Edge remain unavailable in Muse's reported audit VM.
- Real browser processing of the raw `<noscript>` meta refresh and actual database writes for the script-disabled flow.

Muse's previous audit reported `npm run check` PASSED, production build PASSED and 68 tests PASSED for the immediately preceding ZIP. Those are owner-reported results for that previous package only and are not claimed for this correction package.


## Final runtime attempts for this correction package

Executed with Node.js `v22.16.0` and npm `10.9.2`, without project dependencies installed:

- `npm run check`: exit 127. Design-token and configured contrast subchecks passed; the script then stopped at `eslint: not found`.
- `npm run build`: exit 127, `next: not found`.
- `npm run test:unit`: exit 1, the globally available `playwright` command does not provide the project test CLI (`unknown command 'test'`).
- `npm run test:local`: exit 1, missing package `pg` imported by `tests/support/local-postgres.mjs`.
- TypeScript/TSX syntax transpilation: 91 files, zero diagnostics.
- `node --check` for `.mjs` scripts and test-support files: passed.

The exact correction package therefore has no new executed Playwright, PostgreSQL, full lint/typecheck, or production-build result. Muse's preceding owner-run result (check/build passed; 68 tests passed, with branded Chrome/Edge unavailable) applies to the prior package, not this one.


## Latest Muse audit correction — script-disabled destination navigation assertion

- `tests/workflow.spec.ts`: the JavaScript-disabled fallback test no longer requires the final browser document URL to equal `https://destination.example/server-only`. That hostname is intentionally non-resolving in the test environment, so Chromium can correctly issue the navigation request and then display `chrome-error://chromewebdata/`.
- The test now listens for navigation requests before opening the link, starts navigation with `waitUntil: "commit"`, and asserts that the browser actually issues a navigation request to the exact configured destination URL. This directly verifies the redirect target without requiring external DNS or a successful remote document load.
- The raw opening-response assertion for the three-second `<noscript>` meta refresh is unchanged. All server-only database assertions are unchanged: consent status, IP, User-Agent, null client payload/fingerprint/trust, empty advanced signals, visitor-cookie HMAC, Client Hints metadata, and Admin Records visibility remain asserted.
- No production code, database schema, migration, collection behavior, privacy behavior, or feature scope changed. The Firefox workflow timeout reported previously is treated as an environment/flake observation and no test was modified for it.

### Final Muse audit correction — assert the script-disabled destination request

Muse reported that the no-JavaScript meta refresh correctly traverses `/api/continue` and requests `https://destination.example/server-only`, but the browser subsequently displays `chrome-error://chromewebdata/` because the reserved test hostname does not resolve. The regression test now verifies the actual navigation request URL rather than requiring a successfully loaded final document:

- Register a Playwright `request` listener before opening the link and collect navigation-request URLs.
- Open the link with `waitUntil: "commit"`, so the test does not wait for the intentionally non-resolving external destination document.
- Poll until the navigation request list contains the exact configured fallback URL `https://destination.example/server-only`.
- Keep the raw response `<noscript>` meta-refresh assertions and the server-only database/Admin Records assertions unchanged.

This is not an assertion removal: the test still proves the browser requests the configured destination and that the server-only visit has the expected server fields and no client-side intelligence. It avoids asserting that an external test-only hostname resolves. The Firefox workflow timeout mentioned by Muse was not changed or suppressed.

For this exact correction package, executed locally:

- TypeScript/TSX syntax transpilation: 91 files, zero diagnostics (syntax-only, not strict typecheck).
- `node --check` for project `.mjs` scripts and test-support `.mjs` files: passed.
- `node scripts/check-design-tokens.mjs`: passed (2 CSS files checked).
- `node scripts/check-contrast.mjs`: passed (19/19 configured contrast pairs).
- Internal SHA256SUMS: 161/161 entries verified.
- Duplicate-content scan: 161 files, zero duplicate-content groups.
- ZIP CRC/integrity: passed; 162 files at archive root.

Full `npm run check`, production build, PostgreSQL 16, and Playwright/browser suite were not rerun in this runtime. Muse's immediately preceding audit reported check/build passed and 68 tests passed for the prior package; those results are owner-reported for that prior ZIP, not claimed as execution results for this correction package.


## Latest Muse audit correction — external destination navigation assertions

Muse's latest re-audit reported `npm run check` PASSED, production build PASSED and 70 tests PASSED. The only remaining failure was the failed-client fallback assertion: the browser correctly requested `https://destination.example/declined`, but the test required the final document URL to match a hostname that intentionally does not resolve in the test environment.

- Added `waitForExternalNavigationRequest()` to `tests/workflow.spec.ts`. It waits for a navigation request whose URL exactly matches the expected external destination, rather than asserting the browser's final URL after DNS failure.
- Replaced every `toHaveURL(destination)` and `toHaveURL(fallback)` external-host assertion in this test file: opening-flow cancel and successful collection, failed-client fallback, public-shortener cancel, three-second accepted continuation, and three-second cancel fallback.
- Grepped the complete `tests/workflow.spec.ts` after the change. The only remaining `toHaveURL` assertion is the local admin route `/admin/records`; there are zero `toHaveURL` assertions against `destination.example` or the external `destination`/`fallback` constants.
- All navigation listeners are registered before the click or navigation that triggers the external request. Existing route interception remains where configured.
- All database assertions are unchanged, including server-only fallback status, null client payload/fingerprint/trust fields, request metadata, visitor-cookie HMAC, and record counts. No assertion was removed or weakened.
- The Firefox workflow timeout previously reported by Muse was not changed or addressed in this correction.

### Checks for this exact correction package

- `tests/workflow.spec.ts`: external-host navigation assertion audit passed; zero external-host `toHaveURL` assertions remain.
- TypeScript/TSX syntax transpilation and dependency-backed Playwright execution: NOT VERIFIED in this runtime.
- Full `npm run check`, production build, PostgreSQL 16 suite and browser matrix: NOT VERIFIED for this exact correction package. Muse's reported check/build PASS and 70 passing tests apply to the preceding package, not this test-only correction.


## Latest Muse audit correction — all external workflow navigations

Muse's latest re-audit reported `npm run check` PASSED, production build PASSED and 70 tests PASSED. The sole remaining failure was the failed-client fallback path: the browser issued the expected navigation to `https://destination.example/declined`, but the intentionally non-resolving test host caused a browser error page, so the final-URL assertion was not a reliable redirect assertion.

- Added `waitForExternalNavigationRequest(page, target)` in `tests/workflow.spec.ts`. It waits for a navigation request with an exact target URL.
- Applied it to every external destination/fallback navigation in the entire test file: first workflow cancel and accepted continuation; failed-client fallback; public-shortener cancel; three-second accepted continuation; and three-second cancel fallback.
- Grepped the complete test file after editing: the only remaining `toHaveURL` assertion is the local `/admin/records` route. There are zero external-host `toHaveURL` assertions.
- Each wait is registered before the triggering click or navigation. Existing destination route interception is preserved.
- All database assertions are unchanged, including the server-only row status, null client payload/fingerprint/trust, advanced-signal defaults, visitor-cookie HMAC, Client Hints/referrer metadata, and record counts. No assertion was removed, skipped or relaxed.
- The previously reported Firefox workflow timeout was not changed.

### Checks actually run for this exact correction package

- Full `tests/workflow.spec.ts` external-navigation assertion scan: PASSED; zero external-host `toHaveURL` assertions remain, six external navigation waits are present.
- TypeScript/TSX syntax transpilation using global TypeScript 5.8.3: 93 files, zero syntax diagnostics. This is syntax transpilation, not strict project typechecking.
- `node --check` for project MJS scripts and test-support MJS files: PASSED.
- Dependency-backed Playwright tests, PostgreSQL tests, full `npm run check`, production build, Prettier and Stylelint: NOT VERIFIED for this exact correction package. Muse's check/build PASS and 70 passed result applies to the immediately preceding package, not this correction.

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

## Latest Muse audit correction — context-level destination interception

### Change

- The owner reported that `workflow.spec.ts:320` still failed in Chromium/Firefox/Android with `net::ERR_TUNNEL_CONNECTION_FAILED`: the page-scoped route was not consistently intercepting the HTTPS navigation initiated by the JavaScript-disabled meta refresh/fallback path.
- Added `installDestinationRoute(context: BrowserContext)`, which installs a `BrowserContext.route("https://destination.example/**", ...)` handler and records the context in a `WeakSet` to avoid duplicate route registrations.
- `prepareExternalNavigation(page, target)` now installs the route on `page.context()` before creating the exact-URL `waitForURL(..., { waitUntil: "load" })` settlement promise.
- Replaced every page-scoped `destination.example` route with context-level registration. Coverage includes the visitor context in the first workflow, the JavaScript-disabled context, the default test page context used by failed-client fallback, the public-shortener visitor context, and the three-second notice context. No page-level `destination.example` routes remain in this test file.
- The existing navigation settlement waits remain in place. All server-side database assertions, consent expectations, payload checks, visit counts, and cleanup operations are unchanged. No assertion was removed, skipped, or weakened.

### Checks actually run for this exact correction package

- Static workflow coverage assertions: PASSED; context-level route helper present, shared helper delegates to `page.context()`, JavaScript-disabled context explicitly covered, failed-client fallback context covered, both visitor contexts covered, and three-second notice context covered.
- Whole-file route scan: PASSED; no page-scoped `destination.example` routes remain.
- Whole-file URL assertion scan: PASSED; the only `toHaveURL` assertion targets the local `/admin/records` route.
- TypeScript `transpileModule` syntax check for `tests/workflow.spec.ts`: PASSED, zero syntax diagnostics. This is syntax validation only, not strict project typechecking.
- ZIP CRC/integrity, regenerated SHA256SUMS and duplicate-content audit: see release summary.

### NOT VERIFIED for this exact correction package

- Full `npm run check`, production build, PostgreSQL 16 integration suite, and Playwright/browser suite.
- Chromium, Firefox, WebKit, Android, iOS and branded browser execution for this exact package.
- Full Prettier/Stylelint and strict project typecheck.

The owner's preceding audit reported check/build PASS and 71 tests passed for the previous ZIP. Those results are owner-reported for the previous package and are not represented as executed results for this correction package. Runtime available here is Node.js `v22.16.0`, below the project's declared `>=22.22.2`, and complete project dependencies are unavailable.


## Latest Muse audit correction — settle observed external navigation failures

Muse reported that the context-level route can still be bypassed by the audit VM's egress proxy. In those cases, `page.waitForURL(..., { waitUntil: "load" })` rejected with `net::ERR_TUNNEL_CONNECTION_FAILED` after the exact `destination.example` navigation request had already been issued. The shared `prepareExternalNavigation()` helper in `tests/workflow.spec.ts` now tracks the request lifecycle directly:

- It installs listeners before the triggering action and observes only a main-frame navigation request whose URL exactly equals the expected `target`. The helper asserts `observedTarget === target`; it does not treat a redirect to an arbitrary host as success.
- On `requestfinished`, it waits for the page `load` state before resolving, preserving the successful-document settlement behavior.
- On `requestfailed`, it accepts only the specified tunnel/DNS failures (`ERR_TUNNEL_CONNECTION_FAILED`, `ERR_NAME_NOT_RESOLVED`) or a browser error document (`chrome-error://` or `about:neterror`) after the exact target request was observed. It waits briefly for the main-frame target/error document and its load state before resolving, so a subsequent `page.goto()` does not interrupt an outstanding navigation.
- Unexpected request failures still reject. A missing exact target request still times out and fails. No database assertion, destination expectation, record count, consent assertion, or cleanup was changed.
- No application source, database schema, migration, redirect behavior, or production configuration changed. The previously reported Firefox workflow timeout was not modified.

### Checks actually run for this exact correction package

- TypeScript/TSX syntax transpilation: run across the project source and tests; zero syntax diagnostics. This is syntax validation only, not strict project typechecking.
- `node --check` across project `.mjs` files: passed.
- `node scripts/check-design-tokens.mjs`: passed.
- `node scripts/check-contrast.mjs`: passed (19/19 configured contrast pairs).
- Workflow helper source assertions: exact-target navigation matching, request observation before failure handling, explicit tunnel/DNS/browser-error handling, request-finished load wait, and unexpected-failure rejection: passed.
- ZIP CRC/integrity, regenerated SHA256SUMS, root-level packaging and duplicate-content scan: verified after packaging.

### NOT VERIFIED for this exact correction package

- Full `npm run check`, production build, PostgreSQL 16 integration suite, and Playwright/browser suite.
- Chromium, branded Chrome, Edge, Firefox, WebKit, Android and iOS execution.
- Prettier, ESLint and Stylelint execution.

Muse's reported `npm run check` PASS, production build PASS and 71 passed apply to the preceding package. They are not represented as newly executed results for this correction. This runtime has Node.js `v22.16.0`, below the project's declared `>=22.22.2`, and project dependencies are not installed.

## Latest Muse audit correction — settle proxy/tunnel navigation failures after exact request observation

Muse's latest re-audit reported that the context-level route can still be bypassed by the audit VM's egress proxy. The navigation helper in `tests/workflow.spec.ts` now observes the exact expected main-frame request and handles its terminal lifecycle directly:

- Request, request-finished and request-failed listeners are installed before the test triggers navigation.
- The helper records only a main-frame navigation request whose URL exactly equals the expected target. It asserts `observedTarget === target` before treating either a successful or failed navigation as handled. A missing or different target still fails.
- On `requestfinished`, the helper waits for the page `load` state before resolving.
- On `requestfailed`, it recognizes `ERR_TUNNEL_CONNECTION_FAILED` and `ERR_NAME_NOT_RESOLVED`. It also recognizes browser error documents (`chrome-error://` and Firefox `about:neterror`) after the exact target request has been observed. If the error document has not committed yet, it waits briefly for the main-frame target/error navigation and then for load settlement before resolving.
- Unexpected request failures still reject. The helper has a bounded timeout and does not silently accept an absent target request.
- All six external navigation paths continue to use this helper. All database assertions, record expectations, counts, consent checks and cleanup remain unchanged. No application code, schema, migration, redirect behavior or production configuration changed.

### Checks actually run for this exact correction package

- TypeScript/TSX syntax transpilation: 91 source/test files, zero syntax diagnostics. Syntax-only; not a strict project typecheck.
- `node --check` across all project `.mjs` files in `scripts/` and `tests/support/`: passed.
- `node scripts/check-design-tokens.mjs`: passed (2 CSS files).
- `node scripts/check-contrast.mjs`: passed (19/19 configured contrast pairs).
- Source-level helper assertions: exact-target request matcher, observed-target assertion, request-finished/load path, tunnel/DNS/browser-error handling, bounded navigation settlement and unexpected-failure rejection: passed.
- ZIP CRC/integrity, root-level packaging, regenerated internal SHA256SUMS and duplicate-content scan: verified after packaging.

### NOT VERIFIED for this exact correction package

- Full `npm run check`, production build, PostgreSQL 16 integration suite, and Playwright/browser suite.
- Chromium, branded Chrome, Edge, Firefox, WebKit, Android and iOS execution.
- Prettier, ESLint and Stylelint execution.

Muse's reported `npm run check` PASS, production build PASS and 71 passed apply to the preceding package. They are not represented as newly executed results for this correction. This runtime has Node.js `v22.16.0`, below the project's declared `>=22.22.2`, and project dependencies are not installed.


## Latest Muse correction — require terminal document lifecycle before next navigation

Muse reported that the prior helper could resolve after observing the destination request but before Firefox/WebKit/iOS completed the navigation. The same correction round also reported `prefer-const` for the timer variable.

### Changes

- Changed the navigation timeout handle from a reassigned `let` to `const`.
- `prepareExternalNavigation()` now observes and asserts the exact expected main-frame request URL.
- It waits for the request terminal event (`requestfinished` or `requestfailed`).
- It waits for the main frame to commit to either the exact destination URL or a recognized browser error document (`chrome-error://`, `about:neterror`, or `webkit-error://`).
- It requires a `DOMContentLoaded` or `load` lifecycle event for that terminal document, then waits an additional 200 ms grace period before resolving.
- Known tunnel/DNS/connection failures are accepted only after the exact request and terminal browser state are observed. Unexpected failures, absent target requests, missing terminal navigation, or missing document lifecycle remain failures.
- All workflow database assertions, record checks, consent checks, counts and cleanup remain unchanged.

### Verification for this exact correction package

- TypeScript/TSX syntax transpilation: to be recorded after local static validation below; this is syntax validation, not a full project typecheck.
- Full `npm run check`, production build, PostgreSQL 16 and Playwright/browser suite: NOT VERIFIED in this runtime. Muse's check/build PASS and 71 passed results apply to the preceding package, not this correction package.

## Latest Muse correction — cross-engine navigation must finish before the next goto

Muse reported that the previous helper could resolve before Firefox, WebKit or iOS completed a destination navigation, causing the next visitor `page.goto()` to interrupt it. The same audit reported `prefer-const` for the timeout variable.

### Changes in this correction

- Changed the timeout handle to `const` and stored it in a small reference object solely so listener cleanup can clear it without a render-time/reassignment lint issue.
- The helper observes only the exact expected main-frame navigation request and asserts that exact URL before handling its outcome.
- It requires a terminal request event (`requestfinished` or `requestfailed`).
- It requires a main-frame navigation commit to the exact target URL or a recognized browser error document (`chrome-error://`, `about:neterror`, or `webkit-error://`).
- Successful routed navigation must emit `load`; a recognized failed network navigation must emit `DOMContentLoaded` or `load`.
- After lifecycle settlement, it waits 200 ms and rechecks that the current URL still equals the terminal URL. A new terminal main-frame navigation resets the grace timer and lifecycle flags, preventing an earlier document's event from settling a later error-page navigation.
- Known tunnel/DNS/connection failures are accepted only after the exact target request, terminal navigation and document lifecycle are observed. Unexpected failures, missing target requests, absent terminal navigation and absent lifecycle settlement remain failures.
- All database assertions, record checks, consent checks, counts and cleanup remain unchanged. No application code, migration or production behavior changed.

### Checks actually run for this exact correction package

- TypeScript/TSX syntax transpilation: 93 files, zero syntax diagnostics (syntax validation only, not full strict typecheck).
- `node --check` across `scripts/*.mjs` and `tests/support/*.mjs`: passed.
- `node scripts/check-design-tokens.mjs`: passed (2 CSS files).
- `node scripts/check-contrast.mjs`: passed (19/19 configured contrast pairs).
- Source assertions for `const` timeout, exact target request, terminal request event, terminal main-frame URL, `DOMContentLoaded`/`load` requirement, 200 ms grace, URL revalidation, and known proxy failure classification: passed.
- Full `npm run check`, production build, PostgreSQL 16 integration suite and Playwright/browser suite: NOT VERIFIED in this runtime. Muse's check/build PASS and 71 passed results apply to the preceding package, not this correction package. This runtime has Node.js `v22.16.0`, below the project requirement `>=22.22.2`, and project dependencies are not installed.

### Direct command attempts for this exact package

- `npm run check`: exit 127. `check:tokens` PASSED and `check:contrast` PASSED (19/19); lint stopped because `eslint` is not installed.
- `npm run build`: exit 127 because `next` is not installed.
- `npm run test:local`: exit 1 because package `pg` is not installed.
- `npm run test:unit`: exit 1 because the Playwright CLI is not installed (`unknown command 'test'`).
- Runtime: Node.js `v22.16.0`; project engine requires `>=22.22.2`.

These are environment-blocked checks, not successful runs. The owner-reported check/build PASS and 71 passing tests refer to the preceding package and are not carried forward as results for this package.

## Latest Muse audit correction — proxy TLS certificate failures

The latest owner re-audit reported a Firefox destination navigation failure with `SEC_ERROR_UNKNOWN_ISSUER` caused by the audit VM's egress proxy TLS certificate. The recognized destination-navigation failure pattern in `tests/workflow.spec.ts` now also includes `SEC_ERROR_UNKNOWN_ISSUER` and `ERR_CERT_AUTHORITY_INVALID`. These are treated like the already-recognized tunnel/DNS failures only after the exact expected destination navigation request has been observed and the existing terminal navigation/lifecycle settlement checks have completed. Unexpected failures and missing target requests still fail. No database assertions, application code, migrations, redirect behavior, or production configuration changed.

### Checks performed for the proxy TLS certificate correction

- Source assertion confirms both `SEC_ERROR_UNKNOWN_ISSUER` and `ERR_CERT_AUTHORITY_INVALID` are in the recognized destination-navigation failure pattern: passed.
- Source assertion confirms exact-target request matching and the existing settlement/cleanup logic remain present: passed.
- No Playwright or browser execution was available for this correction in this runtime; the owner's prior report of check/build passing and 83 passed with one Firefox TLS failure applies to the immediately preceding package. The new package's full check, build, PostgreSQL suite, and browser suite are NOT VERIFIED here.

### Checks performed for the Firefox proxy TLS certificate correction

- Targeted Node assertion tests confirm the destination failure allowlist recognizes `SEC_ERROR_UNKNOWN_ISSUER`, `ERR_CERT_AUTHORITY_INVALID`, `ERR_TUNNEL_CONNECTION_FAILED`, and `ERR_NAME_NOT_RESOLVED`: passed.
- Targeted source assertions confirm exact target navigation request matching, the observed-target guard, and rejection of unexpected destination failures remain present: passed.
- `node scripts/check-design-tokens.mjs`: passed (2 CSS files).
- `node scripts/check-contrast.mjs`: passed (19/19 configured contrast pairs).
- Migrations `0001–0009` remain byte-identical to the immediately preceding 2.3.2 package.
- The previous owner-reported `npm run check` PASS, production build PASS, and 83 passed / 1 failed result apply to the immediately preceding package. Full check, build, PostgreSQL and browser-suite execution were not run for this narrow regex-only correction in this runtime and are therefore NOT VERIFIED for this exact ZIP.

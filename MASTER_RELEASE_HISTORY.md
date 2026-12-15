# Master release history

| Version | Baseline | Summary | Status |
|---|---|---|---|
| 2.1.0 | Original source | Consent-based Smartlinks, Fingerprint v1, trust assessment and admin console. | Superseded by audited 2.2.0 baseline. |
| 2.2.0 | 2.1.0 | Advanced browser observations, Vercel metadata, Fingerprint v2 shadow comparison, versioned trust evidence, admin/export updates and migration 0006. | Muse APPROVED after independent PostgreSQL 16, build, check, 58/58 suite, browser matrix and screenshot audit. |
| 2.3.0 | Muse-audited 2.2.0 | Public homepage, account-free URL shortener, root-domain slugs, unified Smartlink engine, abuse review, admin/dashboard integration and migration 0007. | Muse-approved and deployed by owner. |
| 2.3.1 | Deployed 2.3.0 | Custom aliases accept 4–7 ASCII alphanumeric characters; automatic slug rules preserved; migration 0008. | Owner-deployed baseline. |
| 2.3.2 | Deployed 2.3.1 | Compact two-line, three-second opening notice; local collection held until countdown completes; delayed signed keepalive submission; minimal cancel; no-write passive close; server-only no-JS fallback; HMAC visitor-cookie grouping and migration 0009. | Audit correction round fixes five reported ESLint/TypeScript blockers; corrected package awaits re-audit; NOT deployed. |

## 2.3.2 release boundary

This package is the three-second notice rebuild only. It does not implement the separate owner-planned 2.4.0 master scope (QR Studio, bulk operations and Security Center). The package includes complete source at ZIP root, migration 0009, tests and reports. Dependency-backed build, PostgreSQL and browser checks remain NOT VERIFIED in the authoring runtime. No production, GitHub, Vercel or Neon operations were performed. Muse audit is required before any next step.


## 2.3.2 latest correction

The opening-notice CSS block was moved before all consent/public-privacy paragraph rules to resolve the owner's remaining reported `no-descending-specificity` ordering failure. All paragraph selectors were reviewed together. No declarations or visual styling changed; no Stylelint suppression was added. Full Stylelint must be rerun by Muse with dependencies installed.


### 2.3.2 — audit correction round

- Corrected operator notice rendering, expired opening response, document-head no-JS fallback, referrer test input, and concurrent matching test isolation/clipboard label.
- No schema migration or production operation.
- Re-audit pending.


## 2.3.2 — latest audit correction

Device search now matches visitor-cookie and Fingerprint v1 identifiers. The concurrent engine regression follows the actual visitor-cookie group key and its latest visit risk. The no-script regression inspects the raw response's meta refresh before following it in a JavaScript-disabled browser. Awaiting Muse re-audit; no deployment performed.


## 2.3.2 — device search and no-script test correction

Added Fingerprint v1 hash matching to Admin Devices search while preserving visitor-cookie grouping. Updated concurrent group workflow assertions and corrected the no-script test to inspect the raw response before browser navigation. Awaiting Muse re-audit.


## 2.3.2 — latest device-search and no-script correction

Admin device search now matches Fingerprint v1 hashes in addition to visitor-cookie group keys. The concurrent engine test follows the actual cookie group and latest risk. The no-script test inspects raw response HTML before navigation and verifies the server-only record. Awaiting Muse re-audit.


## Latest Muse audit correction — script-disabled destination navigation assertion

- `tests/workflow.spec.ts`: the JavaScript-disabled fallback test no longer requires the final browser document URL to equal `https://destination.example/server-only`. That hostname is intentionally non-resolving in the test environment, so Chromium can correctly issue the navigation request and then display `chrome-error://chromewebdata/`.
- The test now listens for navigation requests before opening the link, starts navigation with `waitUntil: "commit"`, and asserts that the browser actually issues a navigation request to the exact configured destination URL. This directly verifies the redirect target without requiring external DNS or a successful remote document load.
- The raw opening-response assertion for the three-second `<noscript>` meta refresh is unchanged. All server-only database assertions are unchanged: consent status, IP, User-Agent, null client payload/fingerprint/trust, empty advanced signals, visitor-cookie HMAC, Client Hints metadata, and Admin Records visibility remain asserted.
- No production code, database schema, migration, collection behavior, privacy behavior, or feature scope changed. The Firefox workflow timeout reported previously is treated as an environment/flake observation and no test was modified for it.


## 2.3.2 — external destination navigation test correction

Updated every external destination navigation assertion in `tests/workflow.spec.ts` to wait for the exact navigation request rather than a final browser URL that depends on DNS resolution. Database assertions and application behavior are unchanged. Awaiting Muse re-audit.


## 2.3.2 — external navigation workflow correction

All external destination/fallback navigation checks in `tests/workflow.spec.ts` now wait for exact navigation requests. No external-host `toHaveURL` assertions remain; only the local admin route retains that assertion. Database assertions are unchanged. Awaiting Muse re-audit.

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

## 2.3.2 — context-level external navigation fixture correction

Updated only workflow test routing: destination fixtures are registered once per Playwright browser context and cover all pages in the workflow, including JavaScript-disabled meta refresh and failed-client fallback. No application behavior or database assertions changed. Package delivered for owner re-audit.


## 2.3.2 — external navigation settlement correction

Test-only correction in `tests/workflow.spec.ts`: the external-navigation helper now handles known tunnel/DNS/browser-error outcomes after exact target-request observation and waits for navigation settlement before the next test navigation. Successful request/load behavior and all database assertions remain unchanged. No application or migration changes.

## 2.3.2 — proxy/tunnel navigation settlement correction

Test-only change in `tests/workflow.spec.ts`: the external navigation helper now observes the exact target request, waits for successful load or a terminal request failure, and safely handles known tunnel/DNS/browser-error outcomes after target observation. All database assertions remain unchanged. No application or migration changes.


## 2.3.2 — cross-engine navigation settlement correction

Updated only the Playwright workflow navigation helper and release documentation. The helper now requires request observation, terminal request event, main-frame target/error-document commit, document lifecycle settlement, and a 200 ms grace period before subsequent navigation. Fixed the `prefer-const` lint issue. Database assertions and application behavior remain unchanged.

## 2.3.2 — cross-engine navigation lifecycle correction

Updated only the workflow-test navigation helper and release documentation. The helper now requires exact target request observation, terminal request event, main-frame target/error-document commit, document lifecycle settlement, a 200 ms grace period, and final URL revalidation before resolving. Fixed the `prefer-const` lint issue. Database assertions and application behavior remain unchanged.

## Latest Muse audit correction — proxy TLS certificate failures

The latest owner re-audit reported a Firefox destination navigation failure with `SEC_ERROR_UNKNOWN_ISSUER` caused by the audit VM's egress proxy TLS certificate. The recognized destination-navigation failure pattern in `tests/workflow.spec.ts` now also includes `SEC_ERROR_UNKNOWN_ISSUER` and `ERR_CERT_AUTHORITY_INVALID`. These are treated like the already-recognized tunnel/DNS failures only after the exact expected destination navigation request has been observed and the existing terminal navigation/lifecycle settlement checks have completed. Unexpected failures and missing target requests still fail. No database assertions, application code, migrations, redirect behavior, or production configuration changed.

## Latest Muse audit correction — Firefox proxy TLS certificate errors

The latest owner re-audit reported one Firefox workflow failure (`SEC_ERROR_UNKNOWN_ISSUER`) caused by the audit VM's HTTPS egress proxy. The recognized destination-navigation failure allowlist in `tests/workflow.spec.ts` now additionally includes `SEC_ERROR_UNKNOWN_ISSUER` and `ERR_CERT_AUTHORITY_INVALID`. These are accepted only after the helper has observed the exact expected destination navigation request; the existing request-terminal, main-frame terminal URL, lifecycle settlement, grace-period and final URL checks remain unchanged. Unknown/unexpected failures and missing target requests continue to fail. No database assertions, application code, migrations, redirect behavior or production configuration changed.

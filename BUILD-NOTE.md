# User-Agent — Stage 7 production audit candidate

Date: 2026-12-09. Owner: Sudipto Kumar. Muse runs the dependency-backed checks and supplies evidence; no production acceptance is implied by this package.

## Acceptance and provenance

- Stage 1 foundation: previously accepted; deployment/browser/performance checks remain outstanding.
- Stage 2 collection: formally pending live Neon verification, deferred by the owner until deployment.
- Stage 3 checker: accepted (Muse 48/48 Firefox/WebKit executions).
- Stage 4 admin: accepted for the local milestone (Muse 76/76); live admin operations remain outstanding.
- Stage 5 tools: accepted for the local milestone (Muse 96/96); live provider and quota checks remain outstanding.
- Stage 6 local privacy/WebRTC: accepted for the local milestone (Muse 110/110, full checks and 12-page build reported). Actual unmocked ICE/network observation not evidenced.
- Stage 7: implementation candidate, pending Muse regression and closing audit. Final production acceptance is pending live evidence.

The authoritative input available in this environment is `user-agent-stage6.zip`, SHA-256 `8f76430c4fac720759fd442aa20833ad7aefb60d4300f09ceb8fd86c7edfd6d4`. Muse's post-Prettier local tree was not uploaded. The Stage 6 archive contains 130 files; Muse restores 131 by retaining the original `public/fonts/inter-latin-400.woff2`. That font is not redistributed. Use the Stage 7 overlay on Muse's verified formatted tree, retain the font, and run the project's pinned Prettier on the affected files. Do not overwrite unrelated formatted files with the replacement archive. Counts below compare exact archived bytes, not an unavailable local formatted snapshot. This consolidated note replaces the cumulative historical note; original stage archives retain the historical records.

## Actual project scope and configuration

Next.js App Router, strict TypeScript, React, CSS Modules and shared design tokens, Lucide, Neon PostgreSQL (target Singapore ap-southeast-1), Vercel Singapore sin1. No new dependencies or migrations. Genuine 257,149-byte package lock is unchanged; SHA-256 `d3d2e8e5d5963dc0a9f2057027b26a2ba8d31ac4165297ab132f3a2eaf0a29cb`. Runtime minimum Node 22.22.2 and npm 10.9.0; use a supported Node release (including Stylelint's engine range).

Public pages: `/`, `/privacy` (Terms at `#terms`), `/tools/ip-lookup`, `/tools/dns-lookup`, `/tools/subnet-calculator`, `/tools/privacy-webrtc`. Owner pages: `/admin/login`, `/admin`, `/admin/records`. Internal API routes are not public navigation pages. No additional user-facing routes. The checker reports observed connection data and honest unavailable/unconfirmed states. Subnet calculations and explicitly started local WebRTC diagnostics remain browser-only; no STUN/TURN, remote peer, microphone, camera or diagnostic result persistence. External DNS leak, VPN bypass and independent public egress tests are NOT TESTED.

Admin uses environment email/password, timing-safe credential comparison and seven-day opaque random tokens stored as keyed hashes in Neon. SameSite Strict/HttpOnly/Secure on HTTPS; database-backed rate limiting, revocation, protected export/deletion, audit retention. No TOTP, Argon2id, email notifications or recovery codes. Rotate ADMIN_SESSION_SECRET when rotating credentials to invalidate existing sessions. Login cannot succeed without database access.

## Final audit findings

PASS denotes a specific inspected or executed check; FIXED denotes a source correction, not a full runtime verification; NOT VERIFIED denotes evidence still required.

| Item                                                      | Result       | Evidence or remaining requirement                                                                                                                                                                                                                             |
| --------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Consent proof/session binding                             | FIXED        | HMAC includes visitor token; old proofs intentionally invalidated, requiring new consent. No new cookie before agreement.                                                                                                                                     |
| Consent and collection byte/shape validation              | FIXED        | Stream-limited 256-byte consent, 2 KiB login; existing 12,000-byte collection and 1 KiB remote tool limits retained.                                                                                                                                          |
| Collection path and referrer                              | FIXED        | Only six approved pages, client and server; external referrer origin only, unknown/admin internal paths omitted.                                                                                                                                              |
| IP header trust                                           | FIXED        | Accept platform-forwarded IP only with VERCEL=1; normalize addresses, otherwise unknown. Geo/timezone platform headers gated too. Production spoof resistance must be tested.                                                                                 |
| Public IP policy                                          | FIXED        | Conservative shared IPv6 exclusions for documentation, mapped, transitional and special allocations. Not an exhaustive IANA routing check.                                                                                                                    |
| IP enrichment                                             | FIXED        | Bounded response, country/coordinate validation, free-plan security flags remain null, including cached results. Default disabled pending provider/privacy review.                                                                                            |
| Detection accuracy                                        | FIXED        | AppleWebKit no longer implies Apple hardware; arbitrary UA does not imply desktop/human. Heuristics are not proof.                                                                                                                                            |
| Export and admin display                                  | FIXED        | Export starts from first matching session; empty pagination range truthful; UTC page-view range; CSV guards extra formula starters/control characters.                                                                                                        |
| Admin authentication                                      | FIXED        | Session actor must match configured owner; password length upper bound; reuse Secure cookie policy. Rotate session secret on password rotation.                                                                                                               |
| Response cache policy                                     | FIXED        | Private no-store for proxy-matched non-sitemap/non-robots routes; live response behavior unverified.                                                                                                                                                          |
| CSP, HSTS, nosniff, permissions, frame and referrer rules | PASS         | Present by source inspection; no unsafe-inline/eval directives. Actual browser/CSP runtime NOT VERIFIED.                                                                                                                                                      |
| CSRF and parameterized SQL                                | PASS         | Same-origin guards and parameterized query paths inspected; no claim of exhaustive penetration testing.                                                                                                                                                       |
| WebRTC activation/privacy                                 | PASS         | Inherited source and Muse's 110/110 evidence, not a new real-browser run.                                                                                                                                                                                     |
| Deployment environment                                    | FIXED        | Preflight rejects placeholders and duplicate secrets, requires explicit production HTTPS canonical, checks Neon pooled TLS URL shape; preview noindex.                                                                                                        |
| Robots/sitemap                                            | FIXED        | Public routes only, no synthetic lastModified, API crawler exclusions. Production noindex not added.                                                                                                                                                          |
| SEO asset dimensions                                      | PASS         | Actual PNG headers: OG 1200x630, touch 180x180, manifest icons 192x192/512x512.                                                                                                                                                                               |
| Design tokens and contrast                                | PASS         | Standalone token check 11 CSS files; contrast 19/19.                                                                                                                                                                                                          |
| Keyboard skip target                                      | FIXED        | Main and global error main tabIndex=-1. Browser regression required.                                                                                                                                                                                          |
| Motion                                                    | FIXED        | Color/filter transitions removed; transform transition only in consent UI; reduced-motion rule retained.                                                                                                                                                      |
| Source function lengths                                   | FIXED        | Extracted network SQL parameters and required visitor-token helper. Full post-Prettier line-limit audit NOT VERIFIED.                                                                                                                                         |
| Complete WCAG 2.2 AA                                      | NOT VERIFIED | Manual keyboard, focus, zoom, reflow, screen-reader, error/focus/contrast review across states. Existing contrast script not full coverage.                                                                                                                   |
| Final visual/layout audit                                 | NOT VERIFIED | All widths 320/360/768/1280/1536/2560, actual populated admin, Hallmark/Unslop, all states.                                                                                                                                                                   |
| SEO rendered metadata                                     | NOT VERIFIED | Check canonical, title/description, OG/Twitter/JSON-LD, manifest, robots and sitemap for all routes; admin exclusions, preview noindex and 404 status.                                                                                                        |
| Production performance                                    | NOT VERIFIED | Mobile Lighthouse >=95 performance and 100 accessibility/best practices/SEO; LCP <2.5s, INP <200ms (field evidence), CLS <0.1, TBT <200ms, initial transfer <=500 KB/15 requests, JS <=100 KB gzip, CSS <=30 KB. No build or browser budget measurement here. |
| Full dependency audit                                     | NOT VERIFIED | Run npm audit --audit-level=high; no high/critical vulnerabilities permitted.                                                                                                                                                                                 |
| Full browser matrix                                       | NOT VERIFIED | Chrome/Edge/Firefox/WebKit and actual Safari/iOS; WebKit is not actual Safari.                                                                                                                                                                                |
| Database migrations and persistence                       | NOT VERIFIED | Live Neon, two migrations, consent/session/page views, idempotence, repeat updates, post-consent classifications, retention.                                                                                                                                  |
| Admin live integration                                    | NOT VERIFIED | Valid login, per-IP/account limits, cookie expiry/revocation, metrics, search, filters, UTC range, pagination, export, deletion cascade and audit expiry.                                                                                                     |
| Provider and cron                                         | NOT VERIFIED | Terms/processing review, quotas, cache isolation, DNS/PTR, actual Vercel scheduled execution and retention.                                                                                                                                                   |
| Legal/hosting eligibility                                 | NOT VERIFIED | Owner review privacy/terms drafts, lawful consent and data rights, third-party processing/transfers, Vercel Hobby eligibility; no compliance certification.                                                                                                   |

## Deployment decisions and risks

`IP_ENRICHMENT_ENABLED=0` by default (or unset). Set to `1` only after operator review of current ipwho.is terms, privacy and deployment use. The free API documents 1,000 requests/day and excludes security data; existing 900 UTC-day/30-minute application limits are not a provider guarantee. This does not disable local checker data, Vercel-provided geo information or PTR/DNS lookup after consent, but ISP/ASN and enriched location may be unavailable until enabled. Official references: https://ipwhois.io/documentation ; https://ipwhois.io/terms ; https://ipwhois.io/privacy ; https://vercel.com/docs/headers/request-headers . Free commercial-use statements do not settle the exact data-sharing/use terms for this public service. Verify Vercel's platform-injected headers in production; local forwarded headers are intentionally ignored.

Older Stage 6 consent signatures are incompatible with the new token-bound signature. Visitors must agree again, which creates a fresh token/session; no migration of old cookies. Consent still expires at 30 days; visitor session/page/consent retention is 90 days per existing timestamp semantics, daily cleanup. The stored accepted_at/consented_at timestamps are first recorded collection times, not proof issuance time. Event deduplication and collision behavior require database evidence; do not treat a 503 as proof that no write committed. Existing sessions and old records are not rewritten by this delivery. A long-lived open tab must be reloaded to re-evaluate expired consent; APIs independently reject expired proof. Provider availability, database scale and export memory/latency need load testing before production signoff.

Set `NEXT_PUBLIC_SITE_URL` to the actual Vercel HTTPS origin before production build. `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, `SESSION_SECRET`, `RATE_LIMIT_SECRET`, `CRON_SECRET` and `DATABASE_URL` remain server configuration (except the public site URL). Never expose credentials. `node scripts/check-deploy-env.mjs` checks environment shape without printing values; it is not connectivity, region, entropy or credential verification. Use independent cryptographically random secrets; remove PLAYWRIGHT_LOCAL_HTTP from deployment. Apply both migrations with `npm run db:migrate` after provisioning Neon Singapore. Review legal drafts and provider permissions first. Vercel processes infrastructure metadata separately from application consent. Do not claim pre-consent absence of platform logs.

## Verification performed in this environment

- Baseline SHA-256 and genuine lockfile verified; exact byte inventory and ZIP CRC checked at packaging.
- `node scripts/check-design-tokens.mjs`: PASS, 11 CSS files.
- `node scripts/check-contrast.mjs`: PASS, 19/19.
- Global TypeScript parser: 89 TS/TSX source files excluding .d.ts, zero syntax diagnostics.
- Standalone strict `tsc` on request-security, subnet, public-paths, collection-validation, detection, tool-dns and site-url: PASS using installed Node types. Not full project typecheck.
- 48/48 independent assertions using transpiled actual source modules (token binding, IP exclusions and header trust, collection path/referrer validation, detection, CSV, bounded JSON and same-origin). No live DB or browser.
- `node --check scripts/check-deploy-env.mjs` and `node --check scripts/migrate.mjs`: PASS. Environment preflight missing-input negative test exited 1 and synthetic valid-shape fixture exited 0.
- `npm ci --offline --ignore-scripts --no-audit --no-fund`: FAIL, EBADENGINE (Node v22.16.0; required >=22.22.2; npm 10.9.2). Full install, lint, typecheck, Prettier, Stylelint, build and Playwright NOT VERIFIED here. Do not credit the expected new test count as executed results.

## Muse closing verification sequence

Use the overlay on the known verified formatted tree, preserving original font. Inspect exact changed files, run pinned formatter on those files if needed, disclose formatting-only changes, and run:

```sh
npm ci
npm run check
npm run build
npx playwright test --project=firefox --project=webkit
npx playwright test --project=chrome --project=edge
npm audit --audit-level=high
```

Expected 63 test definitions (55 inherited + 8 new), 126 Firefox/WebKit executions. New tests cover token substitution, path/referrer validation, special-use IPs, vendor/traffic classification, oversized bodies, cache and nonce changes, skip-link focus and CSV safety. All counts are expectations until run. Check all nine user-facing routes, every API boundary, real 404 and controlled 500, headers and metadata, no pre-consent application storage/enrichment, real unmocked WebRTC/network trace and responsive state screenshots. Measure production resource budgets and Lighthouse (mobile), and perform manual accessibility and source/visual audits. For live verification, use a separate test dataset/Neon branch where feasible; redact credentials and visitor information in evidence. Test live database, actual provider, admin and cron functionality as listed above. Final acceptance requires all mandatory remaining checks or explicit owner-approved exceptions, not a narrative-only pass.

## Exact inventory versus Stage 6 archive

- Archived files: 133 (restored project 134 with retained font).
- Modified: 35. Added: 3. Removed: 0. Byte-identical: 95 archived files.

### Modified

- `.env.example`
- `BUILD-NOTE.md`
- `next.config.ts`
- `playwright.config.ts`
- `src/app/admin/records/page.tsx`
- `src/app/api/admin/export/route.ts`
- `src/app/api/admin/login/route.ts`
- `src/app/api/collect/route.ts`
- `src/app/api/consent/route.ts`
- `src/app/api/tools/lookup/route.ts`
- `src/app/global-error.tsx`
- `src/app/layout.tsx`
- `src/app/privacy/page.tsx`
- `src/app/robots.ts`
- `src/app/sitemap.ts`
- `src/app/tools/ip-lookup/page.tsx`
- `src/components/admin-login.module.css`
- `src/components/admin.module.css`
- `src/components/consent-gate.module.css`
- `src/components/consent-gate.tsx`
- `src/components/tool-results.tsx`
- `src/components/visitor-tracking-provider.tsx`
- `src/lib/admin-auth.ts`
- `src/lib/admin-csv.ts`
- `src/lib/admin-data.ts`
- `src/lib/checker-diagnostics.ts`
- `src/lib/collection-validation.ts`
- `src/lib/ip-intelligence.ts`
- `src/lib/request-security.ts`
- `src/lib/site-url.ts`
- `src/lib/user-agent-detection.ts`
- `src/lib/visitor-collection.ts`
- `src/lib/visitor-persistence.ts`
- `src/proxy.ts`
- `tests/consent.spec.ts`

### Added

- `scripts/check-deploy-env.mjs`
- `src/lib/public-paths.ts`
- `tests/final-audit.spec.ts`

## Stage 7 v2 — Closing regression reconciliation (2026-12-09)

Stage 7 Evidence Pack #1 (Muse) reports successful npm ci, full project checks
following disclosed Prettier formatting, a 12-page production build, both
synthetic deployment preflight cases, and local production-server security
header, robots and sitemap inspection. The local sitemap used the placeholder
origin because NEXT_PUBLIC_SITE_URL was unset. The deployed canonical origin
and Vercel behavior remain to be verified. Of 126 Firefox/WebKit executions,
124 passed and two failed in the same logout regression. The API correctly
returned HTTP 503 without a success claim or a cleared cookie when database
revocation failed; the test expected the former exact Cache-Control value.

Stage 7 v2 changes the strict expectation in `tests/admin.spec.ts` from
`no-store` to `private, no-store, max-age=0`, matching the final response
header observed by Muse and the existing Stage 7 proxy policy. Status, error
body and no-Set-Cookie assertions are unchanged. No production source, security
policy, dependency, migration, or test count is changed. All 63 test definitions
remain; 126 executions are expected, not yet confirmed for v2.

The exact formatted Muse tree was not uploaded. The replacement archive is
built on the original SHA-256-verified `user-agent-stage7.zip`:
`e3a1db8d6db5ea9c4f7d9ec02af2c6e7d6ce051bc048c528b78fc7a8efb30101`.
The two-file overlay is preferred for preserving Muse's locally formatted tree.
Retain the original font from that tree; the font is not redistributed here.
Against the archived baseline there are 133 archived files (134 after local
font restoration), exactly two modified files (`BUILD-NOTE.md` and
`tests/admin.spec.ts`), 131 byte-identical archived files, and no additions or
removals. `package.json` and the genuine lockfile are byte-identical.

For deployment, use the pooled Neon hostname containing `-pooler` and TLS
`sslmode=require` (or the stronger modes supported by preflight), provision the
Singapore region, and apply both migrations. Set the actual public HTTPS site
origin before building. IP_ENRICHMENT_ENABLED stays 0 until the owner approves
provider terms and processing; no provider enablement is implied by this fix.

Verification here: archive identity, exact source substitution, unchanged
production files, ZIP CRC and lockfile bytes are checked during packaging.
The standalone design token and contrast audits and changed-test TypeScript
syntax parsing are also run. Full project checks, pinned Prettier, production
build and Playwright are NOT VERIFIED for v2 in this environment. Muse should
apply the overlay, format only the affected files if needed, run `npm run check`,
`npm run build`, and the entire Firefox/WebKit suite. Stage 7 local acceptance
remains pending the corrected 126/126 regression evidence. The prior deployment
ledger remains open: live Neon and admin operations, provider and retention,
actual Vercel configuration and headers, unmocked ICE gathering, branded browser
and actual Safari/iOS tests, dependency audit, Lighthouse and performance budgets,
manual WCAG and final visual checks, and legal/hosting eligibility review.
No final production acceptance is granted by this correction.

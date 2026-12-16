# Baseline audit — CPA Smartlink Device Intelligence 2.1.0

## Source identity

- Supplied archive: `CPA-Smartlink-Device-Intelligence-2.1.0(3).zip`.
- SHA-256: `655a3b9e5058a747224979c6b47505a6e4f36326b071dd09cf23f1bf48ed7801`.
- Size: 255,303 bytes.
- Archive entries: 110.
- Archive integrity: passed.
- Source version from `package.json` and lockfile: 2.1.0.
- Stack: Next.js App Router, React, strict TypeScript, Neon PostgreSQL, Vercel.
- Project engine: Node.js `>=22.22.2`.

## Architecture inspected

- Next.js route tree: root route that redirects into the existing admin flow, legacy `/s/[slug]` Smartlink route, separate consent/collection API routes, authenticated admin console, admin API routes and retention maintenance endpoint.
- Authentication: existing administrator session and request security modules.
- Consent flow: server-issued one-use grant; Accept then calls the collector; Decline records the minimal decision and uses the configured fallback.
- Smartlink resolution: existing server-side active-link policy and destination validation; no separate public shortener database.
- Collection pipeline: bounded payload validation, request User-Agent and trusted Vercel IP handling, rate limiting, one-use proof, transactional visit insert and duplicate history.
- Fingerprint: existing HMAC Fingerprint v1.
- Trust: existing server-side 0–100 score with positive/negative reasons.
- Admin: Dashboard, Smartlinks, Devices, Records and Settings, including CSV/JSON export.
- Retention: existing per-visit expiry and scheduled cleanup.
- Database: sequential SQL migrations `0001–0005`; migration `0005_device_intelligence.sql` contains the 2.1.0 device-intelligence schema and declined-row CHECK constraint.
- Tests: logic/unit tests, database/engine tests, workflow/Playwright tests and a local PostgreSQL test harness.
- Documentation: README, database operations and 2.1.0 completion report.

## Existing capabilities reused

The 2.1.0 baseline already contained:

- Consent page and affirmative Accept workflow.
- Decline with minimal consent-accounting storage.
- Accepted-visit collection for IP, full User-Agent, parsed browser/OS/device, screen/display, locale/time zone, hardware, WebGL, Client Hints and coarse connection values.
- Fingerprint v1 HMAC and duplicate detection across Smartlinks.
- Trust score with stored reasons.
- Configured fallback URL.
- 90-day default retention.
- Authenticated admin Dashboard, Smartlinks, Devices, Records and Settings.
- CSV export.

The 2.2.0 work therefore extends the existing collector, visit row, admin views and export path instead of creating a second analytics system.

## Baseline gaps relevant to 2.2.0

- No separately versioned Fingerprint v2 shadow comparison.
- Trust score lacked an explicit rule-version column and categorized evidence groups.
- Advanced navigator/runtime, pointer/hover, display capability, storage capability, coarse Network Information API, WebGPU and GPC/DNT observations were not represented in the accepted observation schema.
- Vercel JA3/JA4 and coarse geo metadata were not represented in the visit row.
- Admin visit detail and dashboard had no v1/v2 comparison view or advanced-signal panels.
- Consent disclosure and privacy page did not list the 2.2.0 additions.
- The existing decline CHECK did not cover the new 2.2.0 fields because they did not yet exist.

## Baseline preservation decisions

- Do not change Fingerprint v1 normalization or production duplicate behavior.
- Do not edit historical migrations `0001–0005`.
- Keep declined visits outside the collection pipeline and extend the database constraint to cover all new columns.
- Store new observations on the existing visit row so the existing expiry and deletion lifecycle applies.
- Keep v2 shadow-only and keep its HMAC out of admin responses/exports.
- Use Vercel-provided JA3/JA4 and coarse geo headers only; no external provider.
- Omit BotID because after-Accept-only injection could not be verified.
- Exclude accessibility-preference signals and all rejected fingerprinting methods.
- Stop after 2.2.0 package delivery for Muse's audit; do not start 2.3.0 before approval.

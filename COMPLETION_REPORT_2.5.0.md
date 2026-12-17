# Completion report — CPA Smartlink Device Intelligence 2.5.0 (Stages 1–3)

## Baseline and scope

- Baseline: owner-audited Stage 1 fixed ZIP supplied in this conversation. Owner reported Stage 1 `check`, `build` and 222 tests PASS before this continuation.
- Version: 2.5.0.
- Delivery: Stage 1 retained, Stage 2 free-source research queue and Stage 3 hardware signal consistency/review added.
- Forward-only migrations: `0012_device_research_matching.sql` and `0013_admin_audit_action_union.sql`; migration 0011 and migrations 0001–0010 are retained.
- No production, GitHub, Vercel, Neon or live Smartlink operations were performed.
- No paid service, paid API, account key, or third-party metered provider was added.
- No device rows, specifications or visitor observations were fabricated or seeded.

## Stage 2 queue/review implementation and source boundary

1. Added `device_research_sources`, `device_research_cache`, `device_research_candidates`, `device_research_candidate_fields` and `device_catalog_field_history`.
2. Extended `device_catalog_missing_queue` with retrying state and worker leases. A bounded cron worker claims due rows using `FOR UPDATE SKIP LOCKED`; stale leases can be reclaimed.
3. Retained the English Wikipedia MediaWiki REST adapter as a secondary-source candidate, but its required `/w/rest.php/v1/` endpoints are disallowed by current `en.wikipedia.org/robots.txt`. The worker checks robots before any page-data request and disables the source; no Wikipedia research content is fetched. No model-name inference or neighboring-model substitution.
4. Wikidata and GSMArena adapters were not added. Wikidata's Action API is under the robots-blocked `/w/` path. GSMArena has no official API; API.SH access is unofficial, API-keyed and metered, with limited monthly free credits and per-call charges beyond them. A free static dataset alternative (TechAPI) is CC BY-SA 4.0 share-alike and remains excluded pending owner license approval.
5. Every candidate retains its exact HTTPS source URL, page title, source revision date when supplied, source license when supplied, content hash, extraction note and field-level candidate value.
6. Every result remains `candidate` grade. Admin acceptance can add a value to the catalog as candidate-grade; it cannot promote it to verified/derived and cannot overwrite a different existing value.
7. Positive cache TTL is 30 days; negative/no-fact cache TTL is 7 days. Cache keys include normalized model code, source key and source version; ETag and Last-Modified metadata are retained.
8. Queue retries use exponential backoff and honor `Retry-After`. Source policy has an 8-second minimum request interval (or a longer robots.txt Crawl-delay), one request at a time and an 80-request daily budget. A crawl-delay beyond the bounded worker window pauses the source rather than bypassing it. robots.txt is checked for both REST API paths.
9. SSRF controls: source host/path allowlist, HTTPS only, no credentials, redirect validation on every hop, DNS resolution/public-IP validation and pinned addresses via the existing safe remote fetcher. Visitor input is never used as a URL.
10. The worker sends a meaningful User-Agent with `DEVICE_RESEARCH_CONTACT_URL` (or public HTTPS `NEXT_PUBLIC_SITE_URL`) as contact information. If no public HTTPS contact URL is configured, the worker does not research.

## Stage 3 implementation

1. Aggregates repeated, retained, accepted full-browser observations only; model codes must be exact User-Agent-derived values.
2. Compares four independent signal families: WebGL GPU renderer, browser logical CPU concurrency, coarse `navigator.deviceMemory` bucket, and estimated physical screen dimensions.
3. Compares only against source-backed catalog fields. Browser-only candidate fields without a source URL are not treated as hardware specifications; screen targets must be explicitly source-confirmed.
4. Produces match / ambiguous / conflict comparisons, sample counts, conservative heuristic consistency score, evidence source URL and field-specific caveats.
5. Requires at least two independent exact-compatible signals before the `corroborated` state. Any conflict routes to Admin review. Candidate-only source evidence caps the heuristic score at 55.
6. Signal matching never writes catalog values, merges model codes, claims identity proof or converts browser signals into manufacturer specifications.
7. Added Admin acknowledge/ignore actions and audit events for signal reviews.
8. Signal aggregates contain no click IDs or raw UA/IP/referrer data and expire at `last_seen_at + 90 days`; the daily worker deletes expired match rows.

## Admin experience

- Device Catalog now links to **Research & signal review** and the admin sidebar includes Catalog Research.
- The page shows queue state counts and due rows, source status/robots/request budget, pending candidate fields, source URL/date/license and per-field accept/reject actions, plus signal consistency/conflict reviews.
- Source pause/resume is supported. A source blocked by robots policy cannot be resumed from the UI.

## Preserved

- Stage 1's 30-field catalog, exact UA model-code gate, accepted-only capture, capture bindings, section exports and typed-route fix.
- 2.4.0 final18 functionality and migrations 0001–0010.
- Three-second notice implementation and consent sequence.
- Existing retention settings, historical expiry values and no historical catalog backfill; new aggregate signal reviews expire after 90 days.
- No production migration, deployment, external live research run or visitor collection was performed.

## Verification performed in this build environment

- Stage 1 owner result: `check`, `build`, 222 tests PASS (reported by owner in the handoff). One additional migration-0012 Playwright test was added in this continuation; the expanded Playwright suite was not run here.
- New Stage 2/3 pure unit tests: 17/17 PASS (`npm run test:device-research`); includes a fixture matching the current Wikipedia robots disallow rules.
- Research admin query page no longer casts `NeonQueryPromise` values to native `Promise` arrays. It awaits query thenables through `Promise.all` and validates rows through explicit typed decoders; no cast suppression is used. Targeted strict TypeScript checks for the page and worker passed using the actual database wrapper/Neon query type contract.
- New static safety audit: PASS (`node scripts/check-device-research-safety.mjs`).
- Design-token, typed-route, SQL-bind and contrast checks: see `TEST_REPORT_2.5.0.md`.
- JavaScript syntax checks for new `.mjs` scripts and core module: PASS.
- Targeted TypeScript syntax transpilation for all changed TS/TSX files: PASS; this is not the full Next.js typecheck.
- ZIP integrity and SHA256 manifest: see delivery summary.

## Verification limitations

- Runtime available here is Node 22.16.0 / npm 10.9.2; project requires Node 22.22.2+ / npm 10.9+. A dependency installation attempt in the same environment timed out after 240 seconds; `node_modules` remained incomplete. A global `tsc --noEmit` was blocked by missing type packages.
- Full `npm run check`, `npm run build`, ESLint, full-project TypeScript check, Prettier, and the existing Playwright suite were not completed. The research admin page was separately strict-typechecked against the actual database wrapper and Neon query-promise type contract; this does not replace the full project check.
- No disposable PostgreSQL server is installed, so migrations 0012–0013 and the expanded `npm run test:local` workflow were not executed against PostgreSQL.
- No live Wikipedia/Wikidata/GSMArena/TechAPI research request was made. Current Wikipedia robots policy blocks the configured REST endpoints; no alternate source was enabled without license/robots approval. See `STAGE_2_SOURCE_REVIEW_2.5.0.md`.

## Release decision

The implementation is delivered as an audit candidate, not production-approved. Run `npm ci`, `npm run check`, `npm run build`, `npm run test:local` and the full Playwright suite with Node 22.22.2+ and a disposable PostgreSQL 16 instance. Configure `DEVICE_RESEARCH_CONTACT_URL` to a public HTTPS contact page before enabling the worker. Do not migrate or deploy production until the owner independently audits and approves the package.

## Owner audit correction — administrator audit action vocabulary

The owner audit identified a migration regression: `0012_device_research_matching.sql` replaced `admin_audit_events_action_check` with only the new research actions plus a small subset of older actions. This removed previously supported values such as `mfa_enabled`, `mfa_disabled`, `session_revoked` and `sessions_revoked`.

Correction:
- Added forward-only migration `0013_admin_audit_action_union.sql`; 0011 and 0012 remain unchanged.
- Restored the complete union of the original 0002 actions, the 0007 public-shortener actions, the 0010 bulk/domain/security/quarantine/MFA/session/deletion actions, and the 0012 research/signal actions (29 total).
- Preserved existing administrator audit rows; no audit history is deleted or rewritten.
- Extended `tests/support/local-postgres.mjs` to assert the full action vocabulary, insert every allowed action, reject an unknown action, and simulate an already-migrated database carrying the incomplete 0012 constraint before applying 0013.
- Updated the migration ledger expectation from 12 to 13 entries.
- Repacked the ZIP with the application package at archive root.

The full PostgreSQL integration test is included but must be run by the owner against a disposable loopback PostgreSQL 16 server. No production database or deployment was changed.



## Final patch verification — 2026-12-17

- `node --check tests/support/local-postgres.mjs`: PASS.
- `node --check scripts/migrate.mjs`: PASS.
- Design-token, typed-route (9 assertions), SQL bind-type, WCAG contrast and device-research safety audits: PASS.
- Stage 2/3 pure unit tests: 17/17 PASS.
- Static action-set consistency: 29/29 expected audit actions appear in migration 0013 and the PostgreSQL integration test.
- The expanded `npm run test:local` was not executed: no PostgreSQL server/client is installed in this build environment. The test now explicitly covers a database that already recorded the incomplete 0012 constraint and then applies 0013.
- Full `npm run check` / `npm run build` were not rerun here. This patch changes SQL, PostgreSQL test support and documentation only; the owner reported both passed on the immediately preceding candidate.
- Archive layout verified separately: `package.json` and `package-lock.json` are at the ZIP root.

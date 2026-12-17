# Changelog — CPA Smartlink Device Intelligence 2.5.0 (Stages 1–3)

Baseline: supplied `CPA-Smartlink-Device-Intelligence-2.4.0-final18.zip`.

## Added

- Forward-only migration `0011_device_catalog.sql`.
- `deep_ua_signals` for consented full-browser visits, with exact model-code, Android Build ID, explicitly labeled firmware/PDA, security patch, SKU/CSC, WebView, Facebook/WhatsApp WA4A/Instagram app-token and app-build pairing, and vendor/chipset-token parsing.
- Model-code keyed `device_catalog` with 27 device data fields and 3 proof fields:
  - Per-field source URL, source date, evidence grade and note.
  - Evidence grades: `verified`, `derived`, `candidate`, `empty`.
  - Completeness score and missing-field list.
  - Strict same-device capture bindings linked to retained consented visit rows.
- Automatic catalog row upsert only when an exact model-code token is present in a consented User-Agent.
- Missing-field queue schema populated automatically by database triggers.
- Seven-section Admin Device Catalog with model-code search, completeness, missing fields, evidence details and JSON/CSV exports by section.
- Unit tests for deep parsing, evidence grading, no-guess behavior and migration structure.
- Database workflow test for consented catalog growth and strict capture binding.

## Evidence and privacy boundaries

- No device specifications are invented or backfilled from historical visits.
- A model suffix is retained as a suffix; it is not automatically mapped to a sales region.
- Browser `screen.width`/`screen.height` multiplied by DPR is labeled an estimated physical resolution, not a manufacturer-confirmed panel resolution.
- Logical DPI is derived as DPR × 160.
- Browser-reported CPU concurrency, device-memory buckets and WebGL renderer are `candidate`, not verified hardware specifications.
- PPI, chipset, storage, release date, codename, supported Android-version range and sales markets remain empty until sourced.
- Visitor captures have no external source URL. The source URL remains null, with capture date and evidence note recorded.
- Catalog rows are created only after the three-second notice completes and consented collection succeeds. Declined/server-only rows must keep `deep_ua_signals` empty.
- Capture-binding rows reference accepted click rows and cascade when those retained visit rows are deleted.
- The three-second notice source and behavior are unchanged.

## Not included in Stage 1

- Free-source lookup worker, cache, slow/retry queue processing and source-specific parsers.
- Hardware signal matching against catalog specifications.
- Admin source-entry/review workflow for researched catalog values.
- Any paid API or provider integration.

See `COMPLETION_REPORT_2.5.0.md` and `STAGE_2_PLAN_2.5.0.md`.

## Stage 1 owner-audit correction

- Corrected the Device Catalog page's dynamic Next.js navigation destinations to use the generated `Route` type: model-code detail links and search-preserving pagination links now pass typed route values to `Link`.
- Added `scripts/check-catalog-routes.mjs` and wired it into `npm run check` as a lightweight regression guard.
- Stage 2 and Stage 3 remain intentionally not included in this corrected Stage 1 package. Their source adapters and signal-matching rules are not represented as implemented; see `STAGE_2_PLAN_2.5.0.md`.


## Stage 2 — research queue and source policy

- Added migration `0012_device_research_matching.sql` with a leased slow queue, source registry, positive/negative cache, per-field candidate rows and field history.
- Retained the English Wikipedia MediaWiki REST adapter as secondary/candidate-only, but current robots rules disallow its `/w/rest.php/v1/` paths; the worker blocks before fetching page data.
- Wikidata and GSMArena adapters were not added because their available API/scraping paths do not meet the current robots/permission requirements. TechAPI was reviewed but not integrated pending owner approval of its CC BY-SA 4.0 share-alike license.
- Fixed four NeonQueryPromise TS2352 errors in the research admin page by awaiting query thenables and validating row shapes with explicit typed decoders; no cast suppression.
- Added source URL, source revision date when supplied, page license, extraction note, response ETag/Last-Modified, 30-day positive cache and 7-day negative cache.
- Added robots.txt checks for both REST paths, fixed HTTPS host/path allowlist, redirect revalidation, DNS resolution/IP pinning through the existing safe remote fetcher, 8-second per-host spacing (or a longer robots.txt Crawl-delay), one-at-a-time requests; a crawl-delay beyond the bounded worker window pauses the source, daily budget, Retry-After handling and exponential retries.
- Added an HTTPS contact URL requirement for the Wikimedia User-Agent. No paid provider, API key, login, or arbitrary visitor URL fetch is introduced.
- Added admin queue/source controls and per-field accept/reject. Accepted research facts remain candidate-grade and never overwrite a different catalog value.

## Stage 3 — hardware signal consistency

- Added repeat-observation aggregation for consented exact-UA model codes only.
- Added GPU renderer family/model, logical CPU concurrency, coarse RAM bucket and estimated screen-resolution comparisons against source-backed catalog fields.
- Added compatibility, ambiguity and conflict states with explicit browser-masking/scaling caveats and a conservative heuristic consistency score.
- Requires repeated observations and at least two independent exact-compatible signals for the `corroborated` state. Candidate-only source references cap the heuristic score at 55.
- Added admin acknowledge/ignore workflow and audit events. Signal matching never suggests identity as proof, auto-merges model codes, or mutates catalog specifications.
- Aggregated signal review rows expire at last-seen + 90 days and are deleted by the daily worker; no click IDs or raw UA/IP/referrer data are copied.

## 2.5.0 operational notes

- New daily cron: `/api/maintenance/device-catalog-research` at 04:00 UTC, authenticated by the existing `CRON_SECRET`.
- Configure `DEVICE_RESEARCH_CONTACT_URL` to a public HTTPS contact page (or ensure `NEXT_PUBLIC_SITE_URL` is public HTTPS) before enabling the research source.
- No active public research source is currently approved: the configured Wikipedia REST paths are robots-blocked. TechAPI is documented as a possible alternative pending owner approval of CC BY-SA 4.0 share-alike terms. See `STAGE_2_SOURCE_REVIEW_2.5.0.md`.

## Administrator audit migration repair

- Added forward-only migration `0013_admin_audit_action_union.sql` to restore the complete cumulative `admin_audit_events.action` CHECK allowlist after 0012 narrowed it.
- Preserved all historical actions from migrations 0002, 0007 and 0010, including `mfa_enabled`, `mfa_disabled`, `session_revoked`, `sessions_revoked`, domain/security/quarantine and deletion-request actions.
- Retained the three new research/signal review actions.
- Added PostgreSQL integration coverage for the complete allowlist and a simulated database that has already applied the incomplete 0012 constraint.
- Repacked the release with `package.json` and `package-lock.json` at the ZIP root.


# Completion report — CPA Smartlink Device Intelligence 2.6.0

## Delivered

- Built from the supplied 2.5.0 final candidate.
- Retained Stage 1 30-field catalog and the 2.5.0 admin audit-action repair.
- Retained Stage 2 research queue/cache/candidate review and Stage 3 hardware signal matching/conflict review.
- Retained Wikipedia MediaWiki REST source with mandatory robots checks.
- Added Wikidata official Query Service adapter. It uses exact model number P13351; ambiguous results return empty. It captures source QID URL and source revision date only when present; structured-data license is CC0.
- Added GSMArena adapter based on the supplied API-Anything pilot method. The original local HAR/spec was not supplied, so the included operation JSON is reconstructed from the pilot's documented request and selector recipe. The app runs the same fixed request/HTML recipe through the safe fetcher; it does not shell out to npx.
- GSMArena ships enabled under owner approval with a 15-second minimum interval, 4 requests/hour and 8/day. It requires a P4723-derived `model-<id>` locator and exact model-code match in the `models` row. It remains candidate-grade only; robots denial or termination automatically blocks it.
- Added per-source robots policy cache, hourly/daily request counters, source-target table, migration 0014, and Admin hourly/daily budget display.
- Added migration 0015 to enable the owner-approved GSMArena source for databases that already applied the earlier paused candidate, clear cached robots policy for a fresh check, and preserve stricter existing pacing/budgets.
- Increased worker batch maximum from two to three catalog model codes, serially, within a 42-second time budget.

## Safety controls

- HTTPS fixed host/path allowlists per adapter.
- Public DNS/IP validation and pinned connections at each redirect hop.
- Robots.txt checked before source page requests and every redirect path.
- GSMArena: 15 seconds minimum between requests, maximum 4/hour and 8/day.
- Wikidata: 10 seconds minimum, maximum 10/hour and 30/day.
- Cache: positive 30 days, empty 7 days.
- Retry-After and exponential backoff; termination cool-down; no browser fallback.
- Unknown or ambiguous values stay empty. No verified catalog fields are overwritten or auto-promoted.

## Migration

- Added forward-only `0014_research_source_adapters.sql` and `0015_enable_gsmarena_candidate_source.sql`.
- Migration 0014 adds robots policy storage, hourly counters/budgets, and exact source-target mapping. It registers Wikidata and GSMArena while retaining Wikipedia. GSMArena is enabled by owner approval with 15s/4-hour/8-day limits; migration 0015 safely upgrades earlier paused 2.6.0 candidate databases and forces a fresh robots check.
- No production migration was applied.

## Verification

See `TEST_REPORT_2.6.0.md`. Focused adapter/core/robots tests and static safety audits were run. Full Next build, PostgreSQL 16 integration and Playwright remain unverified in this environment: Node is 22.16.0 (project requirement 22.22.2+) and project dependencies are not installed.

## Deployment

No production, GitHub, Vercel, Neon, DNS or live Smartlink changes were performed. Ready for owner audit, not production-approved.

## Second owner-audit correction

- Runtime source registry now declares `source_key` and `enabled: true` for GSMArena, Wikidata and Wikipedia, and all runtime references use the canonical `source_key`.
- Migration 0014 already seeds GSMArena and Wikidata enabled; migration 0015 continues to repair prior paused installations without weakening pacing.
- PostgreSQL fresh-install expectations now deep-compare the full three-source set, including Wikidata's enabled state and budgets. Static checks verify runtime-to-migration consistency.
- Focused tests and static audits passed; full dependency-backed build and PostgreSQL integration remain pending in this environment.

## Third owner-audit correction

- Updated runtime source-seed assertions to tolerate whitespace/newlines between `source_key` and `enabled`, directly fixing the reported exit-1 regex defect.
- Confirmed multiline regex fixtures for all three sources, safety audit PASS, 26/26 focused tests PASS, and all available static checks PASS.
- `npm run format` was attempted before tests but the Prettier executable is unavailable/denied; modified files were manually formatted. Full check/build remain blocked by missing/denied ESLint and Next executables. PostgreSQL integration remains pending.

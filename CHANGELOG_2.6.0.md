# Changelog — CPA Smartlink 2.6.0

## Research adapters

- Retained the existing English Wikipedia MediaWiki REST adapter and robots policy gate.
- Added Wikidata Query Service exact model-number adapter using P13351. Captures QID/source URL, revision date when available, CC0 structured-data license, manufacturer, GPU, RAM/storage only with explicit GB unit, display resolution, and date of commercialization when explicit.
- Added GSMArena adapter based on the supplied API-Anything pilot's tier-1 request/HTML extraction shape. It uses fixed host `www.gsmarena.com`, `#specs-list tr`, `td.nfo@data-spec`, and exact token matching in the `models` row.
- GSMArena ships enabled under owner approval with conservative 15-second / 4-per-hour / 8-per-day pacing. Robots.txt is checked before device-page fetches and denial/termination blocks the source. Targets are not guessed: only an exact Wikidata model-number result with P4723 creates a `model-<id>` locator.
- GSMArena pacing: 15 seconds minimum, 4/hour, 8/day; 403/robots denial/termination stops or cools down. No browser fallback.
- Wikidata pacing: 10 seconds minimum, 10/hour, 30/day.
- Research batch maximum increased to three catalog models per serial worker run, with a 42-second budget and safe deferral.
- Added source-specific cached robots policy text and hourly counters/budgets.
- Added migration 0014 for source adapters and migration 0015 to enable the owner-approved GSMArena candidate source on both fresh and already-migrated 2.6.0 candidate databases. Migration 0015 clears stale robots cache for a fresh policy check and preserves stricter configured pacing/budgets. Existing migrations 0011–0013 remain unchanged.
- All source findings remain candidate-grade; no auto-promotion.

## Other

- Added adapter fixtures for exact model-code matching, ambiguous and capped Wikidata results, explicit units, route allowlists, and no fabricated firmware/UA evidence.
- Updated Admin source status to show hourly and daily request use.
- Updated reports and migration documentation.

## Owner-audit correction — GSMArena activation and source seed assertion

- Corrected the migration test's expected source ordering to match `ORDER BY source_key`: `gsmarena`, `wikidata_wdqs`, `wikipedia_en`. The Wikidata source is explicitly included with enabled=true and its 10/hour, 30/day budgets.
- GSMArena now seeds enabled=true in migration 0014 and migration 0015 upgrades databases that had already applied the paused candidate. Runtime robots policy remains authoritative and can automatically block the source.
- Added a PostgreSQL regression scenario that simulates the prior paused/robots-cached GSMArena row and verifies 0015 enables it, clears stale robots state and preserves stricter 20-second / 3-hourly / 5-daily administrator limits.

## Second owner-audit correction — runtime source seed consistency

- The runtime `RESEARCH_SOURCES` registry now declares the canonical `source_key` and `enabled: true` for `gsmarena`, `wikidata_wdqs`, and `wikipedia_en`. All worker paths use `source.source_key`; the previous `key` alias is removed.
- Static safety checks now require the enabled runtime seed literals and verify the corresponding enabled source rows in migrations 0012 and 0014.
- Expanded the fresh-install PostgreSQL expected source rows to assert the complete three-source set, including Wikidata, with hostname, adapter, active status, enablement, interval, hourly budget and daily budget. The expected order matches `ORDER BY source_key`.
- No migration change was necessary: migration 0014 already inserts GSMArena and Wikidata with `enabled=true`; migration 0015 remains the forward-only activation repair for previously paused candidate databases.

## Third owner-audit correction — multiline source seed assertions

- Fixed the root cause in `scripts/check-device-research-safety.mjs`: runtime source-seed assertions now use `\s*` between `source_key` and `enabled`, accepting both single-line and multiline formatting for GSMArena, Wikidata and Wikipedia.
- Kept the PostgreSQL deep-equal expectation whitespace-tolerant and verified it still includes Wikidata.
- Reformatted the three runtime source declarations as separate `source_key` / `enabled` lines and wrapped the source-key set expression.
- No migration or source pacing changes. GSMArena remains enabled with a 15-second minimum, 4/hour and 8/day budgets; robots policy can still block it.

## Owner-audit correction — escaped JSX placeholder

- Escaped the literal `model-<id>` placeholder in `src/app/admin/(console)/catalog/research/page.tsx` as `model-&lt;id&gt;` so JSX renders the intended text without interpreting `id` as an element.
- Scanned all 51 TSX/JSX files; no other unescaped common placeholder forms were found.

## Owner-audit correction — typed adapters and terminal queue state

- Added `src/lib/device-research-adapters.d.mts` for every actual export of the `.mjs` adapter module, with strict non-`any` types for source keys and extracted facts. Updated the core module declaration for the URL-policy re-export.
- Added terminal queue handling: a model is marked `blocked` only when all configured research sources are permanently blocked. Paused, missing and error sources remain retryable. Successful admin re-enable requeues terminally blocked models.
- Added regression tests for all-blocked, paused, missing, duplicate and error source states.

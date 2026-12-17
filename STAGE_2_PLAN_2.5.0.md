# CPA Smartlink 2.5.0 — Stage 2 + Stage 3 implementation and boundaries

Stage 1 is owner-accepted after the typed-route correction. Stage 2 queue/cache/review infrastructure and Stage 3 signal matching are implemented by migration 0012 and the worker/admin flow described below. Automatic Stage 2 research is currently paused because the configured public-source API paths are blocked by robots policy; see `STAGE_2_SOURCE_REVIEW_2.5.0.md`.

## Stage 2 — research queue and review infrastructure (implemented; source paused)

- Consume `device_catalog_missing_queue` in bounded batches.
- Use a slow queue with per-host rate limits, exponential backoff, retry limits and jitter.
- Add a persistent cache keyed by normalized model code + source + source version/ETag. Cache both positive and negative lookups with different TTLs.
- Fetch only public, no-auth, no-paid-API sources. Prefer official manufacturer specifications/support pages, public AOSP/Android build metadata, and public firmware/update pages. Treat community databases as candidate-only until corroborated.
- Store the exact source URL, retrieval date, field-specific grade and a concise extraction note for every populated field.
- Never promote a candidate or research-only result to verified automatically without an explicit source-quality rule.
- Respect robots/terms, response size/time limits, content types, redirects, host allowlists and SSRF protections. No arbitrary URL fetches from visitor input.
- Keep missing values empty after exhausted or ambiguous lookups. Do not infer release date, region, chipset, PPI, storage, firmware or supported Android range from a model name alone.

## Stage 3 — hardware signal matching (implemented)

- Compare observed candidate signals (GPU renderer, logical CPU concurrency, memory bucket, screen estimate, DPR and Android/Client Hints) against catalog values.
- Produce separate match evidence and confidence; do not overwrite catalog specifications with visitor signals.
- Account for browser masking, GPU translation layers, memory bucketing, display scaling and OEM/region variants.
- Require multiple independent compatible signals before suggesting a model match.
- Expose conflicts and ambiguous matches to Admin review; do not auto-merge model codes.

## Stage 4 — remaining source expansion and curation

- Add Admin edit/review for each field with source URL, source date, grade, reviewer and audit event.
- Preserve field-level history and prevent lower-grade evidence from replacing higher-grade evidence.
- Add queue dashboard for pending, running, retrying, blocked and completed lookups.
- Add per-source health, request budgets and manual pause/resume.
- Add CSV/JSON import only after strict validation and evidence metadata checks.

## Free-source policy

No paid APIs, account keys, paid device databases or metered enrichment providers. Source allowlists and extraction policies must be reviewed before enabling the worker. A source being publicly viewable does not automatically grant permission to scrape it; verify access rules and terms before integration.


## Implemented 2.5.0 scope and deliberate limits

- Configured secondary source: English Wikipedia MediaWiki REST API. The worker checks robots.txt for both required REST paths before any page data request. Current `en.wikipedia.org/robots.txt` disallows `/w/`, so `/w/rest.php/v1/search/page` and `/w/rest.php/v1/page/` are blocked; the worker disables the source before fetching research content. Stage 2 queue/cache/review infrastructure is implemented, but automatic research is currently paused because no source endpoint is approved by robots policy.
- Wikidata is not enabled: its Action API endpoint is also under `/w/` and is blocked by current robots rules. The worker will not bypass that rule or use an alternate query endpoint without an independently verified robots/terms path.
- GSMArena is not scraped. Its API documentation source reports no official API; API.SH is unofficial and API-keyed, with limited monthly free credits and per-call charges beyond them. The TechAPI dataset is a possible static alternative with source URLs, but its CC BY-SA 4.0 share-alike license requires owner approval before importing candidate facts into the catalog.
- The adapter requires exact model-code text in the returned page, parses only explicit infobox labels, stores source URL/revision date/license/content hash and keeps all extracted facts at `candidate` grade.
- The worker does not infer specs from model prefixes, model names, snippets, release-year guesses or adjacent variants. No exact page or no explicit labeled value means empty.
- Source fetches are restricted to `https://en.wikipedia.org` and the fixed REST/robots/wiki paths. Every redirect is checked again. The shared safe fetcher validates DNS answers and pins public IP addresses. No arbitrary URL is accepted from a visitor, admin form or catalog row.
- The worker checks robots.txt for search and page endpoints, identifies itself with an HTTPS contact URL, makes one request at a time, waits at least eight seconds per host (or a longer robots.txt Crawl-delay), pauses if that delay exceeds the bounded worker window, caps the source at 80 requests/day, and honors Retry-After with exponential retry. A source that disallows the paths is disabled. The current Wikipedia REST paths are blocked by that check.
- Positive results cache for 30 days; no-match/no-fact results cache for 7 days. Cache keys include normalized model code, source key and source version; response ETag/Last-Modified metadata is retained.
- The scheduled cron runs daily at 04:00 UTC and processes at most two model codes per invocation. The admin can manually run one bounded batch. This is intentionally slow and suitable for a free deployment, not a high-throughput scraper.
- Admin approval writes a value to the catalog as `candidate` grade, preserves source metadata, and records a field-history/audit row. A different existing value is never overwritten.
- Signal matching aggregates repeated accepted visits only, and compares GPU, logical CPU concurrency, browser RAM bucket and estimated screen dimensions against source-backed catalog values. Browser-only values without a source URL are not used as catalog references; screen targets must be explicitly source-confirmed.
- Signal comparisons are consistency evidence only. They never auto-merge models, create verified catalog specs, or prove a visitor's physical identity. CPU, RAM, GPU and screen caveats are attached to every comparison. At least two independent exact-compatible signals are needed for `corroborated`; any conflict routes to Admin review.

## Still not claimed

- No official manufacturer-specific lookup adapter is enabled in this release. A future Samsung/Motorola/Xiaomi/other OEM adapter needs its own public endpoint/source terms/robots review and parser tests before activation.
- No research facts are currently fetched from Wikipedia because its required REST paths are disallowed by robots.txt. This is an honest pause, not a reason to bypass policy or fill values from a neighboring model.
- No live external research run, production migration, deployment, or database write was performed during this package build.

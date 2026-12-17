# 2.9.0 — TechAPI device-catalog research adapter

- Added TechAPI static JSON source for smartphone variant, SoC and GPU data; no API key.
- Added strict fixed-host HTTPS/path allowlist and redirect rejection for `gettechapi.github.io`.
- Added bounded response status/content-type/size/JSON-shape validation.
- Added exact unique model-code matching; ambiguous, partial and family matches produce no candidate.
- Added explicit SoC/GPU slug resolution; only directly referenced unique records are used.
- Added missing-fields-only candidate proposals; no automatic promotion and verified fields cannot be overwritten.
- Added source URL, CC BY-SA 4.0 licence and candidate-grade evidence.
- Added 30-day per-collection cache with stale-cache fallback, request pacing/budgets and Retry-After/backoff handling.
- Added disabled-by-default admin source toggle and status/cache reporting.
- Added TechAPI CC BY-SA attribution to admin research and privacy page.
- Added migration 0020 and focused adapter/safety tests.
- No production migration or deployment performed.

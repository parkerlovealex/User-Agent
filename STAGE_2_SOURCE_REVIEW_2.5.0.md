# Stage 2 public-source review — 2026-12-17

## Decision

No new source adapter is activated in this audit correction. The research queue, cache, retry, evidence, and admin review workflow remain in the package, but the configured Wikipedia REST source is currently blocked by robots policy. No research page-data request is sent after the robots check fails.

## Wikimedia endpoints

- English Wikipedia's current `robots.txt` disallows `/w/` for the research User-Agent. The configured `/w/rest.php/v1/search/page` and `/w/rest.php/v1/page/` endpoints are under that path and are therefore blocked.
- Wikidata's Action API endpoint is `/w/api.php`, also under `/w/`; it is not enabled. The implementation does not attempt an alternate query endpoint or reinterpret the robots rule.
- The worker checks robots before any research endpoint request, marks a disallowed source blocked, disables it, and refuses admin re-enable while `robots_allowed=false`.

## GSMArena

- No GSMArena adapter or scraper is included.
- API.SH's documentation states that GSMArena does not provide an official API. API.SH itself is unofficial and API-keyed, offers limited monthly free credits, and charges per call beyond that allowance.
- TechAPI's own source policy says GSMArena and PhoneDB may only be used to correct existing values, not as a primary source. This package does not scrape GSMArena.

## Potential free alternative: TechAPI

- TechAPI publishes static JSON datasets without an API key. Its 2026-12-11 README lists 97,880 smartphone records, a separate device-identity catalog, bulk search/index files, source URLs on each record, and recommends caching rather than record-by-record crawling.
- The dataset is licensed CC BY-SA 4.0. Attribution and share-alike apply; importing candidate facts and later accepting them into this catalog may create licensing obligations for the derived data/catalog.
- The dataset also distinguishes bulk/source-checked records from verified promotions; the presence of a record is not proof that every field is verified.
- Decision: do not integrate until the owner explicitly approves CC BY-SA 4.0 share-alike use and the precise candidate-to-catalog handling. No TechAPI records or sample specifications are copied into this package.

## Operational consequence

- Stage 2 queue/cache/retry/evidence/admin infrastructure is present, but automatic research remains paused until a free source with a robots-allowed endpoint and compatible terms/license is approved.
- Unknown catalog fields remain empty. No fabricated, neighboring-model, or browser-derived specifications are inserted.
- Stage 3 signal matching remains independent and compares only consented observations against source-backed catalog values.

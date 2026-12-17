# Stage 2 source review — CPA Smartlink 2.6.0

## Source policy

All adapters are read-only, candidate-grade and use fixed HTTPS hosts, public DNS/IP validation, pinned outbound connections, redirect revalidation, robots.txt checks, response caps, request deadlines, positive/negative cache and per-source request budgets. No user-supplied URL is fetched. The worker never uses browser fallback to bypass a block.

## English Wikipedia

- Retained from 2.5.0 as a secondary public reference.
- Adapter remains the MediaWiki REST API.
- Required REST paths are checked against robots.txt before data requests.
- If robots disallows the path, the source is disabled; no alternate API path is attempted to evade the policy.
- Positive cache 30 days; negative cache 7 days; minimum interval 8 seconds; hourly/daily budget 80/80.

## Wikidata Query Service

- Official endpoint: `https://query.wikidata.org/sparql`.
- Query matches exact model-number property P13351; it does not use fuzzy label search.
- Candidate source URL is the Wikidata entity page (`https://www.wikidata.org/wiki/Q...`).
- Source date is `schema:dateModified` only when the query returns an unambiguous date.
- Structured data license recorded as CC0 1.0.
- Explicit property mappings:
  - P176 manufacturer → brand.
  - P2560 GPU → GPU.
  - P13525 RAM capacity → RAM only when unit is explicitly gigabyte (Q79738).
  - P2928 storage capacity → storage only when unit is explicitly gigabyte (Q79738).
  - P13886 display device resolution → pixel dimensions only when the label explicitly contains width × height.
  - P5204 date of commercialization → release date only when a full date is returned.
  - P4723 GSMArena phone ID → fixed `model-<id>` source locator.
- Multiple matching QIDs or conflicting values do not create a candidate. CPU core count and PPI are not inferred.
- Robots check `/sparql`; 10-second minimum interval, 10 requests/hour and 30/day.

## GSMArena / API-Anything pilot method

- User-provided pilot dated 2026-12-16 reports 7/10 successful known-slug reads, 52–62 rows, with model-code variants in the `models` row. Three reads terminated after a run of rapid calls; the pilot stopped.
- The adapter uses the documented API-Anything tier-1 method: GET `https://www.gsmarena.com/{slug}.php`, HTML list `#specs-list tr`, and fields `label=th`, `value=td.nfo`, `spec=td.nfo@data-spec`.
- The original pilot machine's HAR and `~/.api-anything/sites/gsmarena.json` were not uploaded. The bundled `api-anything/sites/gsmarena.json` is reconstructed from the recorded request/selector shape, not claimed to be byte-identical to the local pilot spec.
- Production execution uses the same fixed GET and HTML recipe inside the app's SSRF-safe fetcher; it does not invoke `npx`, use a browser fallback, or follow a request to another host.
- Slug is not guessed. A valid numeric Wikidata P4723 value seeds `model-<id>`. The page is accepted only if its `models` row contains the exact catalog model-code token.
- Candidate fields are extracted only from explicit `data-spec` rows: device title, brand when present, chipset, CPU core count when explicit, GPU, RAM/storage when explicit, pixel resolution and PPI when explicit.
- GSMArena cannot prove observed UA, firmware Build.ID tuples, CSC/SKU assignment, logical DPI/DPR or authorized capture. No such values are derived.
- Minimum interval 15 seconds, maximum four requests/hour and eight/day. This is more conservative than the pilot's ≥5-second guidance.
- Robots.txt is fetched and cached per source; the exact target path and every redirect hop are checked. 403/robots denial blocks; 429 and termination cause cooldown/retry. No alternate-host or browser retry.
- Source date uses HTTP Last-Modified only; otherwise null. Source license is not asserted and remains null. All values remain candidate-grade.

## Batch and retry policy

- Maximum three model codes per run, processed serially.
- Worker stops starting new work after 42 seconds; remaining source lookups are deferred.
- Per-source hourly and daily counters are atomic database updates. A request consumes budget before network dispatch, including failed calls, to avoid accidental bursts.
- Positive cache 30 days; empty cache 7 days. Transient failures honor Retry-After or exponential delay; GSMArena termination cools down for 24 hours.
- No API keys, paid services, or fabricated catalog records.


## Reference and verification boundary

- Wikidata official data-access guidance identifies WDQS as its own SPARQL endpoint and recommends narrow queries, a descriptive User-Agent, robots compliance, low timeouts and honoring 429/Retry-After: https://www.wikidata.org/wiki/Wikidata:Data_access/dtp
- Model-number property P13351: https://www.wikidata.org/wiki/Property:P13351
- GSMArena phone ID P4723 and its `model-$1.php` formatter: https://www.wikidata.org/wiki/Property:P4723
- RAM capacity P13525: https://www.wikidata.org/wiki/Property:P13525
- Storage capacity P2928: https://www.wikidata.org/wiki/Property:P2928
- Display device resolution P13886: https://www.wikidata.org/wiki/Property:P13886
- Commercialization date P5204: https://www.wikidata.org/wiki/Property:P5204
- GPU P2560: https://www.wikidata.org/wiki/Property:P2560
- Wikidata structured-data license: CC0, https://www.wikidata.org/wiki/Wikidata:Licensing

No live Wikidata or GSMArena request, live robots check, or source-content fetch was executed in the authoring environment. Fixture tests validate parsing and safety logic; runtime must re-check robots and network responses before any source request. GSMArena ships enabled under explicit owner approval with 15-second minimum pacing, 4 requests/hour and 8/day. Its first device-page fetch is still blocked until the current robots.txt policy explicitly allows the exact path; denial, excessive Crawl-delay or termination automatically blocks the source.

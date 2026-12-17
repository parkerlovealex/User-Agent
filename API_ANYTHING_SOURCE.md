# API-Anything GSMArena adapter

The supplied pilot records the successful API-Anything 0.7.0 tier-1 method: a captured
GSMArena page request, the operation `gsmarena specs slug=<slug>`, and the extraction
recipe `#specs-list tr` with `td.nfo@data-spec`. The original local
`~/.api-anything/sites/gsmarena.json` and HAR file were not included in the upload, so
`api-anything/sites/gsmarena.json` is a reconstructed, API-Anything-compatible read
operation based on the pilot's recorded request/selector contract; it is not claimed to
be byte-identical to the pilot machine's local spec.

The production worker does not shell out to `npx` or launch API-Anything's browser
fallback. It executes the same fixed GET template and HTML recipe through the app's
`fetchPublicUrl` wrapper. This is intentional: it keeps public-DNS validation, pinned
addresses, redirect checks, fixed-host/path allowlists, per-hop robots checks, bounded
response/time, and database-backed per-host pacing/budgets in one enforcement point.
The bundled operation spec is an audit/reference artifact and can be used to compare
the operation shape with the pilot's API-Anything 0.7.0 local copy.

The source slug is not guessed from a model name. Wikidata's exact model-number record
may supply the GSMArena phone ID (P4723), which is converted to the fixed
`model-<id>` locator. The page is accepted only when the `models` data-spec row contains
the exact catalog model-code token. No lookup occurs without a valid P4723 identifier.

Pacing is deliberately more conservative than the pilot: 15 seconds minimum between
requests, at most four requests/hour and eight/day. The worker checks robots.txt before
the page path and every redirect hop, and stops on a robots denial, 403, 429, or
termination response. There is no browser fallback or alternate-host retry.

GSMArena does not publish a reliable revision date in every response. `source_date`
uses the HTTP Last-Modified value only when supplied; otherwise it remains empty and the
fetch timestamp remains available separately. The source license is not asserted;
`source_license` remains empty. All values are candidate-grade and require admin review.

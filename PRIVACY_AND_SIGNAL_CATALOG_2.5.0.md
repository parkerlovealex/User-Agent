# Privacy and signal catalog notes — CPA Smartlink 2.5.0

## Public-source research

- The research worker is restricted to the fixed public English Wikipedia REST/robots endpoints and must check robots.txt before data requests. Current robots rules block the REST endpoints, so no research page data is fetched. It does not fetch visitor-provided URLs, user-agent URLs, referrers, proxy URLs or arbitrary catalog URLs.
- Research cache and candidate rows contain public device-reference facts, source URL, source revision date when supplied, license metadata, content hash and extraction/review notes. They do not contain visitor IDs, IP addresses, raw User-Agent strings, link tokens or click IDs.
- Positive research cache expires after 30 days; negative/no-fact cache expires after 7 days.
- Candidate facts are never auto-promoted. Admin acceptance records candidate grade and field history; it does not assert manufacturer verification.
- Source policy is fixed-host HTTPS, redirect-checked, DNS/public-IP validated and IP-pinned. robots.txt and Crawl-delay are checked. The worker pauses a source rather than bypassing a restrictive policy.
- No paid API or third-party metered research provider is used.

## Hardware signal consistency

- Signal matching reads only existing `smartlink_clicks` rows where `consent_status='accepted'`, `expires_at > now()`, and the click is within the last 90 days.
- It additionally requires `deep_ua_signals.modelCodeSource='user_agent'` and an exact model-code token.
- It aggregates repeated values for GPU renderer, logical CPU concurrency, coarse browser RAM bucket and estimated screen dimensions. It stores aggregate values and counts only; no click IDs, raw User-Agent strings, IP addresses, referrers, proxy details or link tokens are copied to the match table.
- Browser-observed values are not manufacturer specifications. CPU logical/physical differences, RAM bucket caps, WebGL masking/translation and display scaling remain caveats.
- Only catalog values with an external source URL can be comparison targets. Estimated screen catalog values are excluded unless the source explicitly reports pixel dimensions.
- Match rows expire at `last_seen_at + 90 days`; the daily worker deletes expired rows. A repeated observation can refresh the aggregate's expiry only when its `last_seen_at` advances.
- Signal consistency never proves identity, automatically merges device records or changes catalog specifications. Admin acknowledgement/ignore is an audit decision only.

## Consent and retention

- Stage 2/3 do not change the three-second notice, consent sequence, collection fields, existing retention settings or historical expiry values.
- Declined/server-only captures continue to have no deep UA signal payload and are not read by the matcher.
- The matcher uses the existing accepted-only deep UA data; it does not create a new visitor collection pathway.
- Public-source candidate and catalog field history are reference-data provenance, not visitor activity records.

# PostgreSQL setup and upgrade guide

The application uses Neon PostgreSQL. Keep the application URL pooled. Use a direct, SSL-enabled URL for the migration session. Both URLs must select the same branch and database.

## Before upgrading

1. Back up the database and test restoration to an isolated branch. Check the ledger using `SELECT version, applied_at FROM schema_migrations ORDER BY version` when the table exists.
2. Verify the migration role can alter the existing objects and create indexes. The runtime role needs the necessary table and sequence privileges. The runtime role does not need a third-party intelligence provider or API key.
3. Pause old writers during the upgrade. Use the exact 2.3.2 application source with `npm ci` and `npm run db:migrate` from the project root. The installer reads `.env.local` if present and prefers `MIGRATION_DATABASE_URL` over `DATABASE_URL`.
4. Do not connect this release to production during an audit. Use an isolated database branch and test records only.

The installer takes a session advisory lock and wraps each pending migration and ledger update in a transaction. Reruns skip entries in the ledger. Run the installer for fresh databases and upgrades. Do not edit applied SQL files.

| Version       | Effect                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0001 and 0002 | Original database and administrator infrastructure. These are skipped when already recorded.                                                                                                                                                                                                                                                                                                                                                              |
| 0003          | Creates Smartlinks, settings and accepted visit records. A newly created settings row receives 90 days in the same transaction.                                                                                                                                                                                                                                                                                                                           |
| 0004          | Moves earlier private history into a restricted schema. Its original expiries are honored. The cleanup function removes the retired schema once it is empty.                                                                                                                                                                                                                                                                                              |
| 0005          | Adds link fallback and revision, nullable decline fields with a mandatory minimal-data constraint, fingerprint and trust evidence, observation JSON, IP and lookup indexes, and anonymous daily rejection counters. Existing singleton settings are preserved.                                                                                                                                                                                            |
| 0006          | Adds `advanced_signals`, `vercel_metadata`, Fingerprint v2 hash/version/signals/candidate/match/signal-count fields, and trust-score version/evidence categories on visits and anonymous security counters. Backfills existing scored visits and security counters as `trust-v1-legacy` / `legacy_unclassified`. Extends the decline constraint to reject all new intelligence fields. Adds partial v2/trust indexes and increments the consent revision. |
| 0007          | Adds `source`, atomic public-link numbering, custom-alias metadata and a generated lowercase canonical slug with a unique index. Adds the public short-code constraints, abuse-report storage with hashed reporter IP only, report indexes and report audit targets. Increments the consent revision to invalidate pre-2.3 openings.                                                                                                                      |
| 0008          | Relaxes only the custom public-alias CHECK to `[A-Za-z0-9]{4,7}`. Automatic public slugs remain exactly four characters from `34679CdfHjKmnPrUvWxY` with uppercase, lowercase and digit requirements. Reserved routes remain blocked by application validation. No opening-notice text, retention value or settings revision changes.                                                                                                                            |
| 0009          | Adds `visitor_cookie_hash` (HMAC only) and `request_metadata`, extends the visit status constraint with a `server_only` branch that forbids browser-only signals/fingerprints/trust, keeps cancelled rows free of cookie/request metadata, adds partial indexes and increments the settings revision. Existing visits and expiry values are preserved. |

Migration `0006_advanced_device_intelligence.sql` is forward-only and is applied atomically with its ledger entry by `scripts/migrate.mjs`. It does not alter migrations `0001–0005`, delete visits, change existing expiry timestamps or infer Fingerprint v2 values for historical visits. Existing 2.1.0 click scores and anonymous security-counter assessments are labelled `trust-v1-legacy` and marked `legacy_unclassified`. Historical Fingerprint v2 state remains not evaluated. Existing retention settings are preserved; the consent revision increments once. A fresh install receives the existing runner's 90-day retention default and advances from revision 1 to 2. No sample data or credentials are seeded.

Migration `0007_public_shortener.sql` is forward-only and applied atomically with its ledger entry. It leaves all previous migration files untouched and preserves existing Smartlink rows and visit expiry values. Existing links are classified as `admin_created`; their old `/s/{slug}` paths remain supported. The generated `canonical_slug` and unique index enforce case-insensitive slug uniqueness across both link sources. Public links receive a sequence-backed internal number that is not reused after deletion. The migration creates an abuse-report table that stores the selected reason, optional report text and an optional HMAC of trusted client IP metadata, never a raw reporter IP or User-Agent. It increments the consent revision once more. A fresh 2.3.1 install ends at revision 3 with 90-day default retention. Existing retention settings are preserved. No links, reports, sample rows or credentials are seeded.

## Verification

```sql
SELECT version FROM schema_migrations ORDER BY version;
SELECT retention_days, collection_enabled, revision FROM smartlink_settings;
SELECT count(*) AS missing_fallbacks FROM smartlinks WHERE fallback_url IS NULL;
SELECT count(*) AS expired_visits FROM smartlink_clicks WHERE expires_at <= now();

SELECT consent_status, count(*)
FROM smartlink_clicks
GROUP BY consent_status
ORDER BY consent_status;

SELECT
  count(*) FILTER (WHERE consent_status='accepted') AS accepted,
  count(*) FILTER (WHERE consent_status='declined') AS cancelled,
  count(*) FILTER (WHERE consent_status='server_only') AS server_only,
  count(*) FILTER (WHERE fingerprint_v2_hash IS NOT NULL) AS v2_available,
  count(*) FILTER (WHERE fingerprint_v2_duplicate_candidate) AS v2_candidates
FROM smartlink_clicks
WHERE expires_at > now();
```

Expect ten ledger entries on a standard 2.4.0 installation, a single settings row and zero missing fallbacks. Expired rows may await the daily maintenance job. A failed migration rolls back its own changes. Investigate the failure, verify the ledger, then rerun the installer. Recover to a tested backup or apply a reviewed forward migration if a committed schema must be reversed. Do not remove ledger entries to force a rerun.

## Stored history and deletion

The source of truth for observed visitors/devices is the set of unexpired `smartlink_clicks` rows. Full-browser visits retain Fingerprint v1 hash/version, Fingerprint v2 shadow hash/version/signals/candidate state, trust score/version/categories, raw validated payload, normalized inputs, advanced observations, Vercel metadata and request metadata. A first-party visitor cookie is random and HttpOnly; only a domain-separated HMAC is stored in `visitor_cookie_hash`. Admin Devices groups by visitor-cookie HMAC when present, falling back to Fingerprint v1 for historical visits without a cookie. Fingerprint v2 and visitor-cookie HMACs are not exposed as raw database values in record payloads/exports; the admin receives a derived group key for navigation. Server-only visits have request metadata and server-parsed UA/Client Hints but no browser-only observations, fingerprint or trust score. First/last seen times, totals, linked Smartlinks and IP history are derived from retained rows.

A cancellation stores only the minimal link, time, status and expiry row. It has no visitor identifier, proof reference, notice, request metadata, fingerprint, score, device data, advanced observations, Vercel metadata, IP or User-Agent. The database CHECK constraint prevents cancelled rows from acquiring those fields. Closing the tab before the countdown ends sends no request and creates no row. A JavaScript-disabled opening is recorded separately as `server_only`: it may contain trusted IP, User-Agent, parsed UA/Client Hints, referrer, Accept-Language, available Vercel metadata and the HMACed visitor cookie, but has no client-only screen/runtime observations, fingerprint or trust score. The separate short-lived one-use HMAC marker prevents replay even after a visit is deleted. The epoch window in `rate_limit_buckets` distinguishes markers from ordinary rate windows. The cleanup endpoint removes expired visits, abuse reports and other expiring rows in one transaction. Anonymous daily rejection totals retain no submitted payload, token or address. Restrict backups and exports and apply your retention policy to them separately.

## Signal and provider boundaries

- The application does not call an external IP intelligence provider. It uses only the trusted Vercel request IP and the Vercel JA3/JA4 digest and country/region/time-zone headers when supplied. Missing headers remain null.
- No latitude, longitude, postal code, city enrichment, ASN/ISP classification, VPN/proxy/Tor lookup or paid API is used.
- BotID is omitted because no separately verified post-countdown integration is included.
- Fingerprint v2 is shadow-only. `duplicate_device` and trust scoring continue to use the existing v1 decision/history.
- Cancelled rows remain minimal link/time accounting and are excluded from all intelligence processing. Passive tab closure creates no row. Server-only rows are displayed distinctly and are excluded from fingerprint/trust processing.

Use `npm run test:local` only with a disposable loopback PostgreSQL server. It creates and drops dedicated databases for migration and end-to-end tests. See the [main README](../README.md) for commands.

Migration `0008_custom_alias_alphanumeric.sql` upgrades a deployed 2.3.0 database without changing any existing link, visit, expiry, retention setting or consent revision. It replaces only `smartlinks_public_slug_check`: custom aliases (`is_custom_alias=true`) accept `[A-Za-z0-9]{4,7}`, while generated aliases (`is_custom_alias=false`) must still be exactly four characters from the original restricted alphabet and contain uppercase, lowercase and numeric characters. Application-level reserved-route checks remain authoritative for reserved paths. The migration is transactional and forward-only; it is recorded as `0008_custom_alias_alphanumeric`.

Migration `0009_compact_opening_notice.sql` adds the HMACed visitor-cookie grouping field and structured request metadata, extends the visit CHECK constraint to permit constrained `server_only` rows, and keeps cancellation rows free of all intelligence and visitor identifiers. A server-only row may contain only server-observable request/UA evidence; screen, navigator, WebGL/WebGPU and fingerprint fields remain absent. The migration adds partial indexes and increments the settings revision once to invalidate earlier opening tokens. A fresh 2.3.2 installation ends at revision 4 and 90-day default retention. Existing retention settings, historical data and expiry timestamps are preserved.


## 2.4.0 Stage A migration

`0010_advanced_link_platform.sql` adds lifecycle settings and counters, expiry markers, folders/tags, destination revisions, QR design/events, bulk jobs, security policy, quarantine, investigations, admin MFA/recovery metadata, session metadata, deletion requests and security events. It backfills only observable 2.3.2 accepted/server-only/declined decisions; passive tab closures are not inferred. It intentionally does not change the consent revision: the existing 3-second notice disclosure and collection semantics are unchanged. The migration is forward-only. It has not been executed against PostgreSQL in this build environment; verify fresh install and populated 2.3.2 upgrade before acceptance.

| 0010 | Adds lifecycle fields/counters, expiry markers, folders/tags, destination revisions, QR metadata/events, bulk job, security/quarantine, admin MFA/session metadata and deletion-request storage. Backfills observable legacy decisions; does not change consent revision or visit retention. |

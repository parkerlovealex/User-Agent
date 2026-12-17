# PostgreSQL setup and upgrade guide

The application uses Neon PostgreSQL. Keep the application URL pooled. Use a direct, SSL-enabled URL for the migration session. Both URLs must select the same branch and database.

## Before upgrading

1. Back up the database and test restoration to an isolated branch. Check the ledger using `SELECT version, applied_at FROM schema_migrations ORDER BY version` when the table exists.
2. Verify the migration role can alter the existing objects and create indexes. The runtime role needs the necessary table and sequence privileges. The runtime role does not need a third-party intelligence provider or API key.
3. Pause old writers during the upgrade. Use the exact 2.6.0 application source with `npm ci` and `npm run db:migrate` from the project root. The installer reads `.env.local` if present and prefers `MIGRATION_DATABASE_URL` over `DATABASE_URL`.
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
| 0008          | Relaxes only the custom public-alias CHECK to `[A-Za-z0-9]{4,7}`. Automatic public slugs remain exactly four characters from `34679CdfHjKmnPrUvWxY` with uppercase, lowercase and digit requirements. Reserved routes remain blocked by application validation. No opening-notice text, retention value or settings revision changes.                                                                                                                     |
| 0009          | Adds `visitor_cookie_hash` (HMAC only) and `request_metadata`, extends the visit status constraint with a `server_only` branch that forbids browser-only signals/fingerprints/trust, keeps cancelled rows free of cookie/request metadata, adds partial indexes and increments the settings revision. Existing visits and expiry values are preserved.                                                                                                    |
| 0010          | Adds lifecycle fields/counters, expiry markers, folders/tags, destination revisions, QR metadata/events, bulk job, security/quarantine, admin MFA/session metadata and deletion-request storage. Backfills observable legacy decisions; does not change consent revision or visit retention.                                                                                                                                                              |
| 0011          | Adds consent-constrained deep UA signals, model-code device catalog, per-field evidence, strict capture bindings, completeness scoring and missing-field queue. No historical backfill or notice revision change.                                                                                                                                                                                                                                         |
| 0012          | Adds a slow, cached, robots-aware public-source research queue, candidate field review/history, per-host request budgets and hardware-signal consistency/conflict review. No catalog auto-promotion or historical visitor backfill.                                                                                                                                                                                                                       |
| 0013          | Restores the cumulative administrator audit action CHECK after 0012 narrowed it. Preserves all 0002/0007/0010 actions and adds the three Stage 2/3 research-review actions. Existing audit rows are retained.                                                                                                                                                                                                                                             |
| 0014          | Adds cached robots policy, hourly source budgets and the GSMArena target mapping; registers Wikidata Query Service and the pilot-compatible GSMArena adapter. Existing catalog values are not promoted.                                                                                                                                                                                                                                                   |
| 0015          | Applies the 2.6.1 source/catalog follow-up policy and preserves the approved GSMArena source limits.                                                                                                                                                                                                                                                                                                                                                      |
| 0016          | Adds universal-link destination type/scheme/platform/template/fallback/policy metadata and the initial public template allowlist.                                                                                                                                                                                                                                                                                                                         |
| 0017          | Reconciles the original 16 documented public Link Generator templates with an upsert. The one-time migration does not re-enable later administrator changes on subsequent deploys.                                                                                                                                                                                                                                                                        |
| 0018          | Adds 35 popular-app profile/content/chat/navigation templates as candidate evidence, enables their publication, and records the 2.8.0 Link Generator rollout. New HTTPS routes are browser fallbacks; Viber's custom URI is explicitly not device-verified.                                                                                                                                                                                               |
| 0019          | Adds the WhatsApp click-to-chat browser handoff as a candidate row. It uses the documented `wa.me/?text=` prefilled-message route, preserves the original HTTPS destination as fallback, and does not claim to force a URL into WhatsApp's in-app browser.                                                                                                                                                                                                |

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

Expect nineteen ledger entries on a 2.8.0 installation, a single settings row, 52 enabled public link templates and zero missing fallbacks. Expired rows may await the daily maintenance job. A failed migration rolls back its own changes. Investigate the failure, verify the ledger, then rerun the installer. Recover to a tested backup or apply a reviewed forward migration if a committed schema must be reversed. Do not remove ledger entries to force a rerun.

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

## 2.5.0 Stage 1 migration

`0011_device_catalog.sql` is forward-only and follows 0010. It adds consent-constrained deep UA signals, the model-code keyed 30-field catalog (27 device values plus three proof fields), field evidence metadata, retained-visit capture bindings, completeness scoring and a missing-field queue. Existing visits receive an empty `deep_ua_signals` value; no historical device catalog rows are fabricated. Server-only and declined visits must keep the new deep signal object empty. Catalog capture bindings reference accepted clicks and cascade when those clicks expire or are deleted. The three-second notice revision and existing retention settings are unchanged.

| 0011 | Adds deep UA signal storage, the 30-field model-code catalog, per-field evidence metadata, strict retained-visit bindings, completeness/missing-field triggers and the pending lookup queue. No historical catalog backfill, notice revision change or paid provider. |

## 2.5.0 Stage 2 + Stage 3 migration

`0012_device_research_matching.sql` follows 0011 and is forward-only. It adds:

- A persisted slow lookup queue with leases, retrying state, exponential backoff, source-level pause/block controls and daily request budgets.
- A public-source registry seeded with the English Wikipedia MediaWiki REST API as a secondary reference only. No paid API, API key, login, or metered provider is used.
- Positive research cache entries (30-day TTL) and negative/empty cache entries (7-day TTL), keyed by normalized model code, source key and source version; ETag/Last-Modified response metadata is retained.
- Candidate records and per-field review rows with exact source URL, source revision date when supplied, source license, content hash, extraction note and candidate grade. No field is written to the catalog until an administrator accepts it; acceptance remains `candidate` grade and never silently upgrades source quality.
- Field history and audit events for candidate approval/rejection.
- Signal consistency rows comparing repeated accepted-visit GPU renderer, logical CPU concurrency, browser RAM bucket and estimated screen dimensions against source-backed catalog fields. Visitor-only fields without a source URL and estimated screen values are not treated as manufacturer specifications. Comparisons never auto-merge model codes or alter catalog values.
- Admin review status for conflicts and corroborated signal sets.

The worker sends a descriptive User-Agent using `DEVICE_RESEARCH_CONTACT_URL` (falling back to `NEXT_PUBLIC_SITE_URL`). Set it to a public HTTPS contact page before enabling research. It checks robots.txt for both REST API paths, limits requests to one at a time with at least eight seconds between requests per host (or a longer robots.txt Crawl-delay) and an 80-request daily budget, honors `Retry-After`, uses exponential retries, caps each run at two model codes and pauses the source if robots Crawl-delay exceeds the bounded worker window, and checks every redirect against the fixed HTTPS host/path allowlist. `fetchPublicUrl` independently resolves and pins public IP addresses and rejects private/reserved destinations. No visitor-provided URL is fetched.

The source adapter parses only explicit labeled infobox fields after an exact model-code token match. If no exact page or labeled value is found, the result remains empty and is negative-cached. Current `en.wikipedia.org/robots.txt` disallows the required `/w/rest.php/v1/` paths, so the worker disables the source before requesting page data. Wikidata's Action API is not enabled because its `/w/api.php` path is also robots-blocked. GSMArena is not scraped: it has no official API and available third-party API access is unofficial/paid. TechAPI is a potential free static dataset, but its CC BY-SA 4.0 share-alike license requires owner approval before import. Official OEM sources require separate source/terms/robots review before activation.

The scheduled endpoint is `/api/maintenance/device-catalog-research` (daily at 04:00 UTC in `vercel.json`) and requires the existing `CRON_SECRET`. Admins can run a single bounded batch from Device Catalog → Research & signal review, pause/resume the source, accept/reject candidate fields and acknowledge/ignore signal conflicts. Migration 0012 does not modify migrations 0001–0011, visitor consent, the three-second notice, retention values, or historical visit rows.

## 2.5.0 administrator audit action repair

`0013_admin_audit_action_union.sql` is a forward-only repair for the administrator audit CHECK constraint narrowed by migration 0012. It restores the complete cumulative vocabulary from migrations 0002, 0007 and 0010, then adds `device_research_reviewed`, `device_signal_reviewed` and `device_research_source_changed`. This includes the historical MFA/session actions (`mfa_enabled`, `mfa_disabled`, `session_revoked`, `sessions_revoked`), security/quarantine actions, deletion-request actions and bulk/domain actions. It does not delete or rewrite audit rows. The repair works for both fresh installs and databases where 0012 is already recorded in `schema_migrations`; do not edit applied migration files or delete ledger entries.

## 2.6.0 source-adapter migration

Migration `0014_research_source_adapters.sql` follows 0013. It retains the existing Wikipedia source, registers Wikidata and GSMArena, adds `robots_policy_text`, hourly budget counters, and the `device_research_source_targets` mapping table. The mapping is derived only from an exact Wikidata P13351 model-number match and P4723 GSMArena phone ID. The GSMArena locator is fixed as `model-<id>`; no arbitrary URL is stored or fetched.

## 2.7.1 public link-template reconciliation

`0017_reconcile_public_link_templates.sql` is a forward-only repair migration for the 2.7.0 public Link Generator allowlist. Migration 0016 originally used `ON CONFLICT DO NOTHING`; installations with pre-existing rows could therefore retain disabled/stale metadata, and the public endpoint masked catalogue query failures by returning Website only. Migration 0017 upserts all sixteen documented templates and explicitly sets `enabled=true` and `publication_status='enabled'`. It records itself in `schema_migrations` and is run only once by the migration runner. Later administrator changes are preserved because the runner skips an applied migration. The public endpoint now returns 503 for a catalogue/database error instead of presenting a misleading Website-only catalogue.

The shortener creation API validates every resolved template against the enabled database allowlist, validates any selected platform against the template's supported platforms, and resolves the configured canonical site origin before inserting the Smartlink. This prevents a missing/invalid production `NEXT_PUBLIC_SITE_URL` from causing a successful insert followed by a failed response. Before serving 2.7.1, apply pending migrations and verify `telegram-native` is enabled.

## 2.8.0 popular-app template migration

`0018_add_popular_app_link_templates.sql` is forward-only and adds 35 templates to the 16 existing rows. All new database rows use `evidence_status='candidate'`, `publication_status='enabled'`, `enabled=true` and policy version 2. This records that the formats have been added to the allowlist but their native app handoff has not been verified on a physical device. The application separately labels templates `fallback-only` or `not-verified`; none of the new templates is marked device-verified. The migration does not alter existing templates, short links, opening notices or consent behavior.

After applying 0018–0019, verify:

```sql
SELECT count(*) AS enabled_templates
FROM smartlink_link_templates
WHERE enabled=true AND publication_status='enabled';

SELECT template_id, evidence_status, enabled, publication_status, policy_version
FROM smartlink_link_templates
ORDER BY category, name;
```

A fresh database should contain 52 enabled/published templates and 19 migration-ledger rows. The seed checker reads the source catalogue and migrations 0017–0019, verifies unique IDs, all field contracts and URL/source metadata, and compares all 52 seed rows to the catalogue.

`0019_whatsapp_in_app_browser_link_template.sql` is a forward-only follow-up migration adding one browser-category WhatsApp handoff template. It seeds the documented `https://wa.me/?text=` click-to-chat route as candidate/enabled, records itself in `schema_migrations`, and does not claim that a URL can force arbitrary pages into WhatsApp's in-app browser. The generated WhatsApp link pre-fills the original HTTPS destination for the user to send; the shortener retains that original destination as the safe website fallback. Apply 0019 after migrations 0017 and 0018.

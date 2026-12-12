# PostgreSQL setup and upgrade guide

The release targets Neon PostgreSQL in Singapore. Keep the application URL pooled. Use a direct, SSL-enabled URL for the migration session. Both must select the same branch and database.

## Before upgrading

1. Back up the database and test restoration to an isolated branch. Check the ledger using `SELECT version, applied_at FROM schema_migrations ORDER BY version` when the table exists.
2. Verify the migration role can own or alter the existing objects, create the retirement schema and execute the cleanup function. The runtime role needs the necessary table and sequence privileges. If separate, grant it execution of `public.purge_retired_checker_data()` explicitly. Public execution is revoked.
3. Pause old writers during the upgrade. The 2.0 application cannot insert links without a fallback after 0005. Use `npm ci` and `npm run db:migrate` from the project root. The installer reads `.env.local` if present and prefers `MIGRATION_DATABASE_URL` over `DATABASE_URL`.

The installer takes a session advisory lock and wraps each pending migration and ledger update in a transaction. Reruns skip entries in the ledger. Run the installer even for fresh databases because the installer seeds the new retention policy and manages the 0003 and 0004 ledger entries. Do not edit applied SQL files.

| Version       | Effect                                                                                                                                                                                                                                                                                             |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0001 and 0002 | Original database and administrator infrastructure. These are skipped when already recorded.                                                                                                                                                                                                       |
| 0003          | Creates Smartlinks, settings and accepted visit records. When installed by this release the newly created settings row receives 90 days in the same transaction.                                                                                                                                   |
| 0004          | Moves earlier private history into a restricted schema. Its original expiries are honored. The cleanup function removes the retired schema once it is empty.                                                                                                                                       |
| 0005          | Adds link fallback and revision, nullable decline fields with a mandatory minimal-data constraint, fingerprint and trust evidence, observation JSON, IP and lookup indexes, and anonymous daily rejection counters. Sets the column default to 90 days. Existing singleton settings are preserved. |

The 0005 backfill copies each existing stored destination into the fallback field. Review and change these URL values in the console. Existing accepted rows keep their original values. No attempt is made to infer new tracking signals from old visits. There is no sample data seed and no credentials table for the owner.

## Verification

```sql
SELECT version FROM schema_migrations ORDER BY version;
SELECT retention_days, collection_enabled, revision FROM smartlink_settings;
SELECT count(*) AS missing_fallbacks FROM smartlinks WHERE fallback_url IS NULL;
SELECT count(*) AS expired_visits FROM smartlink_clicks WHERE expires_at <= now();
```

Expect five ledger entries on a standard installation, a single settings row and zero missing fallbacks. Expired rows may await the daily maintenance job. A failed migration rolls back its own changes. Investigate the failure, verify the ledger, then rerun the installer. Recover to a tested backup or apply a reviewed forward migration if a committed schema must be reversed. Do not remove ledger entries to force a rerun.

## Stored history and deletion

The source of truth for an observed device is its unexpired `smartlink_clicks` rows. Fingerprint version and hash, duplicate-at-collection flag, positive and negative reasons, trust score, risk, explanation, raw validated payload, normalized inputs and available IP are stored per accepted observation. First and last seen times, totals, linked smartlinks and IP history are derived from the retained rows. Fixed-order transaction advisory locks serialize concurrent updates by fingerprint and IP before the history query. Device or visit removal therefore leaves no detached device copy.

A decline has no visitor identifier, proof reference, consent notice, fingerprint, score, device data or IP. The separate short-lived one-use HMAC marker prevents replay even after a visit is deleted. The epoch window in `rate_limit_buckets` distinguishes markers from ordinary rate windows. The cleanup endpoint removes expired rows in one transaction. Anonymous daily rejection totals retain no submitted payload, token or address. Restrict backups and exports and apply your retention policy to them separately.

Use `npm run test:local` only with a disposable loopback PostgreSQL server. It creates and drops dedicated databases for migration and end-to-end tests. See the [main README](../README.md) for commands.

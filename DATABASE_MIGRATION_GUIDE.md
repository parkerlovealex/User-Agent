# Database migration guide — current 2.6.0

## Historical 2.5.0 Stage 1 migration note

1. Back up the target database using the operator's approved procedure.
2. Confirm migrations 0001–0010 are present in `schema_migrations` and match the supplied 2.4.0 final18 baseline.
3. Review `db/migrations/0011_device_catalog.sql` on a disposable PostgreSQL 16 database.
4. Apply using `npm run db:migrate` against the disposable database first.
5. Verify `0011_device_catalog` is recorded and the deep-UA column, catalog, capture-binding and missing-queue tables/triggers exist.
6. Run the fresh-install, populated 2.3.2 upgrade, catalog-capture and full Playwright checks before owner acceptance.
7. Do not apply to production before owner approval and independent migration testing.

Migration 0010 is forward-only. Migrations 0001–0009 are unchanged. Stage B extends the still-unapproved 0010 candidate with import-job request hashes, attempt counts, two-minute worker leases, source-row JSON, processing timestamps and row-to-link idempotency columns/indexes. It also extends the admin audit action constraint for import job creation/cancel/retry and aligns the QR design JSON default with the encoder. It adds expiration/schedule timezones, opening/completed/cancelled counters, expiry marker, lifecycle fields, folders/tags, destination revisions and lifecycle audit events. It backfills opening/completed/cancelled counters only from observable 2.3.2 `accepted`, `server_only` and `declined` decisions. Closed-tab openings were intentionally not stored and are not inferred. The migration does not alter the three-second notice revision or collection semantics.

## Historical 2.4.0 Stage D note

Stage D added optional `expiresAt` metadata inside the existing `smartlink_qr_designs.design` JSONB document without a new migration. That historical release boundary ended at migration 0010; it is superseded by the 2.5.0 forward-only migration 0011.


## 2.5.0 Stage 1 migration

`0011_device_catalog.sql` is forward-only. It adds `smartlink_clicks.deep_ua_signals` with a consent constraint that keeps it empty for declined and server-only rows. It creates the model-code-keyed `device_catalog` table, field evidence metadata, strict capture bindings linked to retained accepted click rows, completeness/missing-field triggers and `device_catalog_missing_queue`. It does not backfill historical visits or alter the three-second notice revision. Capture bindings cascade when their source visit row is deleted. The catalog stores non-identifying device-specification fields and deliberately keeps unknown values empty.

Migration `0011` must be tested on a disposable PostgreSQL 16 database before any owner decision. The background free-source lookup worker is not part of Stage 1; the queue is prepared but not consumed by a worker.


## 2.6.0 research-adapter migration

`0014_research_source_adapters.sql` is forward-only after 0013. It adds a bounded cached `robots_policy_text`, hourly request counters/budgets, and `device_research_source_targets` for the exact Wikidata P4723 → GSMArena model-ID locator. It registers Wikidata Query Service and the GSMArena pilot-compatible adapter with independent request budgets. Wikipedia's existing row and adapter are retained. GSMArena is seeded enabled under owner approval, but the worker must pass a fresh robots.txt check before any device-page fetch.

`0015_enable_gsmarena_candidate_source.sql` is a forward-only activation correction for databases that already applied the earlier paused 2.6.0 candidate. It enables GSMArena, clears cached robots state so the current policy is rechecked, and preserves any stricter administrator-configured interval/hourly/daily budgets.

Expected ledger after a complete fresh install: 15 migration rows (0001–0015). Verify source rows in lexical `source_key` order: `gsmarena` enabled at 15 seconds / 4 per hour / 8 per day; `wikidata_wdqs` enabled at 10 seconds / 10 per hour / 30 per day; and the existing `wikipedia_en` row. Do not hand-edit applied migrations. Test fresh install and populated 2.3.2 upgrade on disposable PostgreSQL 16 first.

# Database migration guide — 2.4.0 Stage B checkpoint

1. Back up the target database using the operator's approved procedure.
2. Confirm migrations 0001–0009 are present in `schema_migrations` and byte-identical to the 2.3.2 baseline.
3. Review `db/migrations/0010_advanced_link_platform.sql` on a disposable database.
4. Apply using `npm run db:migrate` against a disposable PostgreSQL 16 database first.
5. Verify `0010_advanced_link_platform` is recorded and the new constraints/indexes/tables exist.
6. Run the populated 2.3.2 upgrade tests and lifecycle Playwright tests before any owner decision.
7. Do not apply to production before owner approval and independent migration testing.

Migration 0010 is forward-only. Migrations 0001–0009 are unchanged. Stage B extends the still-unapproved 0010 candidate with import-job request hashes, attempt counts, two-minute worker leases, source-row JSON, processing timestamps and row-to-link idempotency columns/indexes. It also extends the admin audit action constraint for import job creation/cancel/retry and aligns the QR design JSON default with the encoder. It adds expiration/schedule timezones, opening/completed/cancelled counters, expiry marker, lifecycle fields, folders/tags, destination revisions and lifecycle audit events. It backfills opening/completed/cancelled counters only from observable 2.3.2 `accepted`, `server_only` and `declined` decisions. Closed-tab openings were intentionally not stored and are not inferred. The migration does not alter the three-second notice revision or collection semantics.

## Stage D note

Stage D adds optional `expiresAt` metadata inside the existing `smartlink_qr_designs.design` JSONB document and does not require a new migration. Migration 0010 remains the next forward-only migration after 0009; no 0011 file is created.

# Upgrade guide — 2.3.2 to 2.4.0 (staged)

This Stage B checkpoint extends the forward-only migration `0010_advanced_link_platform`. Migrations 0001–0009 must remain byte-identical to the 2.3.2 baseline. Test the upgrade on a populated disposable PostgreSQL 16 copy first. Migration 0010 adds lifecycle fields, counters, folders/tags, destination revisions and lifecycle events, plus resumable bulk-job request hashes/leases/source rows, idempotent link-row identity, QR design/event defaults and bulk-job audit actions. It remains the next migration after 0009. It backfills counters only from recorded 2.3.2 decisions; closed-tab openings are not inferred.

Before applying the migration:

1. Create and verify an operator-approved backup.
2. Compare migrations 0001–0009 to the baseline and verify `schema_migrations`.
3. Run fresh-install and populated-upgrade tests on a disposable database.
4. Review expiration and schedule timezone handling, usage caps, password gate, single-use concurrency, archive/recycle, folders/tags, bulk edits and revision rollback.
5. Verify the unchanged three-second notice: local-only collection during countdown, payload sent only after completion, explicit cancellation stores minimal accounting, tab close sends nothing, and the no-script delay remains three seconds.
6. Confirm production remains untouched until Karn approves the exact audited package.

This Stage B archive is not a complete 2.4.0 release and is not approved for production upgrade. Remote URL tools, remaining Security Center workflows, dashboard metrics, screenshots and complete release verification remain outstanding.


## Stage B import and QR behavior

The same candidate migration also adds bulk import worker leases and per-row retry/idempotency metadata. Admin-created and public short URLs receive a default QR design/event record. The QR payload is the stable short URL; it is not rewritten when the destination changes. Test the migration and job worker on a disposable PostgreSQL 16 database before any owner-approved deployment.

### Stage D QR metadata compatibility

The optional QR expiration timestamp is stored in the existing `smartlink_qr_designs.design` JSONB object. Older design records without `expiresAt` are interpreted as non-expiring. No additional database migration is required beyond migration 0010.

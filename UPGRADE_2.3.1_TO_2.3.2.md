# Upgrade guide — 2.3.1 to 2.3.2

## Source baseline

Build 2.3.2 from the owner-supplied deployed 2.3.1 final archive with SHA-256:

`6c440dd590629f3bb704ccaf62a149d8b7502bef07bb11801dcaf57e36433225`

The attached archive actually available in this workspace is 385,562 bytes with SHA-256 `6c440dd590629f3bb704ccaf62a149d8b7502bef07bb11801dcaf57e36433225`. The owner-stated checksum `a92812e92246d6b11ae11f2c63c5eb6bb7d4bb81830cfada7621c614944371df` did not match this attached file. Its internal manifest verified, and its package version is 2.3.1. The package preserves this source tree and root-level ZIP layout. Migrations `0001–0008` are byte-identical. This guide does not authorize deployment; use an isolated database branch for rehearsal and obtain owner approval before production migration.

## Database migration

Apply `0009_compact_opening_notice.sql` using the existing migration runner:

```sh
npm ci
npm run db:migrate
```

Migration 0009:

- Adds nullable `visitor_cookie_hash char(64)` with a hex CHECK and a partial index.
- Adds `request_metadata jsonb NOT NULL DEFAULT '{}'` with an object CHECK.
- Replaces `smartlink_clicks_consent_status_check` with accepted, declined and constrained `server_only` branches.
- Keeps cancelled/declined rows free of IP, UA, visitor-cookie hash, request metadata, browser/device observations, fingerprint and trust fields.
- Allows server-only rows to retain server-observable request evidence while requiring client-only screen/runtime observations, fingerprints and trust values to remain absent.
- Adds a partial index for server-only records.
- Increments settings revision once to invalidate opening tokens signed with the previous notice/token format.

A fresh install ends at settings revision 4 with 90-day default retention. Existing Smartlink rows, historical visit content, retention settings and expiry timestamps are preserved. No rows are seeded or backfilled with visitor-cookie values.

## Application behavior change

- The old large notice/choice page is replaced by a two-line three-second opening notice.
- Browser observations are collected locally in memory during the countdown and transmitted only after countdown completion.
- Cancel stores minimal link/time accounting; passive close before countdown completion stores nothing.
- JavaScript-disabled browsers use a three-second meta refresh and create a server-only request record.
- A 90-day first-party visitor cookie is set on the notice response; only its HMAC is stored and used for repeat-click grouping.
- Admin Records, Devices, dashboard, Smartlink views and exports now show full-browser, cancelled and server-only visit types.

## Pre-deployment checks

1. Back up the database and rehearse migration 0009 on a restored/isolated copy.
2. Verify all prior ledger entries and byte identity of migrations 0001–0008.
3. Run `npm ci`, `npm run check`, `npm run build`, `npm run test:unit` and `npm run test:local` against PostgreSQL 16.
4. Test full-browser continuation, request ordering, Cancel, close-before-countdown, delayed collection timeout, no-JS meta refresh, cookie persistence, mixed admin records, exports, abuse reports and retention cleanup.
5. Inspect responsive screenshots at 360px and desktop width, including reduced-motion behavior.
6. Confirm `SESSION_SECRET`, `RATE_LIMIT_SECRET`, `DATABASE_URL`, direct migration URL and `CRON_SECRET` are unchanged and configured.
7. Confirm no production deployment, database migration or environment change occurs until owner approval.

## Rollback

Migration 0009 is forward-only. Do not edit or remove the ledger entry or attempt an ad-hoc reverse migration. If the application release must be rolled back after migration, keep the new schema and deploy only a reviewed compatible application version. Restore from a tested backup only under the owner's database recovery procedure.

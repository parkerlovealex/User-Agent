# Upgrade guide — 2.2.0 to 2.3.0

## Scope

This guide upgrades the audited 2.2.0 Advanced Device Intelligence source to 2.3.0 Public Homepage and URL Shortener. It applies migration `0007_public_shortener.sql` after the already-applied migrations `0001–0006`.

Do not use this package to upgrade an unaudited or modified 2.2.0 tree without first reconciling the source.

## 1. Confirm the baseline

The supplied audited 2.2.0 archive had:

- Size: 315,435 bytes
- SHA-256: `e114ff08d5d0b3a97575a7f8b6fe95ac9b0726ef220ef9fe28f6fb68f36d8da9`

Check the source archive and compare its `SHA256SUMS.txt` before using it as an upgrade baseline.

## 2. Prepare an isolated environment

1. Back up the database and rehearse restoration.
2. Create an isolated PostgreSQL/Neon branch with a copy of the 2.2.0 schema and test data.
3. Keep the existing production environment variable names and values. No new paid provider or API key is required.
4. Use Node.js 22.22.2 or newer and npm 10.9 or newer.
5. Keep `DATABASE_URL` pooled and `MIGRATION_DATABASE_URL` direct/unpooled for the same isolated database.
6. Do not point the test runner at production.

## 3. Install and check the source

```sh
npm ci
npm run check
npm run build
```

Do not proceed if any command fails. Keep the existing secrets and variable names:
`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, `SESSION_SECRET`,
`RATE_LIMIT_SECRET`, `CRON_SECRET`, `DATABASE_URL`, `MIGRATION_DATABASE_URL`,
`NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_DISAGREE_REDIRECT_URL` and
`IP_ENRICHMENT_ENABLED`.

`IP_ENRICHMENT_ENABLED` remains unused. No external IP provider is called.

## 4. Apply migration 0007

Use a direct connection to the isolated database:

```sh
npm run db:migrate
```

The migration runner:

- Takes the existing PostgreSQL advisory lock.
- Applies only migrations missing from `schema_migrations`.
- Wraps each migration and ledger entry in one transaction.
- Skips already applied migrations.
- Does not edit or rerun migrations `0001–0006`.

Migration 0007 adds:

- `smartlinks.source` (`admin_created` or `public_shortener`).
- `smartlinks.internal_number`.
- `smartlinks.is_custom_alias`.
- Generated `smartlinks.canonical_slug` and case-insensitive unique index.
- Public slug and internal-number constraints.
- `smartlink_public_link_number_seq`.
- `smartlink_abuse_reports` with expiry and hashed reporter IP field.
- Abuse-report indexes and admin audit target/action values.
- A consent revision increment.

Existing links are classified as `admin_created`. Their slugs, destinations, fallback URLs, status, visits and expiry values are preserved. The sequence starts at 1 for public shortener links; its values are never reused after deletion or transaction rollback.

The migration increments `smartlink_settings.revision` to invalidate pending 2.2.0 openings. Existing retention settings and visit expiry values are not rewritten. A fresh installation ends at revision 3 with 90-day default retention.

## 5. Verify the database

```sql
SELECT version FROM schema_migrations ORDER BY version;
SELECT retention_days, collection_enabled, revision FROM smartlink_settings;
SELECT source, count(*) FROM smartlinks GROUP BY source ORDER BY source;
SELECT count(*) AS pending_reports
FROM smartlink_abuse_reports
WHERE status = 'pending' AND expires_at > now();
SELECT indexname
FROM pg_indexes
WHERE tablename = 'smartlinks'
  AND indexname = 'smartlinks_canonical_slug_uidx';
```

A standard 2.3.0 database has seven migration entries, a single settings row and the canonical slug index. Existing links should have `source='admin_created'`. The abuse-report table should initially be empty. No links or reports are seeded by the migration.

## 6. Run migration and workflow tests

Use a disposable loopback PostgreSQL server:

```sh
SMARTLINK_TEST_PG_URL=postgresql://127.0.0.1/postgres npm run test:local
```

The harness creates and drops dedicated databases. It verifies fresh install, populated 2.1.0 upgrade through all migrations, public slug constraints, canonical uniqueness, migration rerun, decline constraints and browser workflows. Do not point this command at a production database.

## 7. Review public behavior before deployment

- Homepage displays the current User-Agent and a trusted IP only when supplied by Vercel.
- Homepage values are not persisted and no intelligence collector runs there.
- Automatic slugs are exactly four approved characters with all three character classes.
- Custom aliases are 4–7 approved characters.
- Availability status is above the custom alias input and stale responses cannot overwrite a newer value.
- New public links use `/{slug}`; existing `/s/{slug}` links still work.
- Internal `Link N` values remain private.
- Public link decline continues to the destination with minimal consent accounting only.
- Administrator-created links retain their configured fallback.
- Destination host and URL are visible before the consent choice.
- Social metadata is Smartlink-branded and does not import destination metadata.
- Abuse reports appear in admin and can be reviewed, dismissed or disabled.
- No BotID, paid provider, accessibility signal or prohibited fingerprint method is introduced.

## 8. Rollback and operational notes

Migrations are forward-only. Do not edit or delete migration files or remove ledger entries to force a rollback. If a deployment must be reversed, use the previously audited application with a compatible schema only after reviewing compatibility; otherwise restore a tested backup or prepare a new reviewed forward migration.

No deployment is performed by this package. The owner handles Vercel, GitHub, Neon and production approval after the independent audit.

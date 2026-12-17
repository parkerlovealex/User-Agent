# Upgrade instructions — 2.1.0 to 2.2.0

## Before applying

1. Use an isolated Neon development branch or disposable PostgreSQL database. Do not use production for the independent audit.
2. Take a recoverable backup and verify that it can be restored.
3. Confirm the existing 2.1.0 migration ledger contains `0001` through `0005`.
4. Use Node.js `22.22.2` or newer and the package manager version supported by the project.
5. Install the locked dependencies with `npm ci`.
6. Copy `.env.example` to a local-only `.env.local` and configure the existing environment variables for the isolated database and test admin account. Do not place secrets in the release ZIP.

## Apply migration

Set `MIGRATION_DATABASE_URL` to a direct, SSL-enabled connection for the isolated database branch. Keep `DATABASE_URL` set to the application URL expected by the serverless runtime.

```bash
npm run db:migrate
```

The migration runner takes an advisory lock and applies only missing migrations. On a 2.1.0 database, it should apply only:

```text
0006_advanced_device_intelligence.sql
```

Migration `0006`:

- Adds advanced observation and Vercel metadata JSONB fields.
- Adds Fingerprint v2 shadow fields and a partial comparison index.
- Adds trust-score version and evidence categories to accepted visits and anonymous security counters.
- Labels existing scored visits and security-counter assessments `trust-v1-legacy` with `legacy_unclassified` evidence without recalculating scores.
- Preserves existing visit expiry, security-counter expiry and configured retention days.
- Increments the consent revision to invalidate outstanding 2.1.0 openings after the disclosure update.
- Extends the declined-row CHECK constraint to prohibit all new intelligence fields.
- Adds partial indexes for v2 hashes and versioned trust assessments.
- Increments `smartlink_settings.revision` once to invalidate outstanding 2.1.0 openings. A fresh install ends at revision 2 and retention 90; an existing operator's retention setting is preserved.

Migrations `0001–0005` must not be edited.

## Verify

```bash
npm run check
npm run test:unit
npm run test:local
npm run build
```

Run the full Playwright suite separately where the supported browser binaries are installed:

```bash
npm run test:e2e
```

Review the new consent disclosure and privacy page, test both Accept and Decline, confirm declined rows contain only minimal consent accounting, and verify Fingerprint v1 remains the production duplicate decision. Confirm Fingerprint v2 is visible as a shadow comparison only. Review the admin export to confirm it does not contain the v2 HMAC, normalized v2 fingerprint material or JA3/JA4 digests.

## Environment and integrations

No new environment variable, provider API key, paid service or BotID configuration is required. The existing `IP_ENRICHMENT_ENABLED` variable is not used by this release. Only Vercel-provided JA3/JA4 and coarse geo headers are read when present.

## Rollback and recovery

There is no destructive down migration. Do not edit or remove a migration ledger entry to force a rerun. If the migration has committed and rollback is required, restore the verified backup to an isolated branch or apply a reviewed forward correction. Do not use an unreviewed SQL reversal against production.

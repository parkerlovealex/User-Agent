# Upgrade guide — CPA Smartlink 2.3.0 to 2.3.1

## Scope and prerequisites

This forward-only upgrade changes custom public-alias validation from the automatic-slug alphabet to ASCII letters and digits. It preserves the deployed 2.3.0 application architecture, all links and all visit records. Use Node.js >=22.22.2 and npm >=10.9.0. Test against a disposable PostgreSQL 16 database or isolated branch first. Do not run this guide against production as part of the source audit.

The owner-supplied deployed 2.3.0 final archive used as the source baseline was 374,111 bytes with SHA-256 `a92812e92246d6b11ae11f2c63c5eb6bb7d4bb81830cfada7621c614944371df`. Its ZIP checksum and integrity were verified before editing.

## Files and migration

- Migrations `0001–0007` must remain unchanged.
- Apply `db/migrations/0008_custom_alias_alphanumeric.sql` using `npm run db:migrate`.
- The migration replaces `smartlinks_public_slug_check`. Custom public aliases (`is_custom_alias=true`) accept `[A-Za-z0-9]{4,7}`. Automatically generated public slugs (`is_custom_alias=false`) remain exactly four characters from `34679CdfHjKmnPrUvWxY` and must contain uppercase, lowercase and numeric characters.
- The generated `canonical_slug` and unique index are unchanged and continue to enforce case-insensitive uniqueness.
- Reserved route checks remain in application validation and availability/create handlers.
- Consent revision remains unchanged because consent text and collection behavior are unchanged. Retention remains 90 days by default; existing retention and expiry values are preserved.

## Upgrade

1. Back up the isolated test database.
2. Confirm the migration ledger contains `0001` through `0007`.
3. Deploy no files yet; install the 2.3.1 source into a test workspace and run `npm ci`.
4. Set `MIGRATION_DATABASE_URL` to the isolated direct PostgreSQL connection.
5. Run `npm run db:migrate`.
6. Confirm the ledger contains `0008_custom_alias_alphanumeric`.
7. Verify existing links and visits remain unchanged.
8. Verify `adjd` and `Jdjd` are valid custom aliases; underscore, spaces and punctuation are invalid; reserved aliases are unavailable; case variants collide.
9. Generate multiple automatic slugs and confirm each remains four characters from the original restricted alphabet with all three character classes.

## Verification SQL

```sql
SELECT version FROM schema_migrations ORDER BY version;
SELECT retention_days, revision FROM smartlink_settings WHERE singleton;
SELECT slug, source, is_custom_alias FROM smartlinks ORDER BY created_at DESC LIMIT 20;
SELECT indexname FROM pg_indexes WHERE tablename='smartlinks' AND indexname='smartlinks_canonical_slug_uidx';
SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname='smartlinks_public_slug_check';
```

A standard 2.3.1 database has eight migration ledger entries. A fresh install retains 90-day retention and consent revision 3. Existing 2.3.0 settings revision is not incremented by migration 0008.

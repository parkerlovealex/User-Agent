# Migration 2.9.0 — TechAPI device research

- **Filename:** `db/migrations/0020_techapi_device_research.sql`
- **Sequence:** 0020, immediately after 0019.
- **Changes:** adds `device_research_sources.last_success_at`; creates `techapi_collection_cache` with JSON object validation, content hash and expiry; inserts the `techapi` source row with hostname `gettechapi.github.io`, adapter `techapi_static_json`, no credentials, 5-second minimum interval, six requests/hour, twelve/day, and `enabled=false`.
- **Idempotency:** uses `ADD COLUMN IF NOT EXISTS`, `CREATE TABLE/INDEX IF NOT EXISTS`, `ON CONFLICT DO NOTHING`, and migration-ledger conflict handling.
- **Data safety:** no catalog records or field evidence are rewritten; no candidate is promoted; the source is disabled until an administrator enables it.
- **Execution:** this deliverable only packages the migration. It was **not run** against production or any connected database. Apply through the normal migration process with `npm run db:migrate`.

# 2.8.0 migration report

## Forward-only migration

Follow-up file: `db/migrations/0019_whatsapp_in_app_browser_link_template.sql`

- Follows `0018_add_popular_app_link_templates.sql`; the original 16 rows are in migration 0017 and 35 popular-app rows are in migration 0018.
- Adds one row to `smartlink_link_templates`.
- Keeps all 16 original template rows unchanged.
- New rows use `evidence_status='candidate'`, `publication_status='enabled'`, `enabled=true`, and `policy_version=2`.
- Registers `0019_whatsapp_in_app_browser_link_template` in `schema_migrations`.
- Uses an upsert for deterministic reconciliation if the migration is executed manually before its ledger row is recorded; the migration runner normally skips an applied version.

## Catalogue agreement

- TypeScript catalogue: 52 unique template IDs.
- Migration 0017: 16 original rows.
- Migration 0018: 35 new rows.
- Migration 0019: one WhatsApp browser-handoff row.
- Combined seed rows: 52.
- Nested input fields: 65.
- Link status: 42 fallback-only, 10 not-verified, 0 verified.
- New app rows are candidate-grade in the database because physical-device handoff tests have not been completed.

## Verification query

```sql
SELECT count(*) AS enabled_templates
FROM smartlink_link_templates
WHERE enabled=true AND publication_status='enabled';

SELECT template_id, evidence_status, enabled, publication_status, policy_version
FROM smartlink_link_templates
ORDER BY category, name;

SELECT version, applied_at
FROM schema_migrations
ORDER BY version;
```

The WhatsApp template uses the official `https://wa.me/?text=` click-to-chat route: it pre-fills the original HTTPS destination for a user to send to a contact. It cannot force an arbitrary destination directly into WhatsApp's in-app browser. The template is fallback-only, and the original HTTPS destination is stored as the website fallback.

Fresh-install expected values: 52 enabled/published templates and 19 migration-ledger entries.

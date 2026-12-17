# Migration 3.0.0

Apply the forward-only migrations before serving 3.0.0:

```bash
npm run db:migrate
```

- `0021_whatsapp_share_link_naming_and_app_links.sql` inserts the current `whatsapp-share-link` template, updates existing Smartlink foreign-key references from the legacy `whatsapp-in-app-browser` key, and removes the obsolete template row.
- `0022_smartlink_app_link_metadata.sql` adds nullable app ID, confirmed content-type ID and derived content-ID fields to Smartlinks. Android/iOS routes remain derived at request time from the static allowlist; raw schemes and packages are not stored as owner-editable values.

Application code still normalizes the legacy WhatsApp key to the new key for compatibility with stale values and backups. No migration changes the TechAPI source setting. TechAPI remains disabled by default. No new secret or credential is required.

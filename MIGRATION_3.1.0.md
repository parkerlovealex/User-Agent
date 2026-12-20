# Migration 3.1.0

1. Back up the Neon database.
2. Run `npm run db:migrate`; migration `0023_conversion_tracking_redirect_rules` is idempotent and records itself in `schema_migrations`.
3. Configure `DATABASE_URL` as before. No paid service or new environment secret is required.
4. Create conversion goals in Admin → Conversions. Copy the generated secret immediately; it is shown once and stored only as SHA-256.
5. Configure rules from Smartlinks → Redirect rules. Rules are ordered, first match wins, and every destination must pass the public HTTPS destination validator.
6. Conversion export is available from Admin → Conversions → Export CSV.

Postbacks require `X-Smartlink-Secret` and `X-Smartlink-Signature` (hex HMAC-SHA256 over `<timestamp>.<raw JSON body>`) and `X-Smartlink-Timestamp` (Unix seconds, within five minutes). Replayed signatures are rejected for ten minutes; idempotency keys independently prevent duplicate conversion rows. Include `goalId`, `linkId`, and a stable `idempotencyKey`; optional `clickId`, `value`, and `currency` are accepted. Repeated idempotency keys for a goal do not create duplicate conversions.

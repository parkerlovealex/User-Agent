# User-Agent database

The production database is Neon PostgreSQL in Singapore (`ap-southeast-1`).
Configure the pooled connection string as `DATABASE_URL` in the server
environment. Do not commit credentials.

Apply every numbered, idempotent migration with:

```sh
npm run db:migrate
```

The migration runner reads `.env.local` when present and applies SQL files in
`db/migrations` in filename order.

## Tables

- `visitor_sessions`: one consented visitor session per hashed session token.
- `consent_records`: consent version and acceptance timestamp.
- `page_views`: deduplicated page-view events for each session.
- `ip_intelligence_cache`: short-lived IP enrichment cache.
- `rate_limit_buckets`: hashed rate-limit keys and fixed-window counters.
- `admin_sessions`: keyed hashes of revocable seven-day owner admin sessions.
- `admin_audit_events`: owner sign-in, sign-out and record-deletion audit events.

Visitor sessions, consent records, page views, IP cache, rate-limit buckets and
admin audit events have expiry timestamps. The daily retention endpoint removes
expired rows. Application visitor and admin audit records use a 90-day retention
period, admin sessions expire after seven days, and short-lived rate-limit buckets
have shorter expiry windows.

## Admin provisioning

Set `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET` as server-only
Vercel environment variables. The configured owner email should be
`karn.sudipto@gmail.com`. Set a unique password with at least 16 characters and
generate `ADMIN_SESSION_SECRET` independently with at least 32 random
characters. Never put real credentials in source control or chat.

Admin login rate limits use the existing `rate_limit_buckets` table. The
application limits attempts to five per 15-minute window per client-IP key and
per submitted account key. Admin sessions use an opaque random token in an HttpOnly, Secure on
HTTPS, SameSite=Strict cookie with a seven-day lifetime.

Admin sign-in requires the database because the rate limiter and audit trail
are database-backed. If Neon is unavailable, login fails closed; no admin
session is issued.

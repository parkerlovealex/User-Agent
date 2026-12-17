# Deployment guide — 3.0.1

## 3.0.1 upgrade gate

1. Use Node.js `>=22.22.2` and run `npm ci`.
2. Run the full project checks from `package.json` (typecheck, lint, test suite and production build) in the deployment environment.
3. Apply forward-only migrations with `npm run db:migrate` against the same database used by `DATABASE_URL`, using `MIGRATION_DATABASE_URL` for migrations. No new migrations in 3.0.1; 3.0.0 added `0021_whatsapp_share_link_naming_and_app_links.sql` and `0022_smartlink_app_link_metadata.sql`.
4. Verify the migration ledger has 22 entries, the catalogue has 52 templates, and the TechAPI source remains disabled by default.
5. No new API credential or environment secret is required for app-link detection or short-link expansion. Keep the existing public shortener and database secrets server-side.
6. Test the notice and app associations on supported Android/iOS devices and in-app webviews before production rollout. The supplied research summary is not device-tested; iOS custom-scheme fallback remains disabled.

Do not deploy until the full checks and database migration have actually passed in the target environment. See `TEST_REPORT_3.0.1.md` for the limitations of the authoring environment used for this ZIP.

---

# Deployment guide — CPA Smartlink 2.8.0 audit candidate

**Do not deploy this package yet.** This is a complete source ZIP for owner audit. No production migration, GitHub, Vercel, Neon, DNS or live Smartlink operation was performed.

## Required verification before deployment

1. Use Node.js 22.22.2+ and npm 10.9+; run `npm ci`.
2. Run `npm run check`, `npm run build`, `npm run test:device-research`, `npm run test:local` and the complete Playwright suite.
3. Run fresh-install and populated 2.3.2 upgrade tests against disposable PostgreSQL 16 databases. Confirm migrations 0011–0019 and all 19 ledger entries, including all 52 enabled public link templates.
4. Set `NEXT_PUBLIC_SITE_URL` to the canonical production HTTPS origin before enabling public short-link creation. Keep `DATABASE_URL`, `RATE_LIMIT_SECRET` and the direct `MIGRATION_DATABASE_URL` configured for the same production database. Set `DEVICE_RESEARCH_CONTACT_URL` to a public HTTPS contact page before enabling research.
5. GSMArena is enabled by owner approval with a 15-second minimum interval, 4 requests/hour and 8/day. The worker must pass a fresh robots.txt check before a device-page fetch; denial, excessive Crawl-delay or termination blocks the source automatically. Do not bypass those blocks.
6. Verify independent hourly/daily budgets, 30/7-day cache, retries, source URLs/dates, candidate grade, exact-model matching, and admin review.
7. Confirm no source candidate is promoted to the 30-field verified catalog without the existing administrator review workflow.
8. Verify the unchanged three-second consent notice, privacy retention, and existing 2.5.0 Stage 1 owner-audited behavior.
9. Verify `GET /api/link-templates` returns all 52 expected IDs, including `telegram-native`, `instagram-profile`, `signal-chat`, `viber-chat` and `steam-app`. Test the WhatsApp click-to-chat handoff and original-HTTPS fallback, at least one HTTPS universal route, and the Viber URI on staging; confirm the configured fallbacks are safe and the opening notice shows the correct app name. Confirm the returned short URL uses the canonical production origin.
10. Obtain explicit owner approval for the exact archive, migration and deployment plan.

## Public Link Generator and shortener upgrade (2.8.0)

Before serving the 2.8.0 application, run `npm run db:migrate` against the same Neon branch/database used by `DATABASE_URL`, using the direct `MIGRATION_DATABASE_URL`. Migration `0017_reconcile_public_link_templates` reconciles the original 16-template catalogue. Migration `0018_add_popular_app_link_templates` adds 35 new candidate templates and migration `0019_whatsapp_in_app_browser_link_template` adds the WhatsApp click-to-chat share link. All three migrations are forward-only and recorded in `schema_migrations`; later administrator changes are not overwritten by subsequent deploys. Do not serve the new build against a database that has not applied migration 0019.

Verify the catalogue with:

```sql
SELECT count(*) AS enabled_templates
FROM smartlink_link_templates
WHERE enabled=true AND publication_status='enabled';

SELECT template_id, enabled, publication_status, policy_version
FROM smartlink_link_templates
ORDER BY category, name;
```

The expected enabled count on a fresh/reconciled database is 52. The public catalogue endpoint returns only database-enabled template IDs and returns 503 on database/schema failure. Public creation validates the enabled template and platform in the database. Ordinary HTTPS app-universal routes retain their own HTTPS destination as the safe browser fallback; the WhatsApp click-to-chat template retains the original target URL as its explicit fallback; custom URI routes use their explicit fallback. It resolves `NEXT_PUBLIC_SITE_URL` before inserting a Smartlink, so an invalid canonical origin cannot create a database row and then fail while building the response URL.

## Runtime limits

- Research batch maximum: three model codes, sequential, 42-second worker budget.
- Wikipedia: retained, secondary reference; robots-gated.
- Wikidata Query Service: 10-second minimum interval, 10/hour, 30/day.
- GSMArena: 15-second minimum interval, 4/hour, 8/day; exact `P4723`-derived target only; exact model-code match required.
- A source that disallows the path, returns a permanent block or exceeds safe crawl delay is paused. Rate-limited/terminated calls cool down and retry later.
- GSMArena page date is null unless HTTP Last-Modified is supplied. Its license is not asserted.

## Verification caveat

The authoring runtime has Node 22.16.0 and no installed project `node_modules`; the project requires Node 22.22.2+. Unit/static checks can run, but the full Next build, PostgreSQL 16 integration and Playwright suite must be run in the owner environment. This report must not be read as a production approval.

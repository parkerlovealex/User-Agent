# Upgrade guide — 2.5.0 to 2.6.0

1. Back up the target database and verify restore on an isolated branch.
2. Use Node 22.22.2+ and npm 10.9+. Run `npm ci`.
3. Review migrations 0011–0015 in order. Do not edit historical migrations.
4. Apply `npm run db:migrate` to a disposable PostgreSQL 16 database first. Verify 15 ledger entries and the new `device_research_source_targets`, `robots_policy_text`, `hourly_budget`, `requests_this_hour` and `hour_reset_at` fields.
5. Confirm source budgets: Wikipedia 8s/80 hourly/80 daily; Wikidata 10s/10 hourly/30 daily; GSMArena 15s/4 hourly/8 daily.
6. Run `npm run check`, `npm run build`, `npm run test:device-research`, `npm run test:local` and the full Playwright suite.
7. GSMArena ships enabled under owner approval with 15-second minimum pacing, 4 requests/hour and 8/day. The worker checks current robots rules before device-page requests and automatically blocks disallowed paths, excessive Crawl-delay or terminated responses. Do not bypass blocks with browser mode, alternate hosts or unbounded retries.
8. Set `DEVICE_RESEARCH_CONTACT_URL` to a public HTTPS contact page.
9. Review research candidates in Admin. No source result is auto-promoted to verified catalog fields.
10. Obtain explicit owner approval before production migration or deployment.

Migrations 0014 and 0015 are forward-only and do not rewrite migrations 0011–0013 or existing catalog evidence. Migration 0015 safely enables the owner-approved GSMArena candidate source and forces a fresh robots.txt check while preserving stricter pacing/budget settings.

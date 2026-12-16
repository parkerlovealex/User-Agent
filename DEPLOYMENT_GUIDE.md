# Deployment guide — CPA Smartlink 2.6.0 audit candidate

**Do not deploy this package yet.** This is a complete source ZIP for owner audit. No production migration, GitHub, Vercel, Neon, DNS or live Smartlink operation was performed.

## Required verification before deployment

1. Use Node.js 22.22.2+ and npm 10.9+; run `npm ci`.
2. Run `npm run check`, `npm run build`, `npm run test:device-research`, `npm run test:local` and the complete Playwright suite.
3. Run fresh-install and populated 2.3.2 upgrade tests against disposable PostgreSQL 16 databases. Confirm migrations 0011–0015 and all 15 ledger entries.
4. Set `DEVICE_RESEARCH_CONTACT_URL` to a public HTTPS contact page before enabling research. `NEXT_PUBLIC_SITE_URL` is the fallback and must also be public HTTPS.
5. GSMArena is enabled by owner approval with a 15-second minimum interval, 4 requests/hour and 8/day. The worker must pass a fresh robots.txt check before a device-page fetch; denial, excessive Crawl-delay or termination blocks the source automatically. Do not bypass those blocks.
6. Verify independent hourly/daily budgets, 30/7-day cache, retries, source URLs/dates, candidate grade, exact-model matching, and admin review.
7. Confirm no source candidate is promoted to the 30-field verified catalog without the existing administrator review workflow.
8. Verify the unchanged three-second consent notice, privacy retention, and existing 2.5.0 Stage 1 owner-audited behavior.
9. Obtain explicit owner approval for the exact archive, migration and deployment plan.

## Runtime limits

- Research batch maximum: three model codes, sequential, 42-second worker budget.
- Wikipedia: retained, secondary reference; robots-gated.
- Wikidata Query Service: 10-second minimum interval, 10/hour, 30/day.
- GSMArena: 15-second minimum interval, 4/hour, 8/day; exact `P4723`-derived target only; exact model-code match required.
- A source that disallows the path, returns a permanent block or exceeds safe crawl delay is paused. Rate-limited/terminated calls cool down and retry later.
- GSMArena page date is null unless HTTP Last-Modified is supplied. Its license is not asserted.

## Verification caveat

The authoring runtime has Node 22.16.0 and no installed project `node_modules`; the project requires Node 22.22.2+. Unit/static checks can run, but the full Next build, PostgreSQL 16 integration and Playwright suite must be run in the owner environment. This report must not be read as a production approval.

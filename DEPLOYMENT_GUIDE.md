# Deployment guide — CPA Smartlink 2.5.0 Stages 1–3 audit candidate

**Do not deploy this package yet.** It is a code-review ZIP. Migration 0012, the full TypeScript/Next build, Playwright suite and PostgreSQL 16 migration workflow have not been executed in this build environment.

Before any future deployment:

1. Use Node.js 22.22.2+ and npm 10.9+; run `npm ci`.
2. Run `npm run check`, `npm run build`, `npm run test:device-research`, `npm run test:local` and the full Playwright suite.
3. Run fresh-install and populated 2.3.2 upgrade tests on disposable PostgreSQL 16 databases. Confirm ledger entries 0011 and 0012 and the source/candidate/match tables.
4. Set `DEVICE_RESEARCH_CONTACT_URL` to a public HTTPS contact page (or verify `NEXT_PUBLIC_SITE_URL` is public HTTPS) before enabling the research source.
5. Review `STAGE_2_SOURCE_REVIEW_2.5.0.md`. Current English Wikipedia robots rules disallow both configured REST paths, so the source must remain blocked; do not bypass this. Wikidata and GSMArena adapters are not included. TechAPI requires explicit owner approval of CC BY-SA 4.0 share-alike obligations before integration; no OEM or GSMArena scraper is included.
7. Verify source rate limits, cache, retries, candidate review, field-history audit and signal conflict review.
8. Review privacy/security documentation and verify the exact three-second notice behavior.
9. Obtain explicit owner approval for the exact archive, migration and deployment plan.

No production credentials are included. No production GitHub, Vercel, Neon, DNS or live Smartlink changes were performed for this package. Do not apply migrations 0011 or 0012 to production before independent audit and owner approval.

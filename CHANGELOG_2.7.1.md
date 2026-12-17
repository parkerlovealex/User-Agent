# Changelog — 2.7.1

## Public Link Generator, template reconciliation and shortener API repair

- Added forward-only migration `0017_reconcile_public_link_templates.sql`. It upserts all 16 documented public templates, including `telegram-native`, and reconciles each row to `enabled=true` and `publication_status='enabled'` for the 2.7.1 rollout. The migration is recorded in the schema ledger and is not re-applied on later deployments, so later administrator changes remain intact.
- Added `check:link-template-seed` to the standard `npm run check` pipeline. Its structure-aware parser reads only top-level template objects, parses nested field definitions and SQL `VALUES` tuples, then validates all 16 unique templates, 21 field definitions, source URLs, recipient/input contracts, platform arrays, migration seeds and enablement upsert.
- Changed `GET /api/link-templates` to return an explicit 503 on database/schema failure instead of silently presenting Website as the only available template.
- Public short-link creation now checks that every resolved template (including Website) is enabled and published, validates selected platform compatibility, and validates the template policy version before insertion.
- Moved canonical `NEXT_PUBLIC_SITE_URL` resolution before the shortener database write. A missing/invalid production origin can no longer create a link row and then fail while constructing the API response URL.
- Redesigned the Link Generator as a symmetrical app-icon tile grid using Lucide icons, compact category filters and search, followed by selected-app fields, a platform/action selector where applicable, a link preview, and Copy / Test / Use actions. No emoji icons are used.
- Preserved the public homepage, URL Shortener, app launch notice, three-second countdown, app-name/destination disclosure, cancellation, automatic launch attempt, HTTPS fallback and all existing URI validation rules.
- Updated browser acceptance coverage for the icon-tile picker, the complete enabled template catalogue, Telegram URI creation, and custom HTTPS alias creation. Updated fresh PostgreSQL migration-count checks to 17 and verified the 16 seeded public templates.

## Deployment requirement

Apply pending database migrations with `npm run db:migrate` against the same database used by `DATABASE_URL` before serving the 2.7.1 build. Confirm all 16 templates are enabled and `GET /api/link-templates` includes `telegram-native`. Configure `NEXT_PUBLIC_SITE_URL`, `DATABASE_URL` and `RATE_LIMIT_SECRET` in production. No production database, Vercel, GitHub or live deployment operation was performed while preparing this archive.

## 2.7.1 seed-checker audit correction

- Hardened `scripts/check-link-template-seed.mjs` after an independent audit exposed false duplicate/missing-field results from brittle text parsing. The checker now balances TypeScript array/object delimiters, parses top-level template objects separately from nested field objects, parses SQL tuple values and `ARRAY[...]` fields, and validates catalogue-to-migration field parity. No catalogue seeds or runtime behavior were changed.

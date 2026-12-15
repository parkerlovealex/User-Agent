# CPA Smartlink Device Intelligence 2.1.0

## Release summary

This release continues the supplied Smartlink 2.0.0 ZIP. Its SHA-256 was `232b0fcb8b8ae3e657508ba033c69bc53b3b4d11a9697addd69838415fd426b4`. No repository push, deployment or production database access took place.

- Public checker and lookup tools were already absent. They remain unavailable. The old documentation and the decline path that skipped recording the decision have been replaced.
- Active links now have a fallback URL. Declining creates a minimal visit and works without JavaScript. Accepting starts device collection only after server consent. Successful storage returns the destination. Timeouts and failed requests use the fallback.
- Versioned server fingerprints link consenting visits across Smartlinks. Each scored visit has a 0–100 trust score, risk level, positive and negative reasons and explanation. Matches and scores can be wrong and cannot establish fraud.
- The owner console includes activity, totals, per-link rates, searchable devices, paged histories, visit evidence, IP history, copying, filtered CSV and JSON export and confirmed deletion. Security changes include one-use tokens, link and settings revision checks, bounded inputs, origin checks, throttling and nonce-based CSP.

## Database and navigation

The first four migrations are byte-identical to the original files. Forward migration `0005_device_intelligence.sql` adds fallback URLs, link revisions, minimal declines, device and trust evidence, IP and JSON fields, indexes and anonymous rejection totals. Live visit rows determine device histories. Deletion and expiry remove those observations from the history.

New settings default to 90 days. Existing settings and historical consent records are preserved. Review migrated fallback URLs, which initially match each link’s destination. Scheduled cleanup runs through `/api/maintenance/retention` at 03:00 UTC daily.

Visitors use `/s/{slug}` and `/privacy`. The two POST endpoints are `/api/consent` and `/api/collect`. Owner routes include `/admin/login`, `/admin`, `/admin/smartlinks`, `/admin/devices/{hash}`, `/admin/records/{id}`, their list pages and `/admin/settings`. Filtered download uses `/api/admin/export`.

## Verification

| Check                                    | Result                                                                                                                                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clean installation and production build  | Passed on Node 24.24.0 and npm 11.21.3 with the supplied lockfile.                                                                                                                                 |
| `npm run check`                          | Passed ESLint, TypeScript, Prettier, Stylelint, design tokens and contrast.                                                                                                                        |
| PostgreSQL 18.7                          | Fresh installation, upgrade from populated 0002, upgrade from 0004, rerun safety and cleanup passed in isolated databases.                                                                         |
| Production-server tests                  | 51 tests passed in the full run. That includes 26 logic checks, owner login setup, 14 database and API tests and 10 workflows across Chromium, Firefox, WebKit, emulated Android and emulated iOS. |
| Desktop Google Chrome and Microsoft Edge | Four additional tests failed at browser startup. Both binaries reported `socket() failed: Operation not permitted` before reaching the app. The full 55-test command exited nonzero.               |

Tests exercised owner sign-in and logout, protected routes, origin validation, link CRUD, both consent paths, no-script navigation, stale and reused tokens, rollback, simultaneous matching, IP changes, risk reasons, filters, statistics, pagination, copy, export, retention and deletion. Browser runs used a local Neon-compatible transport with real PostgreSQL. Mobile projects were emulations. Live Neon, Vercel, HTTPS delivery, cron invocation and physical devices remain unverified. The baseline ESLint version produced a deprecation warning during installation.

## Install and first use

1. Extract the ZIP. Run `npm ci`, copy `.env.example` to `.env.local` and set the site origin and pooled and direct Neon URLs for a test branch.
2. Define the only owner using `ADMIN_EMAIL`, `ADMIN_PASSWORD` (16–256 characters) and `ADMIN_SESSION_SECRET`. Keep the existing `SESSION_SECRET`, `RATE_LIMIT_SECRET` and `CRON_SECRET`. New setups need four distinct random secrets of at least 32 characters.
3. Back up and rehearse the upgrade first. Run `npm run db:migrate` and `npm run dev`. The installer seeds settings only. From a ledger at 0002 the pending files are 0003–0005.
4. Sign in, review **Settings**, then open **Smartlinks** → **Create Smartlink**. Supply the name, destination and fallback, choose an optional unique slug and save as active. Copy the URL and try each decision in a separate opening.
5. Before production, review the README, run `npm run deploy:check` with deployment values and verify the two outstanding desktop browser projects on a compatible host. Use `npm run build` and `npm start` for a local production build. Verify HTTPS cookies, trusted IP handling and scheduled cleanup in staging.

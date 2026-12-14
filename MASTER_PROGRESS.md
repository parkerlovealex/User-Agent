# Master progress — CPA Smartlink Device Intelligence

## Current release

- Current release: 2.3.1 — Custom Alias Alphabet Correction.
- Stage: implementation and packaging complete; awaiting Muse re-audit.
- Release artifact: `CPA-Smartlink-Device-Intelligence-2.3.1.zip` (standalone archive, application files at ZIP root).
- Deployment: not performed.
- Production access: none.

## Last verified baseline

- Release: audited 2.2.0.
- Archive: `CPA-Smartlink-Device-Intelligence-2.2.0-audited.zip`.
- Size: 315,435 bytes.
- SHA-256: `e114ff08d5d0b3a97575a7f8b6fe95ac9b0726ef220ef9fe28f6fb68f36d8da9`.
- Muse independently approved 2.2.0 and reported npm ci, production build, PostgreSQL 16 local suite (58/58), Chromium, branded Chrome, branded Edge, Firefox, WebKit, Android, iOS and screenshot checks passed for that baseline.
- Those results are manager-provided audit evidence; they were not rerun in this 2.3.0 environment.

## Completed in 2.3.0

- Public `/` homepage with request User-Agent and trusted Vercel IP display.
- Homepage copy controls and private no-store rendering; no homepage intelligence persistence or browser probing.
- Account-free public shortener.
- Crypto-random four-character automatic slug generation from the approved alphabet with uppercase/lowercase/digit requirements.
- 4–7 character custom alias validation.
- Live availability endpoint and client states, 300 ms debounce, cancellation and stale-response protection.
- Hashed-IP rate limits for public creation, availability and abuse reports.
- Root-domain `/{slug}` route and preserved `/s/{slug}` legacy route.
- Case-insensitive canonical slug uniqueness at the database layer.
- Atomic non-reused public internal numbering.
- `admin_created` / `public_shortener` source classification.
- Unified Smartlink consent, collection, fingerprint, trust, retention, export and admin architecture.
- Public decline to destination; admin-created decline to configured fallback.
- Branded Open Graph/Twitter metadata independent of destination metadata.
- Destination transparency before consent.
- Public abuse report, admin review/dismissal/disable and audit events.
- Dashboard link-source, status, creation-period, abuse, slug-capacity and risk metrics.
- Admin link/visit/export source visibility.
- Compact structured consent disclosure and updated privacy page.
- Forward-only migration `0007_public_shortener.sql`.
- Tests for slug rules, public workflow, decline behavior, report handling, migration count and case-insensitive uniqueness. Correction round fixes shared-database alias collisions and expiry fixture ordering.
- Changelog, completion report, test report, privacy catalog, security notes and upgrade guide.
- SHA-256 manifest and standalone ZIP.

## Modified and added source areas

- `src/app/page.tsx`, `src/app/[slug]/page.tsx`, `src/app/s/[slug]/page.tsx`
- `src/app/api/shortener/*`
- `src/app/api/admin/reports/[id]/route.ts`
- `src/app/admin/(console)/reports/page.tsx`
- `src/app/admin/(console)/page.tsx`, `smartlinks/page.tsx`, `records/page.tsx`, `records/[id]/page.tsx`
- `src/app/privacy/page.tsx`, `src/app/layout.tsx`, `src/app/admin/layout.tsx`, `src/app/robots.ts`, `src/app/opengraph-image.tsx`
- `src/components/public-shortener-form.tsx`, `smartlink-interstitial.tsx`, `abuse-report-form.tsx`, `abuse-report-actions.tsx`, `link-editor.tsx`, `admin-nav.tsx`
- `src/lib/shortener-shared.ts`, `shortener-rules.ts`, `smartlinks.ts`, `collection.ts`, `rate-limit.ts`, `admin-data.ts`, `notice.ts`
- `src/proxy.ts`, `src/app/globals.css`, `src/styles/tokens.css`, `src/app/layout.tsx`, `src/app/opengraph-image.tsx`
- `db/migrations/0007_public_shortener.sql`, `db/README.md`
- `tests/shortener.spec.ts`, `tests/workflow.spec.ts`, `tests/support/local-postgres.mjs`, `tests/database.spec.ts`
- `README.md`, package version/lock, release documents.

## Database migration

- New migration: `0007_public_shortener.sql`.
- Historical migrations `0001–0006` preserved byte-for-byte from the audited baseline.
- Adds source, internal numbering, custom alias, generated canonical slug, unique index, public slug checks, sequence, abuse report table and admin audit targets.
- Increments consent revision once.
- No seed rows or production schema changes.

## Muse 2.3.0 correction round

- Fixed privacy-page JSX apostrophes.
- Removed synchronous `setAvailability` calls from the effect; the input handler now derives empty/invalid/checking, while the effect handles only debounced asynchronous results with cancellation and sequence checks.
- Scoped six CSS selectors more specifically to remove the reported no-descending-specificity ordering issues without changing declarations.
- Updated the expiry fixture so both `created_at` and `expires_at` move backwards while preserving the database constraint.
- Updated stale interstitial and privacy-page heading assertions.
- Replaced fixed `Cdf3` test slug with a per-run seven-character crypto-random alias from the exact whitelist and updated all dependent assertions.
- The exact whitelist `34679CdfHjKmnPrUvWxY` has no uppercase/lowercase pair. The database fixture therefore verifies canonical uniqueness using valid public `xdf3` and admin-created `Xdf3`; the public whitelist is unchanged.

## Checks run

- Audited baseline archive SHA-256 and ZIP integrity: passed.
- Design-token check: passed.
- Configured WCAG contrast check: passed.
- Global TypeScript 5.8.3 transpilation: 91 TS/TSX files, zero syntax diagnostics (not a project typecheck).
- Node syntax checks: all 7 `.js`, `.mjs` and `.cjs` files passed.
- CSS parser check: 187 top-level rules, zero parse errors.
- `npm run check:tokens` and `npm run check:contrast`: passed again.
- Historical migrations 0001–0006: byte-identical to the audited 2.2.0 baseline.
- Static source and migration review: completed.
- Full package hash and duplicate-content audit: see `TEST_REPORT_2.3.0.md`.
- The requested corrections were applied. ESLint, Prettier and Stylelint execution remain NOT VERIFIED because Node 22.16.0 is below the required 22.22.2 and npm registry requests failed with `EAI_AGAIN`; no `npm run check` success is claimed.

## NOT VERIFIED

- `npm ci` — runtime Node 22.16.0 is below required 22.22.2; retry with `--engine-strict=false` encountered npm registry `EAI_AGAIN` DNS failures and timed out.
- `npm run check` — token and contrast checks pass, but the aggregate check stops at missing ESLint; Prettier and Stylelint are not installed. The three reported ESLint errors and six CSS selector-order issues were corrected in source but not executable here. The earlier 22-file formatting finding remains NOT VERIFIED.
- `npm run build` — Next.js dependencies unavailable.
- `npm run test:local` — no local PostgreSQL server or psql executable; corrected fixtures were not executed.
- Playwright workflow suite and browser matrix — dependencies and browsers unavailable.
- Real Vercel header behavior.
- Genuine screenshots.
- Production deployment or production resource operations — explicitly not performed.

## Known limitations and decisions

- BotID omitted because after-Accept-only client injection could not be verified.
- Public destination validation rejects local hostnames and private IP literals. DNS names are not resolved; the server does not fetch submitted destinations.
- No paid services or external IP-intelligence calls.
- No accessibility-preference signals or prohibited fingerprinting methods.
- No screenshots are represented as completed; `screenshots/README.md` records the limitation.

## Exact next action

Historical 2.3.0 audit checkpoint: Muse independently approved the deployed final 2.3.0 package. The active audit checkpoint is now the 2.3.1 custom-alias correction described below.

## Muse 2.3.1 custom-alias correction

- Baseline: owner-supplied deployed 2.3.0 final ZIP; SHA-256 `a92812e92246d6b11ae11f2c63c5eb6bb7d4bb81830cfada7621c614944371df`, 374,111 bytes.
- Changed custom alias validator to ASCII `[A-Za-z0-9]{4,7}`; reserved route checks and canonical case-insensitive uniqueness are preserved.
- Updated helper, placeholder and API error copy to “4–7 letters or numbers.”
- Added forward-only migration `0008_custom_alias_alphanumeric.sql`; migrations `0001–0007` are byte-identical to the supplied deployed baseline.
- Migration 0008 does not increment consent revision: consent text and collection behavior are unchanged.
- Automatic slug generation remains four characters from `34679CdfHjKmnPrUvWxY`, cryptographically random, with uppercase/lowercase/digit requirements; capacity remains 67,200.
- Added unit, workflow and local PostgreSQL coverage for `adjd`, `Jdjd`, invalid symbols/underscore/space, reserved aliases, case-variant unavailability, automatic slug invariants, fresh install and populated 2.3.0 upgrade.
- Updated package version, lockfile, README, database operations guide, changelog, completion report, test report, security notes and upgrade guide to 2.3.1.
- Full dependency-backed checks and PostgreSQL/browser execution are NOT VERIFIED in this environment unless explicitly stated in the test report.
- No deployment, GitHub, Vercel or Neon production operations performed.
- Next action: Muse independently audits the 2.3.1 ZIP and reports corrections or approval. Stop after delivery.

# CPA Smartlink Device Intelligence 2.3.1

A public User-Agent/IP checker and account-free URL shortener backed by a private, single-owner Smartlink intelligence console. The homepage shows only the current request's User-Agent and a trusted Vercel IP when available; it does not persist either value or run device probes. Visitors can create root-domain short URLs and review the destination before choosing whether to share device information. The owner can manage both public and administrator-created links, review abuse reports, inspect accepted visits, export records and delete them.

This release extends the audited 2.2.0 source without replacing its Smartlink, consent, admin or retention architecture. Public short URLs use the same links, consent, visit, fingerprint, trust, retention, export and admin tables as administrator-created Smartlinks. It uses Next.js App Router, strict TypeScript, React, Neon PostgreSQL and the Neon serverless driver. The intended hosting environment is Vercel. This package does not deploy itself.

## Install and create the owner account

Use Node.js 22.22.2 or newer and npm 10.9 or newer. The package lock pins dependencies. Run commands from the directory that contains `package.json`.

```sh
npm ci
cp .env.example .env.local
```

Fill the local file with development credentials for a separate Neon branch. For a new installation, generate each server secret separately with `openssl rand -hex 32`. For an upgrade, preserve the existing values and names. Keep real environment files, cookies, database URLs, authorization headers and visitor payloads out of source control, logs and support requests.

| Variable                 | Configuration                                                                                                                                                   |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`   | Canonical origin for copied links. Use `http://localhost:3000` for development and the correct HTTPS origin in production. No path, query or credentials.       |
| `DATABASE_URL`           | Pooled Neon PostgreSQL URL with SSL. Use a branch in Singapore for the target deployment.                                                                       |
| `MIGRATION_DATABASE_URL` | Direct unpooled URL for the same database. The runner can derive the direct Neon hostname if this is unset.                                                     |
| `ADMIN_EMAIL`            | Owner's sign-in email.                                                                                                                                          |
| `ADMIN_PASSWORD`         | Unique password of 16–256 characters. Quote values as needed in dotenv files.                                                                                   |
| `ADMIN_SESSION_SECRET`   | At least 32 random characters for admin session token hashes.                                                                                                   |
| `SESSION_SECRET`         | At least 32 random characters for signed consent tokens and domain-separated device HMACs. Rotation changes future fingerprints and invalidates pending tokens. |
| `RATE_LIMIT_SECRET`      | Independent random secret of at least 32 characters for abuse counters and one-use decision markers.                                                            |
| `CRON_SECRET`            | Independent random secret of at least 32 characters for the scheduled cleanup bearer token.                                                                     |

```sh
npm run db:migrate
npm run dev
```

The three `ADMIN_` variables define the initial administrator. There is no registration, default password or separate user seed. Visit `/admin/login` and sign in. An owner session expires after seven days. **Settings** lets the owner sign out other sessions. Rotate the admin session secret to invalidate every cookie after a credential incident.

### Database setup and upgrades

Use `npm run db:migrate` with a direct connection capable of applying DDL. It serializes installers, skips recorded migrations and commits each file and ledger entry together. It creates the singleton settings row with a 90-day retention period on new installs and when adding Smartlinks to a database at 0002. There are no demo visits or links to import.

All historical migrations `0001–0007` are unchanged from 2.3.0. Migration `0008_custom_alias_alphanumeric` relaxes only the custom-alias CHECK to `[A-Za-z0-9]{4,7}`; automatic slugs retain the exact restricted alphabet and uppercase/lowercase/digit requirement. It does not change consent content or settings revision. The preceding migration `0007_public_shortener` adds public-link source classification, canonical case-insensitive slugs, atomic internal numbering, abuse reports and audit fields. Migration `0006_advanced_device_intelligence` from the audited 2.2.0 baseline adds consented advanced observations, Vercel request metadata, Fingerprint v2 shadow fields and versioned trust evidence. Existing settings and visit expiry values are preserved. Historical visits are not backfilled with inferred signals or Fingerprint v2 values; legacy trust scores are labelled `trust-v1-legacy`. The runner applies only missing migrations and records each migration with its ledger entry in one transaction. See [database operations](db/README.md) for upgrade checks, roles and cleanup.

### First Smartlink

1. In **Settings**, review the retention period, enable collection and add up to 400 characters of operator contact or collection information. The required disclosure stays visible.
2. Open **Smartlinks** and choose **Create Smartlink**. Enter a name, a destination for successful collection and a fallback for declining or unavailable collection. Use a separate fallback if the two journeys must differ. Choose trusted HTTP(S) locations and avoid redirect loops.
3. Leave the slug blank for a generated 16-character value, or use a unique 1–32 character slug containing letters, digits, hyphens or underscores. Slugs are compared case-insensitively in the database and fixed after creation. Set **Active**, save, then use **Copy Smartlink URL**.
4. In a private window, test both choices with separate openings. Check the **Visits** list and open a consenting record. A matching device appears in **Devices** when there are enough stable signals. Deleting a Smartlink removes its associated visits.

## Public homepage and URL shortener

The homepage (`/`) is public and requires no account. It displays the request User-Agent and, only when Vercel provides a valid trusted `x-vercel-forwarded-for` header, the client IP. The values are rendered in the response only; no homepage visit or intelligence record is written. The route and API responses use `private, no-store` caching.

The public shortener accepts HTTP and HTTPS destinations only. It rejects malformed URLs, embedded credentials, localhost, local hostnames, private and link-local IP literals, and known metadata hostnames. The server never fetches a submitted destination. Automatic slugs are exactly four characters from `34679CdfHjKmnPrUvWxY`, with at least one uppercase letter, one lowercase letter and one digit. The 67,200-code theoretical pool is monitored in the admin dashboard. Custom aliases accept 4–7 ASCII letters or numbers (`[A-Za-z0-9]`); reserved routes are rejected. Case-insensitive uniqueness is enforced by a database-generated canonical slug and unique index. Automatic slugs continue to use only the restricted alphabet and character-class rules above.

The availability endpoint is debounced by the client, rate-limited by hashed trusted IP buckets, returns only a boolean and never reveals an existing destination or owner. The create endpoint rechecks the alias and relies on database uniqueness for concurrency. Public short URLs use `/{slug}`. Existing administrator-created `/s/{slug}` links remain valid. New public links receive internal `Link N` names from a PostgreSQL sequence; names are not returned by public APIs or displayed on public pages. The sequence never reuses deleted values.

Public links use the existing consent and visit engine. Accept starts the 2.2.0 consented collection workflow. Decline stores only minimal decision accounting and continues to the destination. Administrator-created links continue to use their configured decline fallback. Destination information is shown before the choice. Open Graph and Twitter metadata is branded only and does not import destination page metadata. No crawler-specific behavior or scanner evasion is used. Public visitors can submit an abuse report; the admin console provides review, dismissal and emergency link disable actions.

Public API endpoints are `POST /api/shortener` for creation, `GET /api/shortener/availability?slug=...` for a boolean availability result, and `POST /api/shortener/report` for abuse reports. Write endpoints require a matching `Origin`, bounded JSON and rate limits (25 creations per 15 minutes, 45 availability checks per minute and 10 reports per hour per keyed bucket). Availability and creation responses are private no-store.

## Visitor and API contract

All writes from the browser require a matching `Origin`. When present, `Sec-Fetch-Site` must be `same-origin`. The browser keeps tokens in page memory or the decline form. Never put them in URLs. All redirect targets come from validated stored link data. Query parameters and payload fields cannot select a destination.

| Step                             | Input and behavior                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /{slug}` or `GET /s/{slug}` | A public root slug or legacy/admin-created route renders the compact disclosure, a 15-minute signed opening and a decline form. No visitor cookie or visit row is created. Unknown and inactive links return a neutral 404. Paused collection continues to the public destination or the administrator-configured fallback without recording a visit.                                                                    |
| `POST /api/consent`              | UTF-8 JSON up to 800 bytes with exactly `opening` and `decision`. Accept `"accept"` or `"decline"`. A valid decision consumes the opening atomically. Accept returns `{"grant":"…"}` valid for 90 seconds. Decline writes only link, time and choice plus database ID and expiry, then returns `{"redirect":"…"}` with the configured fallback for administrator-created links or the destination for public short URLs. |
| Native decline                   | An HTML POST to the same endpoint accepts just the two URL-encoded fields with `decision=decline`. It returns a 303 to the configured fallback for administrator-created links or the destination for public short URLs. This works without JavaScript. A stale signed form may still navigate without writing another visit. No device probes run on this path.                                                         |
| `POST /api/collect`              | Send `Content-Type: application/json`, `X-Smartlink-Consent: <grant>` and at most 32,768 bytes of UTF-8 JSON. The server verifies the signature, lifetime, pending decision, live link and current notice and link revisions. It consumes the grant and inserts the visit in one transaction. Only success returns HTTP 200 with `{"redirect":"…"}` containing the stored destination.                                   |

Editing a link or saving settings invalidates outstanding choices for the affected scope. Multiple tabs receive independent visit references. Reuse cannot recreate a deleted visit. A rejected payload closes its pending grant. A rolled-back database write leaves no partial visit. Invalid shape or size returns 400, wrong origin or invalid/expired proof 403, unavailable or redeemed opening 409, wrong media type 415, rate limit 429 and temporary service failures 503. The visitor script takes the fallback after a failed request or a 4.5-second deadline. A timeout can occur after a server commit. When even the initial link cannot be resolved, no unverified destination is used.

### Allowed collection fields

Every observation is optional. Unknown fields are rejected, including client-provided IP, score, fingerprint, smartlink ID or redirect. Missing values can be omitted or null. The schema in `src/lib/collection-validation.ts` defines exact ranges.

| Group                    | Allowed fields                                                                                                                                                                                            |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser and Client Hints | Existing `ua`, `platform`, `brave`, `webdriver`, `headless` and normalized `hints` (brands, full versions, form factors, mobile, platform, model, architecture, bitness and platform version).            |
| Hardware                 | Existing power-of-two `memory` bucket, `cores`, `touch` and parsed device information.                                                                                                                    |
| Display                  | Screen and available-screen dimensions, viewport dimensions, `dpr`, color `depth`, orientation, pixel depth and the advanced visual viewport, orientation angle, color-gamut and dynamic-range summaries. |
| Locale and runtime       | `language`, `timezone`, UTC offset, navigator vendor, ordered language preferences, resolved locale, cookie-enabled and online booleans.                                                                  |
| Input and storage        | Pointer coarse/fine and hover capabilities; localStorage, IndexedDB and Storage API availability; no storage content is read, enumerated or written.                                                      |
| Network                  | Coarse Network Information API effective type, downlink bucket, RTT bucket and Save-Data flag. No speed test or generated traffic.                                                                        |
| Graphics                 | Existing minimized WebGL renderer, WebGL availability/version and coarse limits, plus WebGPU API/adapter availability. No canvas image fingerprint or low-level adapter identifier.                       |
| Privacy                  | Global Privacy Control and Do Not Track flags, read only after Accept and never used as a trust penalty.                                                                                                  |
| Request metadata         | Trusted Vercel IP address and only Vercel JA3/JA4 digest plus country, region and time-zone headers when genuinely supplied. No external enrichment.                                                      |

Only the accept handler runs the collector, after receiving a valid grant. The server also considers the request User-Agent, Client Hints, Accept-Language and a trusted IP. Only Vercel mode accepts a valid single `x-vercel-forwarded-for` address. Other environments record a null IP and use a shared unknown-IP throttle bucket. Ordinary forwarding headers and client JSON never supply the stored IP. JA3/JA4 digests and coarse geo are read only from the documented Vercel headers; absent values remain null. No paid IP provider, ASN/ISP lookup or BotID integration is used. BotID is deliberately omitted because its client injection lifecycle cannot be verified to exclude consent and decline paths. Model, memory, app and OS detection can be incomplete. The console shows source, availability and confidence where known.

## Matching and trust

`src/lib/device-intelligence.ts` owns fingerprint versions, canonicalization, scoring weights and thresholds. Fingerprint v1 is unchanged and remains the production duplicate decision. It uses the original server HMAC-SHA-256 and original normalized input. Do not change its inputs or normalization during a v1 compatibility release.

Fingerprint v2 is a separate, server-side HMAC using an explicit allowlist: OS family, browser-exposed model, architecture, bitness, CPU and memory buckets, touch bucket, normalized GPU renderer, primary language, time zone and normalized platform. Every key is present in its canonical object; unavailable values are explicit nulls. IP, raw UA, viewport, display changes, network hints, JA3/JA4, timestamps and session values are excluded. v2 runs in shadow mode and stores candidate counts and signal coverage, but never controls `duplicate_device`, trust scoring or navigation. Its HMAC is not exposed in admin exports or record responses.

A retained earlier v1 match across any link marks a visit as a duplicate at collection time. v2 candidate matches are displayed separately for audit. Different devices can share signals, and one device can change signals. Neither version proves a physical identity. PostgreSQL transaction locks serialize competing writes for v1, v2 and IP histories. Histories are derived from unexpired accepted visits and are removed with those visits.

Trust scoring is server-side and versioned as `trust-v2.0`. Each new accepted visit stores its rule version, score, risk level, evidence categories, positive and negative reasons and explanation. Categories separate `device_consistency`, `network_context` and `abuse_indicators`. Missing signals are neutral; missing APIs, GPC/DNT, privacy-focused browser choices and software rendering are not treated as abuse. JA3/JA4 are TLS-stack context only and are never fingerprint inputs. The score cannot deny consent, block navigation or change the destination. Existing 2.1.0 scores remain labelled `trust-v1-legacy`.

Scores start at 56 and are clamped to 0–100. Low risk is 75–100, Medium 50–74, High 25–49 and Critical 0–24. The current v2 rules include:

| Evidence                                                 |                                     Points |
| -------------------------------------------------------- | -----------------------------------------: |
| UA and Client Hints agree; platform and OS agree         |                                     +7, +6 |
| Plausible screen/viewport; core observations present     |                                     +5, +5 |
| Retained v1 match                                        |                                         +4 |
| WebDriver or headless evidence                           |                                        −28 |
| UA/browser hint mismatch; incompatible platforms         |                                   −16, −14 |
| Implausible dimensions; language/time-zone inconsistency |                                    −12, −5 |
| Request/browser UA or Client Hint conflicts              |                  −15 per conflict category |
| Repeat within 10 seconds; hourly v1 volume threshold     |                                    −8, −16 |
| Hourly IP volume threshold                               |                                         −6 |
| Rejected token or invalid payload                        | −40 in an anonymous rejection counter only |

Unavailable evidence contributes neither positive nor negative points. Ordinary frequency is neutral. JA3/JA4 and geo metadata are retained as network-context evidence without changing the numeric score.

A failed proof or malformed submission creates no identifiable visit. Anonymous counts by UTC day and reason have a separate score and explanation and expire within seven days or sooner under a shorter retention policy. A decline has no score.

## Console and privacy

- `/admin` shows retained totals, today in UTC, rolling 7- and 30-day windows, latest decisions, accepted-visit distributions and Fingerprint v1/v2 shadow comparison totals, candidate rate and agreement rate. High-risk totals include Critical.
- `/admin/smartlinks` shows consent and decline percentages over recorded decisions, distinct fingerprints, returning visits divided by fingerprinted visits and mean trust over scored visits. A dash means there is no denominator.
- `/admin/devices` supports search, link, last risk, repeat status, sorting and 30-row pages. `/admin/devices/{hash}` includes copy, linked Smartlinks, address history, full paged visit history and the latest evidence.
- `/admin/records` is the Visits screen. Filter by decision, risk, link, search, UTC date range and device attributes. `/admin/records/{id}` includes the consent timeline, v1/v2 comparison state, advanced browser/network observations, available Vercel metadata, trust rule version and escaped raw and normalized JSON for a consenting visit.
- `/api/admin/export?format=csv` and `format=json` use the visit filters and require a session. CSV cells are quoted and guarded against spreadsheet formulas. Exports include v2 comparison state, approved advanced observations and coarse geo, but omit the v2 HMAC, v2 normalized material and JA3/JA4 digests. Exports still contain private information. Restrict access and delete exported copies separately.
- Confirm deletion in the UI. The Smartlink, device and record DELETE endpoints require matching JSON `{"confirm":"<hash or resource ID>"}` plus origin and session checks. Deleting a device removes every visit with that fingerprint across links. Audit entries retain the admin identity, action, time and deleted record ID for 90 days. They contain no device payload.
- `/admin/settings` controls collection, disclosure and retention from 1 to 365 days. Reductions shorten existing expiries. Increases apply only to future visits. `/privacy` describes the visitor experience. Include an operator contact in the notice and establish a deletion process before collecting real visits.

Expired visits disappear from lists, matching, exports and statistics immediately. `vercel.json` requests daily cleanup at 03:00 UTC via `GET /api/maintenance/retention` with `Authorization: Bearer <CRON_SECRET>`. Cleanup covers visits, security counts, rate buckets, sessions, audit rows and retired baseline data. Review cron runs and database capacity. Backups and copies held outside the application follow their own retention policies.

## Security and operations

The server checks the owner on protected pages and APIs and enforces same-origin writes. Session values are random, stored as keyed hashes and sent in HttpOnly, SameSite=Strict cookies with Secure in production. The test harness allows HTTP only on loopback outside Vercel. Do not set `PLAYWRIGHT_LOCAL_HTTP` in deployments. Headers include a per-request CSP nonce, framing protection, HSTS and restricted browser permissions. React escapes text and JSON. Queries bind visitor values and use fixed SQL identifiers and sort expressions.

Login allows five validly formed attempts per IP and account per 15-minute window. Consent decisions are limited to 600 per link per minute without attaching an address to a decline. Collection allows 60 requests per trusted IP per minute. The shared PostgreSQL counters work across server instances. Keep hosting access logs and observability tools free of sensitive request bodies and credentials.

### Production commands and release checks

```sh
npm ci
npm run deploy:check
npm run check
npm run build
npm start
```

Run `deploy:check` with real deployment values in a secure environment. It checks configuration shape without testing connectivity. Rehearse forward-only migration `0007_public_shortener` and any pending prior migration on an isolated branch, take a recoverable backup and apply pending migrations before serving the new build. Use a coordinated maintenance window because older writers do not supply the new fallback column. On Vercel use the Next.js preset, the configured environment and `npm run build`. Verify HTTPS, cron authorization, both choices, expired links, export and deletion on a staging deployment. Never run the integration suite against production.

### Testing

```sh
npm run test:unit
npm run check
npm run build
npx playwright install --with-deps chromium firefox webkit
SMARTLINK_TEST_PG_URL=postgresql://127.0.0.1/postgres npm run test:local -- --project=logic --project=database --project=chromium --project=chrome --project=edge --project=firefox --project=webkit --project=android --project=ios
```

Use a loopback-only PostgreSQL test role with permission to create and drop temporary databases. Supply the appropriate local user and port in `SMARTLINK_TEST_PG_URL`. The runner exercises fresh setup and upgrades, creates an isolated database, forwards the reserved test host through a test-only Neon HTTP adapter, starts production builds on loopback ports 3000 and 3001 and drops the disposable databases. The second instance simulates Vercel request headers and cookie behavior. Credentials are generated per run. Playwright uses one worker. Keep both ports available.

On systems with Google Chrome and Microsoft Edge installed, omit the project list to run the full matrix with `npm run test:local`. Optional executable overrides are `SMARTLINK_TEST_CHROMIUM_PATH`, `SMARTLINK_TEST_CHROME_PATH`, `SMARTLINK_TEST_EDGE_PATH` and `SMARTLINK_TEST_WEBKIT_PATH`. Android and iOS projects use browser emulation. Verify physical devices and important in-app browsers separately. `npm run check` includes ESLint, TypeScript route generation and strict checks, formatting, Stylelint, design tokens and contrast.

### Troubleshooting

| Symptom                         | Action                                                                                                                                                       |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Login fails or repeats          | Verify all three admin variables, cookie origin and HTTPS. After a 429, wait for the rate window to end.                                                     |
| Consent uses the fallback       | Check the active status, collection switch, URL values, token ages, migrations and database availability. Open a fresh URL after editing settings or a link. |
| Missing IP or sparse device     | Check the hosting integration and browser restrictions. Missing data stays unavailable.                                                                      |
| Migration lock or missing table | Verify the direct database and applied ledger. Use the runner and follow [the upgrade guide](db/README.md).                                                  |
| Delayed physical deletion       | Verify scheduled GET status, the bearer secret, database role and expiry indexes. Investigate repeated errors promptly.                                      |

## Project map

- `src/app` contains public pages, the protected console and API route handlers.
- `src/components` contains consent, link and settings forms, evidence views and actions.
- `src/lib` contains authentication, request validation, collection, detection, scoring, database queries, filters and exports.
- `src/proxy.ts` and `next.config.ts` define response protections.
- `db/migrations` and `scripts/migrate.mjs` supply schema upgrade and initial settings setup.
- `tests` includes logic, API and browser tests plus the isolated PostgreSQL harness.
- `public` and `licenses` contain local assets and their license information.

## Release documents

- [2.1.0 baseline audit](BASELINE_AUDIT_2.1.0.md)
- [2.2.0 changelog](CHANGELOG_2.2.0.md)
- [2.2.0 completion report](COMPLETION_REPORT_2.2.0.md)
- [2.2.0 test report and manager audit](TEST_REPORT_2.2.0.md)
- [2.2.0 privacy and signal catalog](PRIVACY_AND_SIGNAL_CATALOG_2.2.0.md)
- [2.2.0 security notes](SECURITY_NOTES_2.2.0.md)
- [2.2.0 upgrade instructions](UPGRADE_2.1.0_TO_2.2.0.md)
- [2.3.1 changelog](CHANGELOG_2.3.1.md)
- [2.3.1 completion report](COMPLETION_REPORT_2.3.1.md)
- [2.3.1 test report](TEST_REPORT_2.3.1.md)
- [2.3.1 security notes](SECURITY_NOTES_2.3.1.md)
- [2.3.0 to 2.3.1 upgrade instructions](UPGRADE_2.3.0_TO_2.3.1.md)
- [2.3.0 privacy and signal catalog](PRIVACY_AND_SIGNAL_CATALOG_2.3.0.md)
- [SHA-256 file manifest](SHA256SUMS.txt)
- [Master progress checkpoint](MASTER_PROGRESS.md)

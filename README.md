# CPA Smartlink Device Intelligence 2.1.0

A private, single-owner console for consent-based Smartlinks. A visitor opens `/s/{slug}` and chooses whether to share device information. The owner can review decisions, compare consenting visits across links, export records and delete them. The visitor pages expose no device reports. There is no public lookup service.

This release continues the 2.0.0 project in `parkerlovealex/User-Agent`. It uses Next.js App Router, strict TypeScript, React, Neon PostgreSQL and the Neon serverless driver. The deployment configuration targets Vercel Hobby in Singapore (`sin1`). The intended HTTPS origin is `https://ua-checker.vercel.app`. This package does not deploy itself.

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

The 0001–0004 SQL files are unchanged. With 0001 and 0002 already recorded, the runner applies 0003, 0004 and 0005. With 0004 already recorded, it applies only 0005. Existing settings, including a 30-day policy, are preserved. Legacy links initially use their existing destination as fallback. Review those URLs before sharing. Old visits keep their original notice and expiry, with no inferred fingerprint or retrospective trust score. See [database operations](db/README.md) for upgrade checks, roles and cleanup.

### First Smartlink

1. In **Settings**, review the retention period, enable collection and add up to 400 characters of operator contact or collection information. The required disclosure stays visible.
2. Open **Smartlinks** and choose **Create Smartlink**. Enter a name, a destination for successful collection and a fallback for declining or unavailable collection. Use a separate fallback if the two journeys must differ. Choose trusted HTTP(S) locations and avoid redirect loops.
3. Leave the slug blank for a generated 16-character value, or use a unique 1–32 character slug containing letters, digits, hyphens or underscores. Slugs are case-sensitive and fixed after creation. Set **Active**, save, then use **Copy Smartlink URL**.
4. In a private window, test both choices with separate openings. Check the **Visits** list and open a consenting record. A matching device appears in **Devices** when there are enough stable signals. Deleting a Smartlink removes its associated visits.

## Visitor and API contract

All writes from the browser require a matching `Origin`. When present, `Sec-Fetch-Site` must be `same-origin`. The browser keeps tokens in page memory or the decline form. Never put them in URLs. All redirect targets come from validated stored link data. Query parameters and payload fields cannot select a destination.

| Step                | Input and behavior                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /s/{slug}`     | An active link renders the disclosure, a 15-minute signed opening and a decline form. No visitor cookie or visit row is created. Unknown and inactive links return a neutral 404. Paused collection uses the fallback without recording a visit.                                                                                                                                       |
| `POST /api/consent` | UTF-8 JSON up to 800 bytes with exactly `opening` and `decision`. Accept `"accept"` or `"decline"`. A valid decision consumes the opening atomically. Accept returns `{"grant":"…"}` valid for 90 seconds. Decline writes only link, time and choice plus database ID and expiry, then returns `{"redirect":"…"}` with the fallback.                                                   |
| Native decline      | An HTML POST to the same endpoint accepts just the two URL-encoded fields with `decision=decline`. It returns a 303 to the stored fallback. This works without JavaScript. A stale signed form may still navigate without writing another visit. No device probes run on this path.                                                                                                    |
| `POST /api/collect` | Send `Content-Type: application/json`, `X-Smartlink-Consent: <grant>` and at most 32,768 bytes of UTF-8 JSON. The server verifies the signature, lifetime, pending decision, live link and current notice and link revisions. It consumes the grant and inserts the visit in one transaction. Only success returns HTTP 200 with `{"redirect":"…"}` containing the stored destination. |

Editing a link or saving settings invalidates outstanding choices for the affected scope. Multiple tabs receive independent visit references. Reuse cannot recreate a deleted visit. A rejected payload closes its pending grant. A rolled-back database write leaves no partial visit. Invalid shape or size returns 400, wrong origin or invalid/expired proof 403, unavailable or redeemed opening 409, wrong media type 415, rate limit 429 and temporary service failures 503. The visitor script takes the fallback after a failed request or a 4.5-second deadline. A timeout can occur after a server commit. When even the initial link cannot be resolved, no unverified destination is used.

### Allowed collection fields

Every observation is optional. Unknown fields are rejected, including client-provided IP, score, fingerprint, smartlink ID or redirect. Missing values can be omitted or null. The schema in `src/lib/collection-validation.ts` defines exact ranges.

| Group               | Allowed fields                                                                                                                                                                                                                                                    |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser             | `ua` up to 8192 characters, `platform` up to 80, booleans `brave`, `webdriver` and `headless`.                                                                                                                                                                    |
| Client Hints        | `hints` with `brands` and `fullVersionList` arrays of up to 12 `{brand, version}` objects, `formFactors` up to 8 strings, `mobile` and `wow64` booleans and limited `platform`, `platformVersion`, `architecture`, `bitness` and `model` strings.                 |
| Hardware            | `memory` power-of-two GiB bucket from 0.125 to 1024, `cores` integer 1–4096 and `touch` integer 0–1024.                                                                                                                                                           |
| Display             | `screenWidth`, `screenHeight`, `availableWidth`, `availableHeight`, `viewportWidth` and `viewportHeight` are integer CSS pixels 0–131072. `dpr` is 0.01–128, `depth` is integer 1–256, `orientation` is portrait or landscape with a primary or secondary suffix. |
| Locale and graphics | `language` up to 80 characters, `timezone` up to 120, `timezoneOffset` integer minutes west of UTC from −840 to 840, `webgl` renderer up to 240 characters. `apis` accepts up to 16 entries from `canvas`, `webgl`, `Intl`, `storage`, `touch` and `connection`.  |

Only the accept handler probes the device, after receiving a grant. The server also considers the request User-Agent, Client Hints, Accept-Language and an available trusted IP. Only Vercel mode accepts a valid single `x-vercel-forwarded-for` address. Other environments record a null IP and use a shared unknown-IP throttle bucket. Ordinary forwarding headers and client JSON never supply the stored IP. Model, memory, app and OS detection can be incomplete. The console shows source, availability and confidence where known.

## Matching and trust

`src/lib/device-intelligence.ts` owns the version, canonicalization, weights and thresholds. The v1 server HMAC-SHA-256 uses a domain-separated key and canonical OS family, model, architecture, bitness, logical cores, memory bucket, touch points and normalized renderer. It omits IP, raw UA, display resolution, browser versions, time, language and viewport. It needs three signal groups, including one of cores, memory, model or renderer. Sparse visits receive a score but no device match. Bump the algorithm version before changing input or normalization rules.

A retained earlier match across any link marks a visit as a duplicate at collection time. Different devices can share an IP. A matching device keeps a separate IP observation per visit. PostgreSQL transaction locks serialize competing writes for a fingerprint and IP. Device first and last seen times, counts, links and IP history are calculated from unexpired visits. Deleting data immediately changes the surviving history. Original per-visit duplicate flags and scores describe conditions at collection time.

**A match is approximate and a score cannot establish fraud.** Similar hardware can collide. An update, a privacy control or unavailable APIs can split a match. Software rendering, automation and language choices all have legitimate uses. Review the underlying evidence before making decisions.

Scores start at 56 and are clamped to 0–100. Low risk is 75–100, Medium 50–74, High 25–49 and Critical 0–24. Each scored visit stores its level, positive and negative reasons and explanation. The `trustPolicy` values are adjustable in code. Changes affect newly collected visits.

| Evidence                                                                                                                     | Points                                     |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| UA and Client Hints agree, platform and OS agree                                                                             | +7, +6                                     |
| Plausible screen and viewport, expected APIs, core observations present                                                      | +5, +4, +5                                 |
| Retained match, ordinary frequency                                                                                           | +4, +4                                     |
| WebDriver or headless evidence, software WebGL                                                                               | −28, −10                                   |
| UA and browser hint mismatch, incompatible platforms                                                                         | −16, −14                                   |
| Implausible dimensions, language or time zone inconsistency                                                                  | −12, −5                                    |
| Request and browser UA or hardware hint conflicts                                                                            | −15 per conflict category                  |
| Repeat within 10 seconds, at least 12 previous matching visits in an hour, at least 40 previous visits from an IP in an hour | −8, −16, −12                               |
| Rejected token or invalid payload                                                                                            | −40 in an anonymous rejection counter only |

A failed proof or malformed submission creates no identifiable visit. Anonymous counts by UTC day and reason have a separate score and explanation and expire within seven days or sooner under a shorter retention policy. A decline has no score.

## Console and privacy

- `/admin` shows retained totals, today in UTC, rolling 7- and 30-day windows, latest decisions and distributions of accepted visits. High-risk totals include Critical.
- `/admin/smartlinks` shows consent and decline percentages over recorded decisions, distinct fingerprints, returning visits divided by fingerprinted visits and mean trust over scored visits. A dash means there is no denominator.
- `/admin/devices` supports search, link, last risk, repeat status, sorting and 30-row pages. `/admin/devices/{hash}` includes copy, linked Smartlinks, address history, full paged visit history and the latest evidence.
- `/admin/records` is the Visits screen. Filter by decision, risk, link, search, UTC date range and device attributes. `/admin/records/{id}` includes the consent timeline, captured details, trust reasons and escaped raw and normalized JSON for a consenting visit.
- `/api/admin/export?format=csv` and `format=json` use the visit filters and require a session. CSV cells are quoted and guarded against spreadsheet formulas. Exports contain private information. Restrict access and delete exported copies separately.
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

Run `deploy:check` with real deployment values in a secure environment. It checks configuration shape without testing connectivity. Rehearse migrations on an isolated branch, take a recoverable backup and apply pending migrations before serving the new build. Use a coordinated maintenance window because older writers do not supply the new fallback column. On Vercel use the Next.js preset, the configured environment and `npm run build`. Verify HTTPS, cron authorization, both choices, expired links, export and deletion on a staging deployment. Never run the integration suite against production.

### Testing

```sh
npm run test:unit
npm run check
npm run build
npx playwright install --with-deps chromium firefox webkit
SMARTLINK_TEST_PG_URL=postgresql://127.0.0.1/postgres npm run test:local -- --project=logic --project=database --project=chromium --project=firefox --project=webkit --project=android --project=ios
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

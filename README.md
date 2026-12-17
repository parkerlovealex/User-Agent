# CPA Smartlink Device Intelligence 3.0.1

3.0.1 restores navigation-only automatic opening after three seconds, retaining 3.0.0 paste-any-link app/content detection and accessible manual choices. It is built on the supplied 2.9.0 TechAPI baseline and retains the TechAPI `ResearchSourceKey` correction and disabled-by-default setting.

## App/content link flow

1. Paste one HTTPS app/content link into the shortener. The server safely expands recognized short hosts, strips tracking parameters, normalizes the URL and detects the app, content type and content ID.
2. Review the detected app/content preview and canonical HTTPS destination. Correct the content type before saving, or choose Website only to disable app-specific routing.
3. Unknown hosts remain plain canonical HTTPS links. No app, package or scheme is guessed from an unknown URL.
4. Android routes are constructed only from the code allowlist and include a canonical HTTPS browser fallback. iOS uses the canonical HTTPS Universal Link first. No unverified iOS custom scheme is emitted.

### Supported app/content registry

| App             | Detected content                                | Android route                            | iOS route                                                      |
| --------------- | ----------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------- |
| YouTube         | Video, channel, playlist                        | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| TikTok          | Video, profile, share                           | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Facebook        | Post, video/reel, profile/page, share           | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Messenger       | Message/chat, share                             | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Instagram       | Reel, post, profile                             | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| X               | Post, profile, share                            | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| LinkedIn        | Profile, company, post, share                   | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Telegram        | Channel, public message, share                  | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| WhatsApp        | Chat/message, group invite, channel, share link | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Discord         | Server invite, user, channel/message            | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Reddit          | Post, community, profile                        | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Pinterest       | Pin, profile, share                             | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Snapchat        | Profile                                         | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Signal          | Share/contact link                              | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Viber           | Chat invite                                     | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Spotify         | Track, album, playlist, artist, episode, show   | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Twitch          | Channel, video, clip                            | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| SoundCloud      | Track, profile                                  | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Netflix         | Film/series title                               | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Google Maps     | Place, directions                               | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Apple Maps      | Place, directions                               | HTTPS only (no Android package)          | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Waze            | Navigation destination                          | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Uber            | Ride destination                                | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Zoom            | Meeting                                         | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Microsoft Teams | Chat or meeting link                            | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Slack           | Channel                                         | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Notion          | Page                                            | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Amazon          | Product                                         | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |
| Steam           | Store app, profile                              | Allowlisted app package + HTTPS fallback | Canonical HTTPS link (Universal Link if claimed by the app/OS) |

“Allowlisted app package” means the package is a static registry value, never user-supplied. Device/app availability and app-side URL handling are not guaranteed by the registry.

## Safe short-link expansion

Known short hosts are expanded server-side over HTTPS only. Every redirect hop is checked for credentials, redirect loops, private/loopback/link-local/metadata destinations and public DNS addresses; requests use pinned public DNS results and a strict hop limit/timeout. If expansion fails, the original canonical HTTPS link is retained and the owner sees a notice. Unknown shorteners are not fetched.

## Visitor notice

Every active, authorized Smartlink shows **Open in app**, **Open in browser**, and **Cancel** during its three-second notice. At completion it automatically navigates to the validated destination without collection, a consent request, or a visitor cookie. Explicit manual choices remain available and can authorize the existing disclosed collection flow when enabled. Cancel or close before completion stops opening and collection. Canonical HTTPS links can open associated apps or the browser; supported native URIs are attempted on compatible platforms, with the validated HTTPS browser option available if the OS blocks the attempt. JavaScript-disabled visitors retain static manual navigation without collection. The countdown pauses while hidden and respects reduced-motion preferences.

## WhatsApp naming

The current feature is named **WhatsApp share link**. It identifies a share/click-to-chat link, not WhatsApp's in-app browser. Existing records are migrated to the new template key; code retains a compatibility alias for the old key.

## Research basis

The supplied `report.md` findings and limitations are summarized in `RESEARCH_FINDINGS_3.0.0.md`. Its referenced per-app tables were not included and its findings were not device-tested; the implementation therefore does not claim real-device verification or enable undocumented iOS scheme fallbacks.

## Privacy and display rules

Visitor/owner-facing UI shows the app name, content type and canonical HTTPS destination. Internal Android intent URLs, URI schemes and package identifiers are not displayed. No new analytics, tracking, secrets or API credentials were introduced.

## Version and migrations

- Version: 3.0.1
- Release notes: `CHANGELOG_3.0.1.md`
- Migration instructions: `MIGRATION_3.0.0.md`
- Verification: `TEST_REPORT_3.0.1.md`
- Research interpretation: `RESEARCH_FINDINGS_3.0.0.md`
- No new migrations in 3.0.1. The latest existing forward-only migrations are: `0021_whatsapp_share_link_naming_and_app_links.sql` and `0022_smartlink_app_link_metadata.sql`
- Run `npm run db:migrate` before deploying.
- TechAPI remains disabled by default and requires no API key.

---

## 2.8.0 Link Generator and shortener

- The 52-template catalogue contains the original 16 templates plus 36 additions covering Snapchat, Instagram profile/post/reel, Facebook profile/post, Messenger, TikTok profile/video, X profile/post, LinkedIn profile/company, Discord user/invite, Reddit profile/community/post, Pinterest profile/pin, Signal, Viber, WhatsApp share link, Netflix, Twitch, SoundCloud profile/track, Waze, Uber, Zoom, Microsoft Teams, Slack, Notion, Amazon and Steam app/profile.
- The category filter is one non-wrapping horizontal-scroll row. With All selected, each populated category is shown as its own horizontal-scroll row of app tiles. A selected category or search narrows those rows without wrapping.
- App brand marks are embedded inline SVGs in the project. No emoji, remote icon URL or generic letter placeholder is used for the listed app brands.
- Each template exposes an honest status: `fallback-only` means the HTTPS route is a safe browser fallback but native app handoff has not been device-tested; `not-verified` means the app-specific handoff is not verified. No new template is labelled device-verified. Viber's native URI is marked not verified and uses the Viber website as its safe fallback.
- Migration `0018_add_popular_app_link_templates.sql` adds 35 candidate rows; migration `0019_whatsapp_in_app_browser_link_template.sql` adds the WhatsApp click-to-chat share link. The checker validates 52 source templates against 16 rows from migration 0017, 35 rows from migration 0018 and one row from migration 0019.
- The URL Shortener no longer reserves a blank availability-status row when the custom-code field is empty, reducing the vertical gap under Destination URL.
- Historical 2.8.0 behavior: app links showed a three-second notice. 3.0.0 used a highlight-only countdown; 3.0.1 restores navigation-only automatic opening and preserves the manual choices. WhatsApp is named as a share link, not an in-app-browser detector.
- Historical 2.8.0 migration note: apply its migrations before serving that release. Version 3.0.0 adds migrations 0021 and 0022; the current expected migration ledger is 22 entries and the current catalogue remains 52 enabled/published templates.

## 2.6.0 research adapters

- **Wikipedia** remains configured as a secondary public reference. Its MediaWiki REST paths are checked against current robots.txt before every source run; a disallowed path blocks the source without a request.
- **Wikidata** uses the official Query Service and exact model-number property `P13351`. It records QID/source URL, structured-data revision date when available, CC0 license, and only explicit manufacturer, GPU, RAM, storage, display-resolution and commercialization-date values. Ambiguous QIDs and unknown units produce no candidate.
- **GSMArena** uses the supplied 2026-12-16 API-Anything pilot's tier-1 GET and HTML extraction recipe (`#specs-list tr`, `td.nfo@data-spec`). The original local HAR/spec was not uploaded; the bundled operation file is reconstructed from the documented pilot shape. The app executes the same fixed request/recipe through its SSRF-safe fetcher rather than shelling out to `npx`.
- GSMArena slug discovery is not guessed: Wikidata's exact-model item may supply `P4723` (GSMArena phone ID), which becomes `model-<id>`. The fetched page must independently contain the exact model code in its `models` row.
- GSMArena ships enabled under owner approval with 15-second minimum pacing, 4 requests/hour and 8/day. The first device-page request still requires a fresh successful robots.txt check; a denial, excessive Crawl-delay or termination automatically blocks the source.
- Research is serial, maximum three catalog model codes per run and 42 seconds per worker. GSMArena is limited to 15 seconds between requests, four/hour and eight/day; Wikidata is limited to 10 seconds between requests, ten/hour and 30/day. Each source has independent positive/negative cache, robots policy cache, retries and `Retry-After` handling.
- Every redirect hop is fixed-host/path checked, DNS-resolved to public IPs and pinned. Robots denial, 403, rate limit, challenge or termination does not trigger browser fallback or an alternate host.
- GSMArena source date is populated only from HTTP `Last-Modified`; it remains empty when absent. GSMArena license is not asserted. No value is promoted to verified automatically.
- Migrations 0014–0015 add robots-policy cache, hourly budgets, source-target mapping and owner-approved GSMArena activation. Migrations 0011–0015 are forward-only.

See `STAGE_2_SOURCE_REVIEW_2.6.0.md`, `API_ANYTHING_SOURCE.md`, `COMPLETION_REPORT_2.6.0.md`, `TEST_REPORT_2.6.0.md` and `UPGRADE_2.5.0_TO_2.6.0.md`.

---

## Historical 2.5.0 baseline

## 2.5.0 historical Stage 1 scope

- A consented visit creates or updates a catalog row only when an exact model-code token is present in the User-Agent.
- All 30 requested fields are represented: 27 device data fields and three proof fields (per-field source URL/date, per-field evidence grade, and strict capture-session binding).
- Empty values remain empty. Screen resolution and logical DPI estimates are labeled derived; browser CPU/RAM/GPU signals are candidates. Model suffixes are not automatically mapped to sales regions.
- Admin navigation adds **Device Catalog**, with Device Identity, Hardware, Display, Software, Browser UA, Social In-App UA and Proof sections.
- Export any section or the complete catalog as JSON or CSV.
- Migration `0011_device_catalog.sql` is forward-only; migrations 0001–0010 and the three-second notice remain unchanged.
- Run `npm run db:migrate` before serving 2.8.0. Migrations 0017–0019 reconcile the 52-template catalogue, including Telegram native URI, 35 popular-app templates and the WhatsApp click-to-chat share link, to enabled/publication-enabled state.
- Production short-link creation requires a valid canonical HTTPS `NEXT_PUBLIC_SITE_URL`, a working `DATABASE_URL`, and the configured `RATE_LIMIT_SECRET`. The API resolves the canonical origin before database writes.

## 2.5.0 historical Stage 2 — research queue and source policy

- Migration `0012_device_research_matching.sql` adds a leased/retrying queue, source registry, positive/negative cache, candidate field review and field history.
- The only configured source is English Wikipedia's MediaWiki REST API, secondary reference only. The worker checks robots.txt before data requests; current English Wikipedia rules disallow the required `/w/rest.php/v1/` paths, so the source is automatically blocked and no research facts are fetched. No active automatic research source is currently approved.
- Wikidata is not enabled because its Action API path is also under `/w/` and is blocked by the current robots policy. GSMArena is not scraped; it has no official API and available API services are unofficial, API-keyed and metered, with limited monthly free credits. A possible free alternative, TechAPI, uses CC BY-SA 4.0 share-alike data; it is not integrated pending owner approval of the licensing obligations.
- The worker searches an exact model code and parses only explicit labeled infobox fields. No exact match or no explicit value means empty; no model-name or neighboring-device guesses.
- Positive cache is 30 days; negative/empty cache is 7 days. Per-host spacing is at least 8 seconds (or a longer robots.txt Crawl-delay), one request at a time, with an 80-request daily budget and exponential retries that honor `Retry-After`.
- robots.txt, fixed HTTPS host/path allowlist, redirect revalidation, DNS/public-IP validation and pinned outbound addresses are required. No visitor-supplied URL is fetched.
- Admin acceptance preserves source URL/date/license and leaves the field candidate-grade. A different existing catalog value is never overwritten.

## 2.5.0 historical Stage 3 — hardware signal consistency

- Repeated accepted observations are compared against source-backed GPU, CPU-core, RAM and source-reported screen catalog values.
- Browser CPU concurrency, coarse RAM buckets, WebGL masking and screen scaling remain caveats. Visitor-only values without source URLs are not used as catalog specifications.
- Conflicts and corroborated signal sets appear in Admin review. At least two independent exact-compatible signals are needed for `corroborated`.
- Signal matching never proves physical identity, auto-merges model codes or writes catalog values. Aggregated match rows expire at last-seen + 90 days.
- Privacy and retention details: `PRIVACY_AND_SIGNAL_CATALOG_2.5.0.md`.

## Research worker configuration

Set `DEVICE_RESEARCH_CONTACT_URL` to a public HTTPS contact page before enabling scheduled research. If it is blank, the worker falls back to `NEXT_PUBLIC_SITE_URL`, which must also be public HTTPS. The daily cron runs at 04:00 UTC and uses the existing `CRON_SECRET`. Admins can run one bounded batch from Device Catalog → Research & signal review.

A public User-Agent/IP checker and account-free URL shortener backed by a private, single-owner Smartlink intelligence console. The homepage shows only the current request's User-Agent and a trusted Vercel IP when available; it does not persist either value or run device probes. Visitors can create root-domain short URLs and allowlisted app links. For app targets, the three-second notice names the app/handler and displays the exact URI or HTTPS deep link before attempting to open it automatically. Cancel or close before the countdown completes: no app launch, browser observations, visitor cookie, consent/collection request or visit record. After countdown completion, the configured collection flow runs and the signed landing attempts the app launch, with retry and an HTTPS website fallback. The owner can manage public and administrator-created links, review abuse reports, inspect visits, export records and delete them.

The inherited Smartlink, admin and retention architecture remains in place. The 2.7.0 Universal Link Generator adds searchable categories, platform/app/action/context fields, URI preview, Copy/Test/Use actions and 16 documented templates. The shortener accepts supported non-HTTP URIs, restricted Android VIEW intents and allowlisted HTTPS app links; unknown or privileged routes fail closed. App targets use the same three-second notice. Browser observations are not read until it completes; visitor cookies are issued only after accepted consent. Cancel/close before completion is local-only and does not increment notice or visit counters. After completion, the signed HTTPS landing attempts the allowlisted URI/intent and keeps a retry and website-fallback button. QR payloads remain HTTPS. The project uses Next.js App Router, strict TypeScript, React, Neon PostgreSQL and the Neon serverless driver. This package does not deploy itself.

## Install and create the owner account

Use Node.js 22.22.2 or newer and npm 10.9 or newer. The package lock pins dependencies. Run commands from the directory that contains `package.json`.

```sh
npm ci
cp .env.example .env.local
```

Fill the local file with development credentials for a separate Neon branch. For a new installation, generate each server secret separately with `openssl rand -hex 32`. For an upgrade, preserve the existing values and names. Keep real environment files, cookies, database URLs, authorization headers and visitor payloads out of source control, logs and support requests.

| Variable                      | Configuration                                                                                                                                                                                        |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`        | Canonical origin for copied links. Use `http://localhost:3000` for development and the correct HTTPS origin in production. No path, query or credentials.                                            |
| `DATABASE_URL`                | Pooled Neon PostgreSQL URL with SSL. Use a branch in Singapore for the target deployment.                                                                                                            |
| `MIGRATION_DATABASE_URL`      | Direct unpooled URL for the same database. The runner can derive the direct Neon hostname if this is unset.                                                                                          |
| `ADMIN_EMAIL`                 | Owner's sign-in email.                                                                                                                                                                               |
| `ADMIN_PASSWORD`              | Unique password of 16–256 characters. Quote values as needed in dotenv files.                                                                                                                        |
| `ADMIN_SESSION_SECRET`        | At least 32 random characters for admin session token hashes.                                                                                                                                        |
| `SESSION_SECRET`              | At least 32 random characters for signed opening and collection tokens, visitor-cookie HMACs and domain-separated device HMACs. Rotation changes future fingerprints and invalidates pending tokens. |
| `RATE_LIMIT_SECRET`           | Independent random secret of at least 32 characters for abuse counters and one-use decision markers.                                                                                                 |
| `CRON_SECRET`                 | Independent random secret of at least 32 characters for scheduled maintenance bearer tokens, including device research.                                                                              |
| `DEVICE_RESEARCH_CONTACT_URL` | Optional public HTTPS contact page included in the research worker User-Agent; required if `NEXT_PUBLIC_SITE_URL` is not already public HTTPS.                                                       |

```sh
npm run db:migrate
npm run dev
```

The three `ADMIN_` variables define the initial administrator. There is no registration, default password or separate user seed. Visit `/admin/login` and sign in. An owner session expires after seven days. **Settings** lets the owner sign out other sessions. Rotate the admin session secret to invalidate every cookie after a credential incident.

### Database setup and upgrades

Use `npm run db:migrate` with a direct connection capable of applying DDL. It serializes installers, skips recorded migrations and commits each file and ledger entry together. It creates the singleton settings row with a 90-day retention period on new installs and when adding Smartlinks to a database at 0002. There are no demo visits or links to import.

Migrations `0001–0009` are byte-identical to the supplied 2.3.2 baseline. Migration `0010_advanced_link_platform` adds lifecycle settings/counters, folders/tags, destination revisions and lifecycle audit events. Stage B extends the same not-yet-deployed migration with bulk-job request hashes, worker leases, per-row snapshots/attempts and idempotent Smartlink-to-import-row identity, plus the QR design default and import audit actions. It backfills only recorded 2.3.2 decisions; closed-tab openings are not inferred. It extends the authorized retention cron to mark expired links. Migration `0009_compact_opening_notice` adds a HMACed visitor-cookie grouping key and server request metadata, permits constrained `server_only` rows when no client payload is received, extends the declined-row constraint to keep cancellations intelligence-free, adds partial indexes and increments the settings revision once. It does not alter old records, existing expiry values or the retention period. Migration `0008_custom_alias_alphanumeric` relaxes only the custom-alias CHECK to `[A-Za-z0-9]{4,7}`; automatic slugs retain the exact restricted alphabet and uppercase/lowercase/digit requirement. It does not change opening-notice content or settings revision. The preceding migration `0007_public_shortener` adds public-link source classification, canonical case-insensitive slugs, atomic internal numbering, abuse reports and audit fields. Migration `0006_advanced_device_intelligence` from the audited 2.2.0 baseline adds advanced observations, Vercel request metadata, Fingerprint v2 shadow fields and versioned trust evidence. Existing settings and visit expiry values are preserved. Historical visits are not backfilled with inferred signals or Fingerprint v2 values; legacy trust scores are labelled `trust-v1-legacy`. The runner applies only missing migrations and records each migration with its ledger entry in one transaction. See [database operations](db/README.md) for upgrade checks, roles and cleanup.

### Stage A link lifecycle controls (2.4.0)

The existing **Smartlinks** page now has Active, Archived and Recycle Bin views. Expand **Lifecycle, access & history** on a link to configure expiration and its timezone, an expired-link message/destination, scheduled start/end and timezone, total notice-opening and completed-visit caps, a password gate, single-use redemption, favourites, pinning, folder, tags and private admin notes. Passwords are stored as scrypt hashes; the visitor must unlock the link before the unchanged three-second notice appears.

Usage counters have separate meanings: notice openings count only countdowns that complete; completed visits count full-browser or server-only visits after the countdown; pre-countdown Cancel / Go back and passive close are deliberately unrecorded and do not increment counters. Legacy/direct decline records may remain in historical data. A single-use link is redeemed by the first completed visit, not by a cancelled opening. All caps and redemption checks are enforced server-side.

Archive and recycle stop public resolution. Restore archived links from **Archived**, restore recycled links from **Recycle Bin**, and permanently delete a recycled link only after confirmation. Destination edits create revision history; rollback creates a new revision and invalidates outstanding opening tokens. Bulk management supports status, expiration, usage caps, folders and tags, plus activate/deactivate, archive/recycle/restore, favourite and pin actions.

### Stage B bulk URL imports (2.4.0)

The **Bulk Operations** page accepts pasted URLs or CSV/XLSX files. CSV/XLSX headers support `destination_url` (or `url`), optional `slug`/`alias`, `description`/`name` and `tags`. Import files are limited to 2 MB and 5,000 data rows; XLSX processing reads the first worksheet, rejects formulas/macros, limits ZIP expansion and does not execute spreadsheet content. Each import creates an owner-scoped job with an idempotency key and request hash. Workers claim a bounded batch of ten rows under a two-minute lease, expose progress and row-status breakdowns, and support retry of transient failures, cancellation and spreadsheet-safe failed-row CSV export. A unique `(bulk_job_id, bulk_row_number)` identity prevents duplicate short-link creation when a worker retries after an interrupted request. Large jobs are advanced in bounded chunks from the admin UI; continue processing until the job reaches a terminal state.

### Stage B QR Studio (2.4.0)

The **QR Studio** page generates QR codes for active Smartlinks. Every new Smartlink receives default QR metadata; public-shortener results show a QR immediately. QR payloads contain the stable short URL, never the current destination, so destination edits do not invalidate printed codes. Templates include Classic, Minimal, Business, Modern, Rounded, Brand, High contrast and Print optimized. The UI supports foreground/background/corner colors, square/rounded/dot patterns, quiet-zone size, correction level, a local-only logo (maximum 12% width, high correction required), 512–4096 pixel PNG/JPG export, SVG, print PDF and a ZIP of up to 50 SVG codes. Rasterization and PDF assembly run locally in the browser; logo files are not uploaded. The built-in encoder supports QR versions 1–5 (up to 106 UTF-8 bytes at low correction); shorten unusually long URLs if the selected correction level cannot fit the payload.

### First Smartlink

1. In **Settings**, review the retention period, enable collection and add up to 400 characters of operator contact or collection information. The required disclosure stays visible.
2. Open **Smartlinks** and choose **Create Smartlink**. Enter a name, a destination and a safe HTTPS fallback. Public app links can also have a separate website fallback shown if automatic app launch is blocked. Ordinary web links continue to their validated destination; a pre-countdown cancel simply leaves the notice without a request.
3. Leave the slug blank for a generated 16-character value, or use a unique 1–32 character slug containing letters, digits, hyphens or underscores. Slugs are compared case-insensitively in the database and fixed after creation. Set **Active**, save, then use **Copy Smartlink URL**.
4. In a private window, test a pre-countdown Cancel and a pre-countdown tab close: neither should create a visit record or visitor cookie. Then let the countdown complete and verify the visit. For app links, verify the notice names the app and destination, the app-launch attempt occurs after three seconds, and the HTTPS fallback remains available if launch is blocked. A matching device appears in **Devices** when there are enough stable signals. Deleting a Smartlink removes its associated visits.

## Public homepage and URL shortener

The homepage (`/`) is public and requires no account. It displays the request User-Agent and, only when Vercel provides a valid trusted `x-vercel-forwarded-for` header, the client IP. The values are rendered in the response only; no homepage visit or intelligence record is written. The route and API responses use `private, no-store` caching.

The public shortener accepts HTTP/HTTPS destinations, reviewed non-HTTP app URIs and restricted Android `intent://` VIEW links. It also recognizes allowlisted HTTPS app links such as Telegram, WhatsApp, Maps and YouTube. Unknown/dangerous schemes, privileged intent fields, embedded credentials, localhost, local hostnames, private/link-local IP literals and known metadata hostnames are rejected. Nested web targets and fallbacks must be public HTTPS where required. The server never fetches a submitted destination. Automatic slugs are exactly four characters from `34679CdfHjKmnPrUvWxY`, with at least one uppercase letter, one lowercase letter and one digit. The 67,200-code theoretical pool is monitored in the admin dashboard. Custom aliases accept 4–7 ASCII letters or numbers (`[A-Za-z0-9]`); reserved routes are rejected. Case-insensitive uniqueness is enforced by a database-generated canonical slug and unique index.

The availability endpoint is debounced by the client, rate-limited by hashed trusted IP buckets, returns only a boolean and never reveals an existing destination or owner. The create endpoint rechecks the alias and relies on database uniqueness for concurrency. Public short URLs use `/{slug}`. Existing administrator-created `/s/{slug}` links remain valid. New public links receive internal `Link N` names from a PostgreSQL sequence; names are not returned by public APIs or displayed on public pages. The sequence never reuses deleted values.

The paragraph above describes the historical 2.7.0 flow. Version 3.0.1 supersedes it: the three-second countdown navigates automatically without collection. The visitor can choose Open in app, Open in browser or Cancel before completion. Collection, when enabled, remains behind the existing explicit accepted-choice gate.

Cancel is local-only: it clears any in-memory state and leaves the page without calling consent or collection endpoints. Closing/navigating away before the countdown also sends no request. Neither path reads browser observations, sets a visitor cookie, increments the notice counter or creates a visit row. The visitor cookie is issued only by the accepted-consent response to an explicit manual choice, is HttpOnly/SameSite=Lax with a 90-day lifetime, and is HMACed before storage for repeat-visit grouping; the raw cookie value is never stored. If JavaScript is disabled, the static browser link and Cancel remain available; no automatic redirect or server-only collection occurs. Open Graph and Twitter metadata is branded only and does not import destination page metadata. No crawler-specific behavior or scanner evasion is used. Public visitors can submit an abuse report; the admin console provides review, dismissal and emergency link disable actions.
Public API endpoints are `POST /api/shortener` for creation, `GET /api/shortener/availability?slug=...` for a boolean availability result, and `POST /api/shortener/report` for abuse reports. Write endpoints require a matching `Origin`, bounded JSON and rate limits (25 creations per 15 minutes, 45 availability checks per minute and 10 reports per hour per keyed bucket). Availability and creation responses are private no-store.

## Visitor and API contract

All writes from the browser require a matching `Origin`. When present, `Sec-Fetch-Site` must be `same-origin`. The browser keeps opening and collection grants in page memory. Never put a collection grant in a URL. The signed opening token is carried only in a same-origin continuation URL and is protected by a short lifetime, a one-use marker and the current settings/link revisions. Do not log or export opening URLs. All redirect targets come from validated stored link data.

| Step                                       | Input and behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /{slug}` or `GET /s/{slug}`           | Renders the three-second notice. App-target links show the app/handler and exact destination; ordinary web links show the destination host. No visitor cookie or browser observations are created/read on this response. Unknown/inactive links return a neutral 404. App-target links keep the notice even when collection is disabled.                                                                                                                                  |
| `POST /api/consent`                        | Internal same-origin endpoint. After the countdown completes, JSON `accept` reserves a one-use marker, issues the visitor cookie and returns a signed 90-second collection grant. The public Cancel / Go back control does not call this endpoint; it leaves locally with no collection or cancellation row.                                                                                                                                                              |
| `POST /api/collect`                        | After countdown completion, sends the observation JSON, `X-Smartlink-Consent` grant and same-origin visitor cookie using `fetch` with `keepalive`. The server validates the signed grant, payload, live link and revisions, then stores the full 2.2.0/2.3.x record plus request metadata in one transaction. Success returns the validated destination.                                                                                                                  |
| `GET /api/continue?opening=...&noscript=1` | Used after the three-second meta refresh when JavaScript is disabled, and as a bounded fallback when client collection cannot complete. It writes a `server_only` row with server-observable request evidence only (a visitor cookie is present only if the visitor already has one from a prior accepted visit). It stores no browser-only signals, fingerprint or trust score. It redirects to the signed app landing for app targets or the validated web destination. |
| `GET /api/continue?opening=...&fallback=1` | Bounded post-notice fallback used when collection cannot complete. It redirects only to a validated stored destination or signed app landing; the public pre-countdown Cancel control does not use a network fallback.                                                                                                                                                                                                                                                    |
| Cancel / close before countdown            | Both are local-only. No consent/collection request, browser observation read, visitor cookie, notice-counter increment or visit row is created.                                                                                                                                                                                                                                                                                                                           |

The browser pauses the countdown while the page is hidden. Only after the countdown completes does the local collector run, with a 1.5-second wait cap; the combined grant and payload submission has a 2.5-second cap. If the local collector exceeds its cap, no partial payload is sent. If submission exceeds its cap, the server-only fallback route races atomically with any in-flight full collection transaction; at most one row is inserted for the opening. Script-disabled browsers receive a three-second meta refresh. The notice page has no countdown pause control.

Editing a link or saving settings invalidates outstanding openings. Multiple tabs receive independent visit references. A rejected payload closes its pending grant. A rolled-back database write leaves no partial visit. Invalid shape or size returns 400, wrong origin or invalid/expired proof 403, unavailable or redeemed opening 409, wrong media type 415, rate limit 429 and temporary service failures 503. A client timeout can occur after a server commit; the atomic one-use marker prevents duplicate full/server-only rows. When the initial link cannot be resolved, no unverified destination is used.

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
| Privacy                  | Global Privacy Control and Do Not Track flags, read locally only after countdown completion and never used as a trust penalty.                                                                            |
| Request metadata         | Trusted Vercel IP address and only Vercel JA3/JA4 digest plus country, region and time-zone headers when genuinely supplied. No external enrichment.                                                      |

The notice page does not read browser observations during the countdown. Only after it completes does the browser collect the payload and send it with a valid short-lived grant. Cancel/close before completion is local-only and stores no cancellation or visit row. If JavaScript is disabled or client collection exceeds its deadline, the server-only fallback records request headers without client-only observations, fingerprints or trust. A visitor cookie is present in server-only rows only if it was already issued after a previous accepted consent. The server also considers the request User-Agent, Client Hints, Accept-Language and a trusted IP. Only Vercel mode accepts a valid single `x-vercel-forwarded-for` address. The first-party visitor cookie is random, HttpOnly, Secure on HTTPS, SameSite=Lax and expires after 90 days; it is issued only after the notice and accepted consent, and only a domain-separated HMAC is stored for repeat-visit grouping. Other environments record a null IP and use a shared unknown-IP throttle bucket. Ordinary forwarding headers and client JSON never supply the stored IP. JA3/JA4 digests and coarse geo are read only from the documented Vercel headers; absent values remain null. No paid IP provider, ASN/ISP lookup or BotID integration is used. BotID is deliberately omitted because no separately verified post-countdown integration is included. Model, memory, app and OS detection can be incomplete. The console shows source, availability and confidence where known.

## Matching and trust

`src/lib/device-intelligence.ts` owns fingerprint versions, canonicalization, scoring weights and thresholds. Fingerprint v1 is unchanged and remains the production duplicate decision. It uses the original server HMAC-SHA-256 and original normalized input. Do not change its inputs or normalization during a v1 compatibility release.

Fingerprint v2 is a separate, server-side HMAC using an explicit allowlist: OS family, browser-exposed model, architecture, bitness, CPU and memory buckets, touch bucket, normalized GPU renderer, primary language, time zone and normalized platform. Every key is present in its canonical object; unavailable values are explicit nulls. IP, raw UA, viewport, display changes, network hints, JA3/JA4, timestamps and session values are excluded. v2 runs in shadow mode and stores candidate counts and signal coverage, but never controls `duplicate_device`, trust scoring or navigation. Its HMAC is not exposed in admin exports or record responses.

A retained earlier v1 match across any link marks a visit as a duplicate at collection time. v2 candidate matches are displayed separately for audit. Different devices can share signals, and one device can change signals. Neither version proves a physical identity. PostgreSQL transaction locks serialize competing writes for v1, v2 and IP histories. Histories are derived from unexpired full-browser visits and are removed with those visits.

Trust scoring is server-side and versioned as `trust-v2.0`. Each new full-browser visit stores its rule version, score, risk level, evidence categories, positive and negative reasons and explanation. Categories separate `device_consistency`, `network_context` and `abuse_indicators`. Missing signals are neutral; missing APIs, GPC/DNT, privacy-focused browser choices and software rendering are not treated as abuse. JA3/JA4 are TLS-stack context only and are never fingerprint inputs. The score cannot block navigation or change the destination. Existing 2.1.0 scores remain labelled `trust-v1-legacy`.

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

A failed proof or malformed submission creates no identifiable visit. Anonymous counts by UTC day and reason have a separate score and explanation and expire within seven days or sooner under a shorter retention policy. A cancellation has no score. Server-only rows have no client fingerprint or trust score; unavailable client evidence is not treated as negative evidence.

## Console and privacy

- `/admin` shows retained totals, today in UTC, rolling 7- and 30-day windows, latest decisions, full-browser and server-only visit distributions and Fingerprint v1/v2 shadow comparison totals, candidate rate and agreement rate. High-risk totals include Critical.
- `/admin/smartlinks` shows full-browser and recorded-decline percentages over recorded decisions, distinct fingerprints, returning visits divided by fingerprinted visits and mean trust over scored visits. A dash means there is no denominator.
- `/admin/devices` supports search, link, last risk, repeat status, sorting and 30-row pages. `/admin/devices/{hash}` includes copy, linked Smartlinks, address history, full paged visit history and the latest evidence.
- `/admin/records` is the Visits screen. Filter by visit type, risk, link, search, UTC date range and device attributes. `/admin/records/{id}` includes the opening/collection timeline, v1/v2 comparison state, advanced browser/network observations, available Vercel metadata, trust rule version and escaped raw and normalized JSON for a full-browser visit or server-only request record.
- `/api/admin/export?format=csv` and `format=json` use the visit filters and require a session. CSV cells are quoted and guarded against spreadsheet formulas. Exports include v2 comparison state, approved advanced observations and coarse geo, but omit the v2 HMAC, v2 normalized material and JA3/JA4 digests. Exports still contain private information. Restrict access and delete exported copies separately.
- Confirm deletion in the UI. The Smartlink, device and record DELETE endpoints require matching JSON `{"confirm":"<hash or resource ID>"}` plus origin and session checks. Deleting a device removes every visit with that fingerprint across links. Audit entries retain the admin identity, action, time and deleted record ID for 90 days. They contain no device payload.
- `/admin/settings` controls collection, the additional policy note and retention from 1 to 365 days. Reductions shorten existing expiries. Increases apply only to future visits. `/privacy` describes the visitor experience. Include an operator contact in the notice and establish a deletion process before collecting real visits.

Expired visits disappear from lists, matching, exports and statistics immediately. `vercel.json` requests daily cleanup at 03:00 UTC via `GET /api/maintenance/retention` with `Authorization: Bearer <CRON_SECRET>`. Cleanup covers visits, security counts, rate buckets, sessions, audit rows and retired baseline data. Review cron runs and database capacity. Backups and copies held outside the application follow their own retention policies.

## Security and operations

The server checks the owner on protected pages and APIs and enforces same-origin writes. Session values are random, stored as keyed hashes and sent in HttpOnly, SameSite=Strict cookies with Secure in production. The test harness allows HTTP only on loopback outside Vercel. Do not set `PLAYWRIGHT_LOCAL_HTTP` in deployments. Headers include a per-request CSP nonce, framing protection, HSTS and restricted browser permissions. React escapes text and JSON. Queries bind visitor values and use fixed SQL identifiers and sort expressions.

Login allows five validly formed attempts per IP and account per 15-minute window. Post-countdown consent/collection decisions are limited to 600 per link per minute. A pre-countdown Cancel / Go back is local-only and creates no cancellation row. Collection allows 60 requests per trusted IP per minute. The shared PostgreSQL counters work across server instances. Keep hosting access logs and observability tools free of sensitive request bodies and credentials.

### Production commands and release checks

```sh
npm ci
npm run deploy:check
npm run check
npm run build
npm start
```

Run `deploy:check` with real deployment values in a secure environment. It checks configuration shape without testing connectivity. Rehearse forward-only migration `0009_compact_opening_notice` and any pending prior migration on an isolated branch, take a recoverable backup and apply pending migrations before serving the new build. Use a coordinated maintenance window because older writers do not supply the new fallback column. On Vercel use the Next.js preset, the configured environment and `npm run build`. Verify HTTPS, cron authorization, both choices, expired links, export and deletion on a staging deployment. Never run the integration suite against production.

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
| Opening uses the fallback       | Check the active status, collection switch, URL values, token ages, migrations and database availability. Open a fresh URL after editing settings or a link. |
| Missing IP or sparse device     | Check the hosting integration and browser restrictions. Missing data stays unavailable.                                                                      |
| Migration lock or missing table | Verify the direct database and applied ledger. Use the runner and follow [the upgrade guide](db/README.md).                                                  |
| Delayed physical deletion       | Verify scheduled GET status, the bearer secret, database role and expiry indexes. Investigate repeated errors promptly.                                      |

## Project map

- `src/app` contains public pages, the protected console and API route handlers.
- `src/components` contains opening-notice, link and settings forms, evidence views and actions.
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

## 2.3.2 audit-candidate boundary

The 2.3.2 and 2.7.0 paragraphs below are historical. Version 3.0.1 supersedes their combined countdown and collection behavior: the timer navigates without collecting, observations are deferred until an explicit accepted Open in app/Open in browser choice, and Cancel does not launch. See [completion](COMPLETION_REPORT_2.3.2.md), [tests](TEST_REPORT_2.3.2.md), [security](SECURITY_NOTES_2.3.2.md), [privacy](PRIVACY_AND_SIGNAL_CATALOG_2.3.2.md), [changelog](CHANGELOG_2.3.2.md), and [upgrade](UPGRADE_2.3.1_TO_2.3.2.md).

## Public Link Tools (2.4.0 candidate)

Open `/tools` for browser-local URL parsing, tracking-parameter cleaning, URL-component encoding, UTM construction and best-effort User-Agent parsing. These utilities do not perform remote URL fetching or reputation checks. The admin Bulk Operations page now supports resumable CSV/XLSX jobs and up to 5,000 rows per import. Public remote URL tools remain browser-local only in this checkpoint; remote fetch/reputation/SSL checks are not implemented.

## Stage D 2.4.0 additions

- Dashboard platform-operations metrics for link lifecycle, QR activity, bulk jobs, security events and database health/size.
- QR-only expiration stored in the existing QR design JSONB metadata; the plain short URL remains separate and usable.
- QR-marked completed-visit analytics, recorded only after the existing three-second notice completes (including the documented no-script fallback).
- Local QR utility payload generation for Wi-Fi, vCard, email, SMS and telephone, plus a browser-local QR image reader where `BarcodeDetector` is supported.
- Static dashboard and QR Studio design-preview images are included for layout review; they are not live-app screenshots.

## 2.6.1 public homepage cleanup

The 2.6.1 homepage keeps the live User-Agent and public IP values, the account-free shortener, and the footer Privacy Policy link while removing the owner-listed explanatory copy. The desktop request cards are balanced and the shortener form is centered; mobile remains single-column. The existing three-second public-link opening notice behavior is unchanged. See [changelog](CHANGELOG_2.6.1.md), [completion report](COMPLETION_REPORT_2.6.1.md), and [test report](TEST_REPORT_2.6.1.md).

The WhatsApp share-link template uses the `https://wa.me/?text=` click-to-chat route. A user chooses a contact and sends the prefilled HTTPS link. This detects a WhatsApp share link only; it does not detect or control the recipient's in-app browser. The template remains fallback-only and preserves the original HTTPS destination as the browser fallback.

## 2.8.1 compact app-drawer picker

- Template picker tiles are uniform 96px square cells with 48px icon wells and compact single-line labels.
- Full template names remain available through each button's accessible name and title, and in the selected-item heading.
- Each category remains a single horizontal scroll row; search and category filters are unchanged.
- Fallback/Verified/Unverified status is no longer repeated beneath each tile. The selected-item evidence line remains the sole status display.
- Selected tiles use an inset border and surface tint without changing their dimensions or position.
- No API, database, routing, link-generation, launch, fallback, security, or deployment behavior changed.

# Changelog — 2.7.0

## Universal Link Generator and multi-protocol shortener

- Added a searchable Link Generator above the existing URL Shortener with category filters, manual platform filter, application/template selector, action display, contextual input fields, read-only preview, Copy, explicit Test link and Use generated link actions.
- Added 16 initial documented templates: Website, Android browser intent, Chrome for iOS, Email, Phone dialer, SMS, WhatsApp, Telegram HTTPS profile, Telegram native profile, Google Maps, Android geo coordinates, Apple Maps, Spotify track, YouTube video, Google Play listing and Apple App Store listing.
- Added a server-backed enabled-template catalogue. Candidate/unreviewed routes are not enabled by this initial public catalogue. Every enabled app template is labelled as documented but not device-tested.
- Expanded public shortener input to accept the supported non-HTTP URI schemes and restricted Android Intent URLs. Added strict per-route validation, a 4096-byte URI limit, public HTTP(S) nested-target/fallback checks, approved Android package/action allowlists and fail-closed handling for unknown/dangerous schemes.
- Added optional separately validated HTTPS website fallback for external destinations. Android Intent embedded HTTPS fallback is also captured for the landing page.
- Added additive migration `0016_universal_link_destinations`: destination type/scheme/platform/template/fallback/policy metadata and a revocable template allowlist. Existing HTTP(S) destinations are preserved and backfilled as web links.
- Updated the signed, revision-bound `/open-app/[slug]` landing page to automatically attempt the allowlisted external URI/Android intent or explicitly templated HTTPS app link after the existing three-second notice and consent flow. The notice names the target app and shows the exact destination. A retry action and always-visible HTTPS website-fallback button remain if launch is blocked.
- Cancellation/close before countdown completion is local-only: no consent/collection request, visitor cookie, browser observations or click record. Device probes and the visitor cookie are deferred until the countdown completes; notice-open counters are counted after completion.
- QR payloads for public short links are forced to HTTPS.
- Added admin Smartlinks filters for destination type, scheme, platform, template, evidence and status, plus template evidence/publication metadata and external fallback editing.
- Added unit and browser acceptance coverage for URI allowlisting, Android Intent grammar, SSRF checks on nested URLs, app-name disclosure, generator transfer, HTTPS QR payloads, automatic external-launch attempts and fallback behavior. Workflow coverage verifies cancel/close before countdown creates no collection.
- Fixed the 2.6.1 Workflow 605 assertions to expect the concise `Invalid short code.` status; removed helper copy was not restored.

## Preserved

- Existing ordinary HTTP/HTTPS short links, alias validation and availability behavior.
- Existing QR design, abuse reporting, disabled-link enforcement, analytics, admin access, notice/consent behavior and 3-second notice.
- No production, GitHub, Vercel or Neon changes.

## Follow-up audit repair

- Reworked Link Generator filter/template selection so the selected template, default action, field reset and status reset are coordinated in user event handlers rather than synchronous state-setting effects. The visible filter and generator behavior is preserved while removing the `react-hooks/set-state-in-effect` violations.


## Follow-up audit repair — navigation, effect synchronization and migration count

- Replaced same-site short-URL navigation and dynamic source/reference/fallback URL anchors with Next.js `Link` navigation. Replaced the opening-notice cancel navigation anchor with a real button because cancellation is an action that deliberately performs local cancellation and returns home, not ordinary navigation. Native anchors remain only for API downloads, email contact and the in-page skip link.
- Removed the synchronous `useEffect` state synchronization from `PublicShortenerForm`. The workspace now increments a draft revision in the user event handler and keys the shortener form by that revision; the form initializes its fields from the incoming draft on mount. This resets destination, fallback, template, platform, alias, availability, busy, error and created-result state without cascading state updates from an effect.
- Updated both fresh-install and migration-rerun assertions in `tests/support/local-postgres.mjs` to expect all 16 migrations through `0016_universal_link_destinations`.
- No lint rule was disabled; no assertion was weakened or removed.


## Final3 typed-route correction

- Applied the typed-route boundary: runtime/dynamic and external destinations use native anchors; internal static destinations use Next.js `Link`.
- Removed `Link` from dynamic model-code, record/device detail, pagination, generated short-URL, external source, and fallback hrefs to avoid passing arbitrary strings to `Route`-typed `Link`.
- Kept static route links as `Link`; typed the fixed admin navigation route table with Next's `Route` type.
- Updated `scripts/check-catalog-routes.mjs` to enforce the owner rule across all TSX source files.
- No URL behavior, destination validation, or user-facing action was removed.

## Final4 typed pagination and admin navigation correction

- Changed Devices and Records pagination helpers to return serialized string URLs rather than Next.js `UrlObject` values. Both use `URLSearchParams` to retain the current destination query parameters while replacing only `page`; the runtime/dynamic pagination controls remain native anchors.
- Corrected the admin navigation item contract to include `path: Route`, `label: string`, and `icon: LucideIcon`. Static paths remain checked by Next.js typed routes, and labels continue to render.
- Expanded `scripts/check-catalog-routes.mjs` with checks for both pagination URL serializers, native dynamic pagination anchors, and the complete typed admin-nav item contract.
- No unsafe casts, `any`, TypeScript suppression, or behavior-removing changes were introduced.


## Final7 opening-notice and homepage API audit repair

- Restored the accessible `Cancel / Go back` navigation as a typed Next.js `Link` to `/`. Its click handler marks the notice stopped synchronously before navigation, so the countdown cannot proceed to consent or collection while the visitor cancels.
- Kept the existing three-second countdown, app-name heading, destination details, consent/collection flow, and local cancellation behavior.
- Confirmed the homepage `/api/link-templates` GET is intentional: it loads database-published template IDs for the Link Generator. The workflow now waits for that response and permits exactly that one GET on initial homepage load; unexpected API requests remain failures.
- No catalogue behavior was removed or made static, and no test assertions were weakened.

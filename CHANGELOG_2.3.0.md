# Changelog — CPA Smartlink Device Intelligence 2.3.0

## Release scope

2.3.0 adds the public homepage and account-free root-domain URL shortener to the audited 2.2.0 Advanced Device Intelligence baseline. It reuses the existing Smartlink, consent, accepted-visit, fingerprint, trust, retention, admin and export architecture.

## Added

- Public homepage at `/` with the current request's full User-Agent and trusted Vercel client IP when available.
- Copy controls with success and failure feedback for homepage request values.
- Private, no-store rendering for visitor-specific homepage values.
- Account-free public URL creation with optional custom alias.
- Cryptographically random four-character automatic codes using `34679CdfHjKmnPrUvWxY`, requiring uppercase, lowercase and numeric characters.
- Four-to-seven-character custom aliases using the same whitelist.
- Live alias availability status above the custom-alias input, 300 ms debounce, request cancellation and stale-response protection.
- Rate-limited availability and creation APIs using keyed hashes of trusted IP metadata.
- Root-domain short URLs at `/{slug}` while preserving `/s/{slug}` legacy routes.
- PostgreSQL canonical lowercase slug and unique index for case-insensitive uniqueness.
- Atomic, non-reused public-link internal numbering with `Link N` names.
- `admin_created` and `public_shortener` source classification.
- Unified Smartlink interstitial and consent handling for public links.
- Public-link decline navigation to the destination with minimal consent accounting only.
- Destination transparency before consent.
- Branded Open Graph and Twitter metadata independent of destination page metadata.
- Public abuse-report endpoint, hashed reporter IP metadata, admin review, dismissal and emergency disable.
- Admin dashboard metrics for both link sources, active/disabled links, creation periods, pending abuse reports and remaining automatic slug capacity.
- Admin Smartlink views and visit exports include link source.
- Updated privacy page and compact structured consent disclosure.

## Database

- Added forward-only migration `0007_public_shortener.sql`.
- Preserved migrations `0001–0006`.
- Added source, internal number, custom-alias and generated canonical-slug fields.
- Added database checks for public slug format and internal-number consistency.
- Added sequence and indexes for canonical slugs, internal numbers and source.
- Added expiring abuse-report storage and admin audit targets.
- Incremented the consent revision to invalidate openings issued before this release.

## Preserved

- Fingerprint v1 remains the production duplicate decision.
- Fingerprint v2 remains shadow-only.
- Trust scoring remains versioned and never controls navigation.
- Decline remains zero-intelligence collection; only minimal link/time/decision accounting is written.
- Administrator-created links retain their configured decline fallback.
- 90-day default retention and existing configured retention values are preserved.
- BotID remains omitted.
- No paid services or external IP-intelligence lookups are introduced.
- No accessibility-preference signals or rejected fingerprinting methods are introduced.

## Verification status

See `TEST_REPORT_2.3.0.md`. This environment could run design-token and contrast checks and archive/source integrity checks. Dependency installation was blocked by Node version and npm registry DNS failures, so the production build, full project check, PostgreSQL execution and browser matrix remain NOT VERIFIED here.

## Audit correction round

- Removed synchronous availability state updates from the React effect while preserving the 300 ms debounce, all six status states and stale-response protection.
- Corrected the privacy-page JSX apostrophes.
- Refined CSS selector scopes to address the six reported specificity-order issues without changing the declarations.
- Corrected the abuse-report expiry fixture to satisfy `expires_at > created_at`.
- Updated workflow headings to match the actual interstitial and privacy page.
- Generated a unique custom alias for each workflow test run from the exact approved alphabet.
- Updated the database canonical-key fixture to test `xdf3` versus `Xdf3` across public/admin sources. The exact public whitelist contains no uppercase/lowercase pair, so it was not expanded.

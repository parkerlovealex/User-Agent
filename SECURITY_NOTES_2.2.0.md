# Security notes — 2.2.0

## Release and environment boundary

- No production database, production secrets, GitHub repository, Vercel project, deployment, DNS or live Smartlink was accessed or changed.
- No paid service, API, account or external IP-intelligence integration was purchased or enabled.
- No `.env` or production secret file is included in the release.
- The release requires the existing environment variables documented in `.env.example`; no new secret is required.
- The legacy `IP_ENRICHMENT_ENABLED` variable is not used by this release. No external provider adapter or network call exists.

## Consent and decline

- `ConsentChoice` calls `readObservations()` only after `/api/consent` returns a valid Accept grant.
- Decline uses `/api/consent` only and navigates to the existing configured fallback. It does not call `/api/collect`.
- The 2.1.0 minimal consent-accounting row remains the only application record for a decline.
- Migration `0006` extends the database CHECK constraint to reject any declined row containing advanced observations, Vercel metadata, Fingerprint v2 state, trust-score version or evidence categories.
- The consent revision is incremented during migration so outstanding 2.1.0 openings cannot be reused with the new disclosure.
- Hosting infrastructure still processes connection metadata required to deliver the request; this release does not claim to eliminate that processing.

## Request metadata

- Client IP continues to use only the existing trusted Vercel `x-vercel-forwarded-for` header after checking `VERCEL=1` and validating the value as a single IP address.
- Ordinary `X-Forwarded-For` and client-provided JSON do not supply the stored IP.
- JA3/JA4 and geo metadata are read only from the documented Vercel headers, only in the Vercel runtime, and only after a consented collection reaches the server.
- Missing or malformed values remain null. No city, coordinates or postal code is stored.
- JA3/JA4 are excluded from both fingerprint versions and from admin exports.

## Fingerprints

- Fingerprint v1 source function is byte-identical to the 2.1.0 implementation and remains the production duplicate decision.
- Fingerprint v2 is a separate allowlisted server HMAC and runs in shadow mode only.
- V2 does not affect `duplicate_device`, trust scoring or navigation.
- The v2 HMAC is not returned in record responses or exports. Exports also omit normalized v2 fingerprint material.
- A fingerprint match is a candidate comparison, not proof of a unique physical device.

## Trust score

- New visits use `trust-v2.0`, stored with evidence categories and reasons.
- Evidence is separated into device consistency, network context and abuse indicators.
- Missing signals are neutral. Missing APIs, GPC/DNT, software rendering and privacy-focused browser choices are not scored as abuse.
- VPN/proxy/ASN classification is not performed.
- The score cannot deny consent, block a visit or change its destination.
- Historical scores are marked `trust-v1-legacy`, not recalculated.

## Bot detection

BotID is deliberately omitted. Vercel BotID injects client-side code. The available source/configuration cannot prove that the injection will never run on the consent page, homepage or decline path and only after Accept. No BotID package, configuration, stub or network call is included.

## Browser probes and prohibited methods

- All new browser observations are called from the post-Accept collector.
- WebGL uses a canvas element only as a context host; it does not draw, read pixels or hash an image.
- WebGPU requests only adapter availability. It does not persist adapter identifiers, feature lists or detailed hardware limits.
- The localStorage capability test accesses only the storage handle; it does not read, enumerate or write storage content.
- IndexedDB and Storage API checks are feature-presence checks only.
- No accessibility-preference signals are collected.
- Audio/canvas image fingerprinting, font/plugin enumeration, battery, sensors, precise GPS, media-device enumeration, WebRTC IP probing, permission probing, hidden pixels, behavioral tracking and cross-site tracking remain excluded.

## Database and exports

- Migration `0006_advanced_device_intelligence.sql` is forward-only. Migrations `0001–0005` are unchanged.
- New fields are stored on the existing visit row and inherit its existing expiry and deletion lifecycle.
- V2 HMAC and normalized v2 fingerprint material are not exported.
- JA3/JA4 digests are visible only in the authenticated admin detail view and are removed from CSV/JSON exports; exports retain only coarse geo fields.
- Existing authentication, rate limiting, audit logging and retention cleanup remain in place.

## Remaining verification risks

- Actual PostgreSQL execution of migration `0006` was not possible in this environment.
- Actual Next.js production build, lint, project-wide typecheck and Playwright suites were not run because dependencies could not be installed from the npm registry.
- The container Node version is `22.16.0`, below the project requirement `>=22.22.2`.
- Real Vercel JA3/JA4 and geo header availability was not verified against a deployed Vercel request.
- Safari/iOS, Firefox, in-app browsers and WebViews were not available for a compatibility run.
- BotID is not verified or integrated.

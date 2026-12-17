# Changelog — 2.2.0

## Advanced Device Intelligence

### Added

- Consent-gated navigator and runtime observations: vendor, language preferences, resolved locale, cookie-enabled state and online state.
- Display observations: pixel depth, orientation angle, visual viewport, color-gamut and dynamic-range summaries.
- Input observations: coarse/fine pointer and hover capability, alongside the existing touch-point value.
- Coarse storage capability checks for localStorage, IndexedDB and Storage API availability. The localStorage check accesses only the storage handle; it does not read, write or enumerate stored content.
- Coarse Network Information API observations: effective connection type, downlink bucket, RTT bucket and Save-Data.
- Minimized WebGL availability/version/capability buckets and WebGPU API/adapter availability.
- Post-Accept Global Privacy Control and Do Not Track preference flags.
- Vercel-only JA3/JA4 digest and coarse IP country/region/time-zone metadata, stored only when validated platform headers are present.
- Fingerprint v2 HMAC allowlist and shadow candidate comparison, with explicit null fields, signal coverage and capped prior-match count.
- Versioned `trust-v2.0` scoring and stored evidence categories.
- Admin visit details and dashboard comparison metrics for v1/v2, advanced signals and Vercel metadata.
- Privacy disclosure, privacy page, upgrade notes and security documentation.

### Changed

- The consent notice revision is incremented by migration `0006` to invalidate outstanding 2.1.0 openings after the disclosure update.
- Declined-row database constraints now also prohibit Fingerprint v2 state, advanced observations, Vercel metadata, trust-score version and evidence categories.
- Admin exports include comparison state and approved advanced observations, but omit the v2 HMAC, normalized v2 fingerprint material and JA3/JA4 digest values.
- Missing observations remain unavailable. They do not create negative trust evidence.

### Migration correction after independent audit

- Replaced the defective first-package `0006_advanced_device_intelligence.sql` with the actual forward-only PostgreSQL migration. It adds the complete 2.2.0 schema, labels legacy scored visits and security counters, extends the Decline zero-intelligence constraint, adds partial v2/trust indexes, and increments the consent revision.
- Expanded the isolated PostgreSQL test fixture to verify fresh-install settings and no seeding, legacy backfills, decline-field rejection, and preservation of configured retention and existing expiry timestamps.

### Preserved

- Fingerprint v1 function and production duplicate-detection decision.
- Existing Smartlink creation/resolution, consent and fallback behavior.
- Existing admin authentication and console.
- Existing 90-day default retention and retention/deletion workflow.
- Historical migration files `0001–0005` byte-for-byte unchanged.

### Deliberately not added

- Paid IP intelligence, ASN/ISP/VPN/Tor lookups or any external intelligence API.
- BotID. Its client injection lifecycle could not be verified as after-Accept-only, so the integration is omitted.
- Accessibility-preference signals.
- Canvas image/audio fingerprinting, font/plugin enumeration, battery, sensors, GPS, media-device enumeration, WebRTC probing, permission probing, hidden pixels, behavioral tracking or cross-site tracking.
- Fingerprint v2 production duplicate decisions.

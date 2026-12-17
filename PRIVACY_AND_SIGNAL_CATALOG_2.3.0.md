# Privacy and signal catalog — CPA Smartlink Device Intelligence 2.3.0

## 1. Release privacy model

2.3.0 adds public homepage request display and public URL creation. It does not change the consent-first device-intelligence rules established in 2.2.0.

- Homepage values are displayed only for the current request and are not persisted by the application.
- Public link creation stores link configuration, not a visitor intelligence record.
- Device intelligence starts only after a valid affirmative consent choice.
- Decline remains minimal consent accounting only.
- Public-link decline continues to the destination.
- Administrator-created-link decline continues to the configured fallback.
- Existing retention settings and 90-day default behavior remain.
- No paid intelligence service or external IP enrichment provider is called.

## 2. Homepage request values

| Value           | Source                                                                                                                       | Purpose                                         | Persistence                    |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------ |
| Full User-Agent | Current HTTP `user-agent` header                                                                                             | Display the request's User-Agent to the visitor | Not stored in Smartlink tables |
| Public IP       | Trusted Vercel `x-vercel-forwarded-for` request metadata, only when Vercel mode is active and the value is a valid single IP | Display the request's public IP to the visitor  | Not stored in Smartlink tables |

If a trusted IP header is absent or invalid, the homepage displays an unavailable state. It does not infer or fabricate an address. It does not trust arbitrary `X-Forwarded-For` or client-provided values.

The homepage is dynamic and private no-store. It does not run browser probes, read navigator properties for intelligence, fingerprint, write analytics, call `/api/consent` or call `/api/collect`.

Hosting infrastructure necessarily processes request metadata to serve the page. This is separate from application-level Smartlink analytics.

## 3. Public short-link data

A public shortener submission stores:

- Validated destination URL.
- Public slug and generated lowercase canonical slug.
- `source='public_shortener'`.
- Internal sequence number and internal name `Link N`.
- Custom-alias indicator.
- Active/inactive status.
- Created/updated timestamps and link revision.
- Fallback URL equal to the destination for schema compatibility; public decline logic explicitly selects the destination.

The internal name and sequence number are administrative metadata. They are not returned by the public creation API, included in the public interstitial, or placed in social metadata.

The server does not fetch submitted destinations or import destination titles, descriptions, images or favicons.

## 4. Availability and abuse controls

Availability checks return only `valid` and `available` booleans. They do not reveal destination, owner, creation time, report history or existing alias lists.

Public creation, availability and abuse-report endpoints use rate-limit buckets whose keys are HMACed with `RATE_LIMIT_SECRET`. The raw IP is not stored in those rate-limit buckets. When trusted Vercel IP metadata is unavailable, the application uses the existing unknown-IP bucket.

An abuse report may store:

- Smartlink ID and slug snapshot.
- A selected reason: spam, malware, phishing, impersonation or other.
- Optional report text up to 500 characters.
- An optional HMAC of trusted reporter IP metadata.
- Status, timestamps and expiry.

The report table does not store raw reporter IP, User-Agent, fingerprint or browser/device observations. Reports expire according to the configured retention period and are removed by the retention job.

## 5. Consent journey

### Before choice

- No browser fingerprinting.
- No navigator or hardware probing.
- No WebGL or WebGPU probing.
- No storage capability probing.
- No IP enrichment.
- No visit-intelligence row.
- The destination host and full destination URL are displayed to the visitor.

### Accept

After valid affirmative consent, the existing 2.2.0 collection workflow may process the documented 2.2.0 signal catalog. The server validates the signed grant, current settings revision, link revision and one-use state before saving an accepted visit.

Fingerprint v1 remains the production duplicate decision. Fingerprint v2 remains shadow-only. Trust remains versioned and explainable and cannot deny navigation or change a destination.

### Decline

The application writes only the minimal existing consent-accounting row: Smartlink, time, decision and expiry. No IP, User-Agent, device attribute, fingerprint, trust score, advanced observation, Vercel metadata or third-party intelligence is stored.

- Public shortener link: redirect to its destination.
- Administrator-created link: redirect to its configured fallback.

The hosting provider still processes request metadata necessary to serve the interstitial and redirect.

## 6. Consented signal catalog retained from 2.2.0

The following fields may be collected only after Accept and only where supported:

| Group                       | Signal categories                                                                                                                        |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Request                     | IP address from trusted Vercel request metadata; full User-Agent; Accept, Accept-Language and supplied Client Hints                      |
| Browser                     | Parsed browser, browser version, engine, application/in-app browser                                                                      |
| Operating system and device | OS family/version, device category, manufacturer, brand, family, model, approximate memory and logical CPU values                        |
| Client Hints                | Browser brands and versions, platform and version, mobile indicator, model, architecture, bitness and full version when supported        |
| Display                     | Screen and available-screen dimensions, viewport, pixel ratio, orientation, color/pixel depth, gamut and dynamic-range summaries         |
| Locale                      | Language, ordered language preferences, resolved locale and time zone                                                                    |
| Input                       | Pointer, hover, coarse/fine pointer and touch capability                                                                                 |
| Storage                     | Cookie, localStorage, IndexedDB and Storage API availability; coarse quota estimate where supported; no unrelated stored content is read |
| Graphics                    | WebGL availability/version, minimized limits and privacy-reduced renderer when exposed; WebGPU and adapter availability                  |
| Network                     | Coarse effective type, downlink and RTT values, Save-Data; no speed test or generated traffic                                            |
| Privacy flags               | Global Privacy Control and Do Not Track, post-consent only, no trust penalty                                                             |
| Vercel metadata             | JA3/JA4 digest and country, region, time-zone headers only when genuinely present                                                        |

No latitude, longitude, postal code, city-level enrichment, ASN/ISP classification, VPN/proxy/Tor lookup or paid IP-intelligence service is used. Missing headers remain null.

## 7. Fingerprints and trust

- Fingerprint v1 remains the production duplicate comparison.
- Fingerprint v2 is a versioned server-side HMAC comparison in shadow mode only.
- Fingerprint v2 excludes IP, raw User-Agent, viewport, network values, JA3/JA4, timestamps and session data.
- A fingerprint match is a probabilistic candidate, not proof of a physical device.
- Trust scoring is server-side and versioned.
- Missing signals and unsupported APIs are neutral.
- GPC/DNT, privacy-focused browsers and unavailable APIs are not abuse proof.
- Scores do not deny consent, block navigation or change destinations.

## 8. Methods explicitly not used

No accessibility-preference signals, canvas image fingerprinting, audio fingerprinting, font enumeration, plugin enumeration, battery status, precise GPS, media-device enumeration, WebRTC IP probing, motion/orientation sensors, installed-app detection, contacts, clipboard, permission probing, keystroke/behavioral tracking, hidden pixels or cross-site tracking.

BotID is omitted. This release does not depend on an unverified claim that its client injection is guaranteed to occur only after Accept.

## 9. Retention and deletion

- Accepted visit records use the existing configured retention, default 90 days.
- Declined rows retain only minimal consent accounting and expire under the same setting.
- Public abuse reports expire according to the current configured retention period.
- Rate-limit buckets and admin audit events use their existing expiry controls.
- Deleting a Smartlink cascades its visit and abuse-report rows.
- The scheduled retention route removes expired abuse reports in addition to the existing expiring tables.

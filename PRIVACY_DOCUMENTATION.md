# Privacy and consent — 3.0.1

A Smartlink displays three explicit choices: **Open in app**, **Open in browser**, and **Cancel**. The three-second countdown automatically navigates without consenting to or performing optional collection. Manual app launch remains a real visitor-activated link. The notice shows the detected app name, content type and canonical HTTPS destination, not internal URI schemes, intent URLs or package identifiers.

No browser observations are read and no consent/collection request is sent while the countdown runs. Cancel or close before completion stops opening and collection. Automatic navigation creates no visit record or visitor cookie. When collection is enabled, supported browser observations are read and sent only after the visitor explicitly chooses Open in app or Open in browser. When collection is disabled, the links still work and no browser/visit data is collected.

If JavaScript is disabled, a static canonical HTTPS browser link and Cancel link remain available. There is no meta-refresh or automatic no-script redirect, and the no-script choice does not create a visit record.

Short-link expansion is HTTPS-only and limited to recognized short hosts. Each redirect hop is checked for credentials, loops, private/loopback/link-local/metadata destinations and public DNS results; requests use pinned public DNS addresses and a strict hop/time limit. If expansion fails, the original canonical HTTPS URL is retained with an honest notice. Unknown links remain plain HTTPS links.

Android intent routes are constructed only from the code allowlist and always include the canonical HTTPS browser fallback. iOS uses the canonical HTTPS Universal Link first. No custom iOS scheme fallback is enabled until verified. The WhatsApp feature is a **WhatsApp share link**, not an in-app-browser detector or controller.

No new analytics, tracking, API credentials or secrets were added in 3.0.1. The TechAPI device-research source remains disabled by default.

---

## Historical 2.7.0–2.9.0 privacy and signal notes (superseded where they conflict with 3.0.1 above)

# Privacy and signal catalog — 2.7.0

## Visitor notice and timing

A short link shows a three-second notice/countdown, a Cancel / Go back control and a Privacy Policy link. For an allowlisted app URI, Android intent or explicitly templated HTTPS app link, the notice names the app/handler and displays the exact destination. When the countdown completes, the configured collection flow runs and the signed HTTPS landing automatically attempts to open the app; retry and an HTTPS website-fallback button remain available if launch is blocked.

No browser observations are read during the countdown. Only after it completes does the browser obtain a short-lived signed grant and read/send the observation payload with same-origin `fetch` keepalive. Navigation follows the collection response and app targets then auto-launch from a signed, single-use landing. The local collection wait is capped at 1,500 ms and the combined grant/collection submission at 2,500 ms. A timeout falls back to server-only request recording; the one-use marker makes full/server-only insertion mutually exclusive for an opening.

Cancel / Go back and closing the tab before countdown completion are local-only. They send no consent/collection request, read no browser observations, set no visitor cookie, increment no notice counter and create no visit/cancellation row. A tab close after countdown completion may occur after a collection request has been transmitted; the no-collection guarantee applies to cancellation/close before the countdown completes.

## Full-browser observation fields sent after countdown

The existing 2.2.0/2.3.x collector remains the source of client observations. All fields are optional and feature-detected. Missing/blocked values remain unavailable.

- User-Agent, parsed browser/engine/OS/device information and Client Hints (brands, full versions, platform, platform version, mobile, model, architecture, bitness and form factors where exposed).
- Navigator platform/vendor/language/languages, approximate hardware concurrency and device memory where supported, touch points, cookie-enabled and online state.
- Screen and available-screen dimensions, viewport and visual viewport dimensions/scale, device pixel ratio, color/pixel depth, orientation and minimized display capability summaries.
- Pointer, hover, coarse/fine and touch capability.
- Preferred language, resolved locale, time zone and UTC offset.
- Coarse localStorage, IndexedDB and Storage API availability; no storage contents are read or enumerated.
- Coarse Network Information API effective type, downlink and RTT buckets and Save-Data flag; no speed test.
- Minimized WebGL availability/version/limits and privacy-reduced renderer/vendor where available; WebGPU availability/adapter summary where supported.
- Global Privacy Control and Do Not Track flags, without trust penalty.

No accessibility preferences are collected. Rejected methods remain excluded: canvas image fingerprinting, audio fingerprinting, font/plugin enumeration, battery status, precise geolocation, contacts, clipboard, media-device enumeration/IDs, WebRTC IP probing, motion/orientation sensor collection, installed-app detection, unrelated permission probing, behavioral tracking, hidden pixels and cross-site tracking. BotID is omitted because no separately verified post-countdown integration is included.

## Server-observable request metadata

For full-browser records, the server stores the trusted Vercel client IP when present, full request User-Agent, original referrer carried in the signed opening, Accept-Language, available Client Hints request headers, and Vercel country/region/time-zone plus JA3/JA4 digest headers only when genuinely supplied. Missing values are null/absent, never inferred. JA3/JA4 are TLS-stack context, not fingerprint inputs or device identity. No paid IP provider, ASN/ISP/VPN/Tor lookup, latitude/longitude or postal-code enrichment is used.

## First-party visitor cookie

A random first-party visitor cookie is issued only after the three-second notice completes and the accepted-consent response is returned. It is HttpOnly, SameSite=Lax, Secure on HTTPS, Path=/ and Max-Age 90 days. The notice response and proxy do not set the cookie. The raw value is never stored in PostgreSQL. The server stores a domain-separated HMAC using `SESSION_SECRET` in `visitor_cookie_hash`; it groups repeat clicks from the same browser profile in Admin Devices. This is a probabilistic browser grouping key, not proof of a unique physical device. Clearing cookies, private browsing, browser profiles or cookie restrictions can split groups. Pre-countdown cancel/close creates no cookie or cookie hash.

## JavaScript-disabled fallback

If JavaScript is disabled, a three-second meta refresh continues after the notice. The server records a `server_only` row with trusted IP when available, request User-Agent, server-parsed UA/Client Hints, original referrer when available, Accept-Language and available Vercel metadata. A visitor-cookie hash is included only if the visitor already has a cookie from an earlier accepted visit. It does not contain browser-only observations, screen/viewport values, navigator-only values, WebGL/WebGPU probes, Fingerprint v1/v2 or a trust score. The server then redirects to the signed app landing for app targets or the validated web destination. Admin labels these rows `Server-only (JavaScript disabled)` and shows deep fields as unavailable.

## Retention and use

Full-browser and server-only visit rows follow the configured retention period (90 days by default). Legacy/direct decline rows, if present, follow the same retention period. The visitor cookie lifetime is 90 days. The admin console can review, export and delete retained visit rows. Exports omit raw visitor-cookie hashes and Fingerprint v2 HMAC material; available coarse Vercel geo and JA3/JA4 digests are retained as server metadata; the derived group key is supplied for navigation. Data is used for Smartlink visit analysis, duplicate-candidate review and abuse prevention. Data is not sold. Privacy/deletion contact: **karn.sudipto@gmail.com**. Abuse reports remain available through the public report endpoint and admin review flow.

## Historical 2.4.0 Stage A additions (superseded by the 2.7.0 notice model)

> The following section records the earlier 2.4.0 implementation. Its notice-page cookie, during-countdown observation and explicit-cancellation details are historical; the current 2.7.0 behavior is described in the sections above.
> The Link Tools added in 2.4.0 candidate process inputs locally in the visitor's browser. The batch URL creation API is administrator-only and records links using the existing Smartlink model. QR design/event and security tables are schema additions; they do not by themselves initiate new visitor tracking. The existing 3-second notice and collection behavior remains unchanged.

## 2.4.0 Stage A lifecycle accounting

Stage A adds aggregate Smartlink counters: notice-page openings, completed visits and explicit cancellations. These are operational link counters, not additional device-intelligence signals. A notice opening increments only the link-level aggregate counter. The existing browser collector remains local-only during the three-second countdown; its payload is sent only after the countdown completes and navigation proceeds. An explicit Cancel / Go back decision stores only the existing minimal cancellation row plus the aggregate cancellation counter. Closing the tab sends no request, creates no intelligence record and is not represented as an explicit cancellation.

A password-protected link stores only a salted scrypt password hash. Passwords are not logged or included in lifecycle event details. The password-gate cookie is short-lived, HttpOnly and bound to the link revision. Folder names, tags and private notes are administrator-managed metadata and are not shown to public visitors. Lifecycle event details avoid visitor IP, User-Agent, fingerprint or other personal visit data.

The 2.3.2 migration backfill counts only existing recorded `accepted`, `server_only` and `declined` decisions. It does not infer passive tab closures or missing historical notice openings.

## QR aggregate attribution (2.4.0)

Dynamic QR images include the short URL plus a `qr=1` source marker. The marker is carried through the same three-second notice flow; aggregate `completed_visit` QR events are written only after successful collection or the server-only three-second fallback. Cancelling the notice does not record a QR completed visit. This marker is a user-agent-provided source label and can be manually added; it is not proof of a physical QR scan. QR analytics store no additional device payload.

Public QR export buttons record a rate-limited aggregate download event (link, format and timestamp only). The event endpoint does not create a visit record, inspect device properties or transmit QR payload contents.

## 2.5.0 Stage 1 device catalog boundary

- Deep UA parsing and automatic catalog creation run only after the visitor completes the unchanged three-second notice and accepted collection succeeds.
- The catalog row is created only when an exact model-code token is present in the User-Agent. A Client-Hints-only model candidate is retained only in the accepted visit's deep signal object and does not create a model catalog entry.
- Declined and server-only rows must have `deep_ua_signals = {}`. Migration 0011 enforces this constraint.
- The catalog stores device-model attributes, field-level source/evidence metadata and completeness; it does not store a raw User-Agent, IP address, raw cookie or raw fingerprint hash.
- Same-device capture bindings reference an accepted retained click row and its Fingerprint v1 hash. The binding row cascades when that click row is deleted by retention or owner deletion. No raw fingerprint hash is copied into the catalog.
- The catalog specification record may remain after an individual capture binding expires because it contains device-model metadata, not an individual visitor record. Review backup and export retention separately.
- External source URLs remain null for visitor-derived values. No external source is fabricated.
- Browser-reported CPU concurrency, device-memory and GPU strings are candidate evidence. Screen dimensions multiplied by DPR and DPR × 160 logical DPI are derived estimates. Unknown PPI, chipset, storage, release date, codename, sales regions and Android support ranges remain empty.

## 2.7.0 owner-rule update — notice, cancellation and app launch

- The public notice displays the app/handler name and exact destination for allowlisted app URI/intent and explicitly templated HTTPS app links.
- After the same three-second notice completes, the signed HTTPS landing attempts the allowlisted app destination automatically. A retry action and HTTPS website fallback remain available if launch is blocked.
- A pre-countdown Cancel / Go back or passive close is local-only. It sends no consent/collection request, reads no browser observations, sets no visitor cookie, increments no notice counter and creates no visit/cancellation row.
- Browser observations are read only after the countdown completes. The visitor cookie is issued only after accepted consent. Fresh no-script/server-only visitors do not receive a visitor cookie; a server-only row may include one only if it already existed from an earlier accepted visit.
- The aggregate `notice_openings` counter now increments after countdown completion (accepted or server-only), not on notice-page load. `max_visits` therefore caps completed countdowns; `max_completed_visits` continues to cap recorded completed visits.

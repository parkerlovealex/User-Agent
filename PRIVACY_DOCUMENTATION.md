# Privacy and signal catalog — 2.3.2

## Visitor notice and timing

A short link shows a two-line notice, the destination host, a three-second countdown/progress indicator, a Cancel / Go back button and a Privacy Policy link. The notice says that device and visit data are collected when the link opens and that cancelling or closing before the countdown ends avoids sending the browser payload.

During the countdown, the existing collector reads supported browser observations locally in the active tab. No device-observation payload is transmitted during the countdown. When the countdown completes, the browser obtains a short-lived signed grant and sends the observation payload with same-origin `fetch` keepalive. Navigation follows the collection response. The local collection wait is capped at 1,500 ms and the combined grant/collection submission at 2,500 ms. A timeout falls back to server-only request recording; the one-use marker makes full/server-only insertion mutually exclusive for an opening.

Cancel discards the local payload and sends only a minimal cancellation decision. The database CHECK keeps the resulting row free of IP, User-Agent, visitor cookie hash, request metadata, device fields, fingerprint, trust score and advanced observations. Closing the tab or using browser Back before countdown completion sends no request and creates no visit row. A tab close after countdown completion may occur after a collection request has been transmitted; the guarantee applies to closing before the countdown completes.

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

The short-link notice response sets a random first-party cookie. It is HttpOnly, SameSite=Lax, Secure on HTTPS, Path=/ and Max-Age 90 days. The proxy sets the cookie for syntactically valid short-link paths; an unknown slug may also receive it but creates no visit record. The raw value is never stored in PostgreSQL. The server stores a domain-separated HMAC using `SESSION_SECRET` in `visitor_cookie_hash`; it groups repeat clicks from the same browser profile in Admin Devices. This is a probabilistic browser grouping key, not proof of a unique physical device. Clearing cookies, private browsing, browser profiles or cookie restrictions can split groups. Cancelled visits never store the cookie hash. The cookie remains in the browser even after a cancellation, but is not associated with the cancellation row.

## JavaScript-disabled fallback

If JavaScript is disabled, or client collection cannot finish within its deadline, a three-second fallback opens the validated destination or administrator fallback. The server records a `server_only` row with trusted IP when available, request User-Agent, server-parsed UA/Client Hints, original referrer when available, Accept-Language, available Vercel metadata and HMACed visitor cookie. It does not contain browser-only observations, screen/viewport values, navigator-only values, WebGL/WebGPU probes, Fingerprint v1/v2 or a trust score. Admin labels these rows `Server-only (JavaScript disabled)` and shows the deep fields as unavailable.

## Retention and use

Full-browser, cancelled and server-only visit rows follow the configured retention period (90 days by default). The visitor cookie lifetime is 90 days. The admin console can review, export and delete retained visit rows. Exports omit raw visitor-cookie hashes and Fingerprint v2 HMAC material; available coarse Vercel geo and JA3/JA4 digests are retained as server metadata; the derived group key is supplied for navigation. Data is used for Smartlink visit analysis, duplicate-candidate review and abuse prevention. Data is not sold. Privacy/deletion contact: **karn.sudipto@gmail.com**. Abuse reports remain available through the public report endpoint and admin review flow.


## 2.4.0 Stage A additions
The Link Tools added in 2.4.0 candidate process inputs locally in the visitor's browser. The batch URL creation API is administrator-only and records links using the existing Smartlink model. QR design/event and security tables are schema additions; they do not by themselves initiate new visitor tracking. The existing 3-second notice and collection behavior remains unchanged.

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

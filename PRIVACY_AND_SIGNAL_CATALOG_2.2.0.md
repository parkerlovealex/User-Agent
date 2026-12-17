# Privacy and signal catalog — 2.2.0

## Collection boundary

The collector runs only after a visitor selects **Accept** and the server issues a valid, one-use consent grant. The consent page itself does not execute the collector. A declined visitor is not sent to `/api/collect`; the existing minimal consent-accounting row is retained for the Smartlink, timestamp, decision and expiry only. The database constraint prevents declined rows from storing visitor identifiers, device fields, trust evidence, advanced observations or Vercel metadata.

The hosting provider necessarily processes connection metadata to serve HTTP requests. That infrastructure processing is separate from application-level Smartlink intelligence storage.

The default retention period remains 90 days. Existing settings and visit expiry values are preserved. The administrator can delete accepted visit/device records through the existing console.

## Existing 2.1.0 observations retained

| Signal                        | Source                                                                                | Purpose and handling                                                                                                                                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Client and request User-Agent | Browser observation and request header                                                | Parsed browser, application, OS and device information; full value is retained only on accepted visits.                                                                                                    |
| Client Hints                  | Browser `userAgentData` and request `Sec-CH-UA*` headers                              | Brand/version, platform/version, mobile, model, architecture, bitness and form factors where supplied. High-entropy hints are requested only after Accept. Unsupported browsers return unavailable values. |
| IP address                    | Trusted Vercel `x-vercel-forwarded-for` only                                          | Network context and existing IP-volume control. No ordinary `X-Forwarded-For` or client JSON value is trusted. Non-Vercel environments store null.                                                         |
| Hardware                      | `navigator.hardwareConcurrency`, `navigator.deviceMemory`, `navigator.maxTouchPoints` | Approximate browser-reported CPU, memory bucket and touch capability; not verified hardware specifications.                                                                                                |
| Display                       | `screen`, `window`, device pixel ratio and orientation                                | Contextual display evidence. These volatile values are not in Fingerprint v2.                                                                                                                              |
| Locale                        | `navigator.language`, `Intl` time zone and UTC offset                                 | Locale consistency evidence; time zone is not treated as geographic location.                                                                                                                              |
| WebGL renderer                | WebGL context and the debug renderer extension where exposed                          | Existing minimized renderer observation. A canvas element is only used to host the WebGL context; no image is drawn, no pixels are read and no canvas hash is calculated.                                  |
| Existing trust inputs         | Accepted observations, request headers and retained v1/IP visit counts                | Server-side trust/risk assessment. Missing APIs are neutral.                                                                                                                                               |

## 2.2.0 browser observations

All observations in this table are read only after Accept and are feature-detected. Unsupported or blocked APIs remain null/unavailable.

| Signal                    | Source                                                                     | Stored representation                                                                                                                |
| ------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Navigator vendor          | `navigator.vendor`                                                         | Bounded text, maximum 120 characters.                                                                                                |
| Language preferences      | `navigator.languages`                                                      | Up to eight valid language tags, preserving browser order.                                                                           |
| Resolved locale           | `Intl.DateTimeFormat().resolvedOptions().locale`                           | Bounded locale text.                                                                                                                 |
| Cookie-enabled state      | `navigator.cookieEnabled`                                                  | Boolean or null. No cookie contents are read.                                                                                        |
| Online state              | `navigator.onLine`                                                         | Coarse boolean or null.                                                                                                              |
| Pixel depth               | `screen.pixelDepth`                                                        | Integer 1–256 or null.                                                                                                               |
| Orientation angle         | `screen.orientation.angle`                                                 | Integer 0–359 or null.                                                                                                               |
| Visual viewport           | `window.visualViewport`                                                    | Width, height and scale; dimensions may be fractional. Not used in fingerprints.                                                     |
| Display color gamut       | `matchMedia` for `rec2020`, `p3` and `srgb`                                | One coarse category or null.                                                                                                         |
| Dynamic range             | `matchMedia('(dynamic-range: high)')`                                      | `high`, `standard` or null.                                                                                                          |
| Pointer and hover         | `matchMedia('(pointer: coarse)')`, `'(pointer: fine)'`, `'(hover: hover)'` | Boolean values or null. These are technical input capabilities, not accessibility or personal attributes.                            |
| localStorage availability | Access to the `window.localStorage` handle after Accept                    | Boolean or null. No storage contents are read, enumerated or written.                                                                |
| IndexedDB availability    | Presence of the browser API                                                | Boolean or null. No database is opened and no records are read.                                                                      |
| Storage API availability  | Presence of `navigator.storage.estimate`                                   | Boolean or null. No quota estimate is requested.                                                                                     |
| Network Information API   | `navigator.connection` and vendor-prefixed equivalents                     | Effective type (`slow-2g`, `2g`, `3g`, `4g`), downlink bucket, RTT bucket and Save-Data. No speed test or generated network traffic. |
| WebGL                     | WebGL context                                                              | Availability, WebGL 1/2, maximum texture-size bucket and maximum vertex-attribute bucket. No image rendering/readback.               |
| WebGPU                    | `navigator.gpu.requestAdapter()`                                           | API and adapter availability only. Adapter identifiers, features and detailed limits are not collected.                              |
| Global Privacy Control    | `navigator.globalPrivacyControl` where exposed                             | Boolean or null, post-Accept only. No trust-score penalty.                                                                           |
| Do Not Track              | `navigator.doNotTrack` or `window.doNotTrack` where exposed                | Boolean or null, post-Accept only. No trust-score penalty.                                                                           |

No reduced-motion, forced-colors, contrast, preferred color-scheme or other accessibility-preference signals are collected.

## Vercel request metadata

The server reads these headers only when `process.env.VERCEL === "1"`:

| Header                       | Stored field                 | Validation                                     |
| ---------------------------- | ---------------------------- | ---------------------------------------------- |
| `x-vercel-ja3-digest`        | `vercel_metadata.ja3Digest`  | Bounded digest characters, maximum 128.        |
| `x-vercel-ja4-digest`        | `vercel_metadata.ja4Digest`  | Bounded digest characters, maximum 128.        |
| `x-vercel-ip-country`        | `vercel_metadata.ipCountry`  | Two-letter country code, normalized uppercase. |
| `x-vercel-ip-country-region` | `vercel_metadata.ipRegion`   | Bounded region code/text.                      |
| `x-vercel-ip-timezone`       | `vercel_metadata.ipTimezone` | Bounded IANA-style time-zone text.             |

A missing or invalid header is stored as null. City, latitude, longitude, postal code, ASN, ISP, VPN/proxy/Tor classification and external IP reputation are not requested or stored. JA3/JA4 are TLS-stack context for trust review only; they are never Fingerprint v1/v2 inputs and are excluded from exports.

No external IP-intelligence provider is configured or called. The existing `IP_ENRICHMENT_ENABLED` environment variable is not used by 2.2.0.

## Fingerprint v2 allowlist

Fingerprint v2 is a server-side HMAC-SHA-256 in shadow mode. The normalized object contains these keys in fixed order:

- OS family.
- Browser-exposed device model, when available.
- Architecture and bitness.
- CPU bucket and memory bucket.
- Touch bucket.
- Normalized WebGL renderer family.
- Primary language.
- Time zone.
- Normalized platform family.

Every key is present. Missing values are explicit JSON nulls. The hash is created only when at least three signal groups are available and at least one device-specific group (model, CPU, memory or renderer) is available. The stored coverage count is the number of non-null groups (maximum nine); it is not a probability or confidence percentage.

Fingerprint v2 excludes IP, raw User-Agent, screen and viewport values, display changes, network values, JA3/JA4, timestamps, session identifiers and transient request metadata. No unordered arrays are included in the hash. The hash is HMAC-protected with the server-side session secret and is not returned in admin record responses or exports.

Fingerprint v1 remains unchanged and remains the production duplicate decision. A v2 candidate is a probabilistic comparison signal, not proof of a physical device. V2 candidate status never changes `duplicate_device`, trust score or navigation.

## Trust score

New accepted visits use server-side rule version `trust-v2.0`. The score stores a 0–100 value, risk level, version, evidence categories, positive/negative reasons and explanation. Categories are:

- `device_consistency`
- `network_context`
- `abuse_indicators`

Missing observations and unsupported APIs are neutral. GPC/DNT, software rendering, VPN use (not classified by this release) and privacy-focused browser choices are not abuse evidence. JA3/JA4 and coarse geo are network context only; they do not identify a device. The score does not deny consent, block navigation or change the destination. Historical 2.1.0 scores are labelled `trust-v1-legacy` and are not recalculated.

## Deliberately excluded methods

No canvas image or audio fingerprinting, installed-font or plugin enumeration, battery collection, precise geolocation, contacts, clipboard, media-device enumeration or IDs, WebRTC private-IP probing, motion/orientation sensor collection, installed-app detection, permission probing, keystroke/behavioral tracking, hidden tracking pixels or cross-site tracking.

BotID is omitted. Its client-side injection lifecycle could not be verified to guarantee execution only after Accept and never on the consent or decline path.

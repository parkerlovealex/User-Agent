# Security notes — CPA Smartlink Device Intelligence 2.3.0

## 1. Security posture

2.3.0 extends the audited 2.2.0 security model. Public short-link creation is intentionally anonymous, so the public endpoints use strict input validation, same-origin write checks, bounded request bodies, hashed-IP rate limits and database uniqueness. Public links are not a separate analytics system.

## 2. Public URL creation

- Only HTTP and HTTPS URLs are accepted.
- URLs containing usernames or passwords are rejected.
- Malformed hosts, control characters, whitespace and overlong URLs are rejected by the shared destination validator.
- Localhost, `.localhost`, `.local`, `.internal`, known metadata hostnames, loopback IP literals, private IPv4 ranges, link-local IPv4/IPv6, unique-local IPv6 and multicast/reserved IPv4 destinations are rejected.
- No server-side request is made to a submitted destination. The service does not fetch page content, follow redirects, import metadata or perform destination previews.
- DNS names are not resolved during validation. The application avoids server-side fetching, so it does not create a server-side request-forgery fetch surface. A public DNS name that later resolves to a private address is not dynamically screened by this release; the human interstitial always displays the destination before navigation.
- Administrators editing a public short URL must pass the same public destination validation.

## 3. Slugs and routing

- Automatic codes are exactly four characters and require one uppercase letter, one lowercase letter and one digit.
- The generator uses Node's cryptographic `randomInt`, not `Math.random`.
- The approved alphabet is `34679CdfHjKmnPrUvWxY`.
- The theoretical automatic-code capacity is 67,200 before existing codes are deducted.
- Custom aliases are 4–7 characters from the same whitelist.
- Reserved paths are checked case-insensitively.
- PostgreSQL stores a generated lowercase canonical slug and enforces a unique index across both link sources.
- Creation rechecks availability in the insert operation; a concurrent collision returns conflict rather than substituting a different alias.
- New public short URLs use `/{slug}`. Legacy `/s/{slug}` routes remain.
- Existing static application routes have precedence over the dynamic root slug route and are also listed as reserved names.

## 4. Rate limiting and privacy

- Public creation is limited to 25 requests per 15 minutes per keyed bucket; availability is limited to 45 requests per minute; abuse reports are limited to 10 per hour.
- The limits use existing PostgreSQL rate-limit buckets.
- Bucket keys are HMACed using `RATE_LIMIT_SECRET`; raw IP addresses are not stored in those keys.
- Only the trusted Vercel client-IP header is considered for IP-specific buckets. Missing trusted metadata uses the unknown-IP bucket.
- Availability responses reveal only validity and availability booleans.
- Public creation responses reveal only the public slug and canonical short URL, never internal link name or sequence number.
- Abuse reports store no raw IP or User-Agent. An optional HMAC of trusted IP metadata may be retained with the report.
- The homepage does not persist its displayed User-Agent or IP and does not run device probes.

## 5. Consent and navigation

- Device collection begins only after valid affirmative consent.
- Decline writes minimal link/time/decision accounting only.
- Public shortener decline continues to the destination.
- Administrator-created links continue to their configured fallback.
- The consent page displays the destination host and full URL before the choice.
- Trust scores never deny navigation or change the destination.
- Fingerprint v1 remains the production duplicate decision; v2 remains shadow-only.
- BotID is omitted because after-Accept-only injection could not be verified.
- No crawler-specific cloaking, scanner evasion, fake preview or countdown is implemented.

## 6. Abuse review and administrative actions

- Public report submissions require same-origin requests, bounded JSON and a rate limit.
- Report reason is enumerated; optional details are limited to 500 characters and reject control characters.
- Reports are visible only in the authenticated admin console.
- Review, dismissal and emergency disable actions require the existing admin session and same-origin write check.
- Disabling a reported link increments its link revision, invalidating pending openings.
- Report actions are written to the existing admin audit table.
- Expired reports are removed by the scheduled retention route.

## 7. Database and migration

Migration `0007_public_shortener.sql` is forward-only. It adds source and canonical-slug constraints, a non-reusing sequence, abuse-report storage and audit metadata. It increments the collection settings revision to invalidate openings issued under the prior notice and route behavior.

Migrations `0001–0006` are unchanged. The migration source and test fixture were reviewed, but PostgreSQL execution was NOT VERIFIED in this environment.

## 8. Security checks NOT VERIFIED

The following require Muse's isolated test environment:

- Fresh PostgreSQL install through migration 0007.
- Populated 2.2.0 upgrade through migration 0007.
- Concurrent slug creation and rate-limit behavior.
- Abuse-report creation, review, expiry and disable transaction.
- Real Vercel IP/geo/TLS digest headers.
- Full build, lint, typecheck, Prettier and Stylelint.
- Browser and in-app-browser workflows.
- Physical device and deployment-header verification.

No production database, deployment, DNS, repository or external provider was accessed or modified.

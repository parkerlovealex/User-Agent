# Security notes — 2.3.2

## Opening token and delayed payload

- The opening token is signed with `SESSION_SECRET`, contains link ID, click reference, settings revision, link revision, issue time and a bounded encoded original referrer. It is short-lived and invalidated by settings/link revision changes.
- The opening token is not a collection grant. The browser obtains a separate 90-second grant only after the three-second notice completes.
- No intelligence payload is sent during the countdown. The local payload stays in tab memory and is discarded on Cancel, close or navigation away before countdown completion.
- Collection uses same-origin POST, `Origin` validation, bounded JSON, `X-Smartlink-Consent`, one-use marker and transactional insert. `fetch` uses keepalive.
- Local observation wait is capped at 1.5 seconds; grant plus payload submission is capped at 2.5 seconds. If the submission times out, `/api/continue?noscript=1` attempts a server-only insert. The same one-use marker is redeemed atomically by full and server-only paths so at most one record is created per opening.

## Cancellation and passive close

- Cancel sends only the signed opening and a cancellation decision. `recordChoice` writes only link/time/status/expiry.
- Migration 0009 adds a CHECK branch requiring cancelled rows to have null IP, UA, cookie hash, request metadata, device fields, fingerprints and trust evidence.
- Closing the tab before countdown completion sends no cancellation beacon, no collection request and no database write. This is by construction, not by a best-effort unload handler.
- A close after the countdown completes may happen after the payload has been transmitted; the no-storage guarantee is scoped to closing before countdown completion.

## Server-only fallback (JavaScript disabled or collection timeout)

- The meta refresh targets a same-origin signed continuation route. The route validates the opening, live link and revisions before inserting a `server_only` record.
- Server-only rows may contain trusted IP, request User-Agent, server-parsed UA/Client Hints, referrer, Accept-Language, available Vercel metadata and HMACed visitor cookie.
- The database CHECK prohibits browser-only screen/navigator values, raw client payload, Fingerprint v1/v2 and trust score on server-only rows.
- Server-only records are visibly distinguished in Records, Devices and dashboards. Missing browser-only evidence is not represented as negative evidence.

## Visitor cookie

- A random UUIDv4 cookie is set by the proxy only for valid-shaped root-domain or legacy short-link paths. It is HttpOnly, SameSite=Lax, Path=/, 90-day Max-Age and Secure in production/HTTPS (with the documented loopback-only test exception).
- Only a domain-separated HMAC of the cookie is stored. Raw cookie values are not persisted or exported. The HMAC is used as a repeat-browser grouping key, not a physical device identifier.
- Cancelled rows cannot store the cookie hash. The cookie can remain in the visitor's browser after cancel, but is not linked to a cancelled database row.

## Database and exports

- Migration 0009 is forward-only. Migrations 0001–0008 remain unchanged.
- `request_metadata` is a JSON object with bounded original referrer, Accept-Language and allowlisted Client Hints request headers.
- `visitor_cookie_hash` is a 64-character HMAC with a partial index. It is not a raw browser identifier.
- The server-only status constraint excludes fingerprint/trust fields. The declined/cancelled branch additionally requires empty request metadata and null visitor cookie hash.
- Admin record responses and exports omit the raw visitor-cookie hash. Fingerprint v2 HMAC material remains omitted. Exports remain sensitive and must be restricted.

## Existing controls retained

- Same-origin writes, CSP nonce, no-store/private visitor responses, rate limits, destination validation, reserved slugs, abuse reports and emergency link disable remain.
- No server-side fetch of user-supplied destinations is introduced.
- Fingerprint v1 remains the production duplicate decision; v2 remains shadow-only.
- Trust scoring remains explanatory and cannot block navigation or change destinations.
- No paid providers, BotID, accessibility-preference signals or rejected fingerprinting techniques are added.

## Operational limitations

The local runtime does not include the project's pinned dependencies or the required Node.js 22.22.2 runtime. Full build, lint, formatting, PostgreSQL and browser tests are marked NOT VERIFIED in `TEST_REPORT_2.3.2.md`. No production, GitHub, Vercel, Neon or DNS operations were performed.


## Audit correction round

The React countdown callback is memoized and invoked from the countdown effect rather than assigned to a ref during render. Observation payload nullability is explicit. Admin record display and CSV serialization convert structured values to safe textual/scalar representations. The consent endpoint narrows `cancel` to the existing `decline` persistence path. No authentication, token, rate-limit, database constraint, collection or redirect security behavior was changed by these type/lint corrections.


## Latest audit corrections

- Expired or invalid JSON consent decisions return HTTP 403 and do not issue a grant. The only expired-token fallback path is the URL-encoded no-JavaScript cancellation form, which resolves only an authentic signed token to the currently active safe fallback; it does not record intelligence or create a consent grant.
- The no-JavaScript meta refresh is emitted in the document head inside `<noscript>` and calls the existing signed server-only continuation endpoint.
- The configured operator notice is rendered as escaped text on the shared opening page.

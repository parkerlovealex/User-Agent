# Security documentation — 2.4.0 candidate

No third-party reputation service or paid provider is configured. The public Link Tools implemented here operate locally in the browser and do not perform server-side fetching. URL expander, redirect inspector, Open Graph fetch, SSL inspection and broken-link checking are not enabled until a hardened SSRF-safe egress implementation and tests are available.

The migration stores security classifications, block/allow domain records, quarantine state, security events and admin MFA/recovery-code metadata. Storage tables do not imply that enforcement or TOTP enrollment is implemented. Do not mark a destination safe based on absent reputation evidence. Existing abuse report flow remains in place.

The 3-second notice collection contract is unchanged. No new homepage fingerprinting or public utility device collection is introduced.

## Stage A link lifecycle security

- Expiration, scheduled activation/deactivation, archive and recycle state are checked on the server before public resolution and again when a visit is committed. An expired/archived/recycled/blocked link cannot fall through to its original destination.
- Total notice-opening and completed-visit caps use conditional database updates. Completed visits and single-use redemption are serialized on the Smartlink row; cancelled openings do not redeem single-use links.
- Link passwords use scrypt with a per-password random salt. The password gate issues a 15-minute HMAC-signed HttpOnly, SameSite=Lax cookie bound to the Smartlink ID and revision. Lifecycle/destination edits increment `link_revision`, invalidating outstanding password-gate and opening tokens.
- Password verification attempts are rate-limited to five per Smartlink/client per 15-minute window. The client IP key uses only the existing trusted request-IP mechanism; arbitrary forwarding headers are not trusted.
- Archive/recycle state is excluded from public resolution. Recycle-bin permanent deletion is a separate action. The legacy explicit Delete API remains a confirmed permanent delete for compatibility.
- Destination history is append-only during ordinary edits and rollback. Rollback writes a new revision; it does not rewrite visit evidence.
- Lifecycle events record expiry, schedule changes, password changes, single-use redemption, state transitions, bulk edits and rollback. No new device/browser signals are collected by Stage A.

## QR source marker

The dynamic QR marker (`?qr=1`) is intended for aggregate source attribution only. It can be manually appended and must not be treated as a security signal, unique scan proof or visitor identity. It does not change the three-second notice or transmit data before completion.

## December 16 owner audit — paused collection, TOTP and disabled-link corrections

### Owner-reported pre-fix result

- `npm run check`: PASS.
- Production build: PASS.
- Playwright: **183 passed / 15 failed**.
- Remaining failures:
  1. Paused collection redirected to the destination instead of the configured declined fallback.
  2. TOTP Security Center database workflow.
  3. Disabled Smartlinks returned HTTP 200 instead of 404, including public/QR browser coverage.

### Corrections

#### 1. Paused collection fallback

- `src/components/smartlink-interstitial.tsx`: when global collection is paused, the interstitial now redirects to `link.fallback_url`, not `link.destination_url`.
- Public-shortener links continue to use their destination as fallback because their stored fallback is the destination. Admin-created links use the configured declined destination.
- Existing database regression checks the paused-collection redirect against the declined fallback.
- The three-second notice is not changed; paused collection still does not show or collect through the notice.

#### 2. TOTP enrollment and disable atomicity

- `src/lib/admin-mfa.ts`: replaced the multi-query transaction sequence with single-statement PostgreSQL CTE workflows.
- Enrollment atomically promotes the currently pending encrypted secret, clears previous recovery hashes, inserts the new ten recovery-code hashes, and writes the `mfa_enabled` audit event.
- Enrollment verifies that exactly ten recovery hashes and one audit event were committed before returning the one-time plaintext recovery codes.
- A superseded pending secret cannot be enabled because the update is guarded by the exact pending ciphertext read and verified.
- Disable atomically clears both secret fields and enabled state, removes all recovery codes, and writes the `mfa_disabled` audit event.
- Existing TOTP/recovery-code integration assertions are retained; the test now also asserts the durable disable audit record.
- The exact failing SQLSTATE/HTTP body from the 183/15 owner run was not supplied, so this environment cannot claim to have reproduced that specific failure. The replacement removes the fragile multi-statement completion path.

#### 3. Disabled Smartlink enforcement

- `updateAbuseReport()` now locks the report and linked Smartlink together, updates the linked Smartlink to `inactive`, and marks the report reviewed only when the disable mutation returns the linked Smartlink.
- The query returns the disabled Smartlink ID and audit count so the disable path is explicitly coupled rather than reporting success based only on the report row.
- Workflow and engine regressions now assert the database status is `inactive` before asserting the public URL returns HTTP 404.
- Public cross-browser QR regression now disables a public short URL and asserts HTTP 404 for both the plain short URL and `?qr=1`.
- `playwright.config.ts` now includes `public-cross-browser.spec.ts` in the browser projects so the test runs in Chromium-family, Firefox, WebKit, Android-emulated and iOS-emulated projects, subject to installed browser availability.

### Verification performed on this candidate

- SQL bind-type audit: PASS — 139 source files, 80 parameterized templates.
- Design token audit: PASS.
- WCAG contrast audit: PASS.
- TypeScript/TSX syntax transpilation: 158 files, zero syntax diagnostics.
- Full semantic `npm run check`, production build and PostgreSQL/Playwright tests were not rerun in this runtime. Node here is 22.16.0 while the package requires >=22.22.2; project dependencies and PostgreSQL are not installed. The owner-reported 183/15 result is the pre-fix result, not a post-fix result.

### Preserved constraints

- Version remains 2.4.0.
- Migration 0010 remains the final migration; no migration 0011.
- Three-second notice source is byte-identical to the previous candidate.
- No production database, GitHub, Vercel, deployment, DNS or paid-service changes.

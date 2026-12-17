# CPA Smartlink 2.4.0 — paused collection, TOTP and disabled-link corrections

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

## Latest owner audit correction — December 16, 2026

### Owner-reported pre-fix result

- Production build: PASS.
- Playwright: **192 passed / 15 failed**.
- `npm run check`: failed because `tests/workflow.spec.ts` did not match Prettier formatting.
- Workflow failure: abuse-report Disable Link showed the report as reviewed, but the linked Smartlink remained `active` instead of becoming `inactive`.

### Abuse-disable mutation correction

- Reworked `updateAbuseReport()` into an ordered, row-locked Neon transaction.
- The transaction first locks the abuse-report and linked Smartlink rows.
- For the `disable` action, it now updates `smartlinks.status='inactive'` in its own transaction statement and increments `link_revision` when transitioning from active.
- Only after that statement succeeds does the following statement mark the report reviewed and write `smartlink_disabled_for_abuse` to the admin audit log.
- The report update is conditional on the Smartlink being inactive, so the report cannot appear reviewed when the disable transition did not persist.
- `review` and `dismiss` actions retain their existing report-status/audit semantics.
- Existing workflow coverage verifies the persisted database status and HTTP 404 for both the canonical public short URL and legacy `/s/[slug]` URL.

### Formatting correction

- Reflowed `tests/workflow.spec.ts` to the repository's configured Prettier layout (`printWidth: 88`), including multiline test declarations, callback indentation, long locator assertions, and request objects.
- The Prettier CLI was not available in this workspace because project `node_modules` are absent; therefore a post-fix `prettier --check` result is not claimed.

### Verification performed on this correction candidate

- Design-token audit: PASS.
- SQL bind-type audit: PASS (139 source files, 83 parameterized templates).
- WCAG contrast audit: PASS.
- TypeScript syntax transpilation: 3 changed TS files, zero syntax diagnostics.
- Full production build and PostgreSQL/Playwright were not rerun in this runtime. The owner-reported 192/15 and build PASS are pre-fix results, not post-fix results.

### Preserved

- Version remains 2.4.0.
- Migration 0010 remains final; no migration 0011.
- Three-second notice source remains byte-identical to the previously delivered candidate.
- No production database, GitHub, Vercel, deployment, DNS, or paid-service changes.

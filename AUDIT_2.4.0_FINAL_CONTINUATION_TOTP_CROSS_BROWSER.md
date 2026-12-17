# CPA Smartlink 2.4.0 — final continuation, TOTP and cross-browser audit

## Owner re-audit baseline

Owner reported the preceding candidate at **check PASS, production build PASS, 176 tests passed / 16 failed**. The remaining named areas were:

1. Continue fallback routing to the declined URL instead of the intended destination `https://destination.example/finished?choice=ok`.
2. TOTP/security database workflow.
3. Edge JavaScript-disabled continuation.
4. WebKit, Android and iOS public homepage + QR coverage.

The 176/16 figures belong to the preceding candidate; they are not a post-fix result.

## Root-cause corrections

### 1. Continue and cancellation were sharing the same fallback meaning

- `/api/continue?...&fallback=1` now means continuation fallback and resolves to the validated `destination_url`, subject to existing expiry and completed-visit-limit destinations.
- `OpeningNotice` uses `cancel=1` only when the explicit Cancel request cannot complete. That route preserves the configured `fallback_url`.
- Successful explicit cancellation still uses `/api/consent` -> `fallbackForLink()` and continues to send the visitor to the configured cancellation fallback.
- The JavaScript-disabled `noscript=1` server-only completion now returns `destination_url`, not the administrator's cancellation URL. Expired and usage-limited destinations still take precedence.
- A Smartlink with collection disabled, or a failed opening-token creation path, proceeds to its validated destination rather than the cancellation URL.
- Regression tests assert: bare continue token is 403; `fallback=1` redirects to the destination; `cancel=1` redirects to the cancellation URL; no-script and failed-client server-only continuation reach the destination; QR no-script continuation also returns the destination.

### 2. TOTP/security database auditability and test-key isolation

- Playwright now provisions an independent `ADMIN_MFA_ENCRYPTION_KEY` for its test servers rather than relying on the ephemeral administrator session secret as the MFA encryption key.
- `finishMfaSetup()` now binds its transaction to the exact pending ciphertext it verified; recovery-code deletion/insertion and the `mfa_enabled` audit event occur only if that same pending secret was atomically promoted. A superseded setup cannot activate stale authenticator material.
- The security database test now rotates the pending setup and rejects the stale code, then inspects pending/enabled MFA ciphertext in PostgreSQL, confirms the plaintext secret is not stored, verifies the pending secret is cleared, checks ten hashed recovery codes, verifies one-time consumption and reuse rejection, checks failed-attempt reset, checks MFA audit events, and confirms disable removes the ciphertext and recovery rows.
- The TOTP test cleanup now wraps all post-enrollment assertions so a failed assertion does not intentionally leave MFA enabled.
- The disposable PostgreSQL migration test verifies the exact `admin_mfa` columns, recovery-code table and required audit actions (`mfa_enabled`, `mfa_disabled`, `session_revoked`, `sessions_revoked`).
- No production MFA secrets or account state were accessed or changed.

### 3. Edge script-disabled path

- The shared destination fixture is registered at browser-context level using a hostname-anchored URL pattern, including for the Edge JavaScript-disabled context.
- The no-script and failed-client workflow now expects the actual destination rather than the cancellation URL. It continues to verify the three-second meta refresh, server-only row, HMAC visitor-cookie grouping and absence of client-only observations.
- No browser timing, notice duration or collection disclosure was shortened.

### 4. WebKit / Android / iOS public homepage and QR coverage

- Added `tests/public-cross-browser.spec.ts`.
- The WebKit, Android (Pixel 7 emulation) and iOS (iPhone 13 emulation) Playwright projects now run two public smoke tests: homepage request-information/shortener rendering, and public shortener QR generation, QR image rendering, public QR event recording and QR-marked destination notice.
- The QR test pauses the visible notice timer in its own test page so it can verify the public notice without triggering an external navigation.
- Test-created public links are removed in `finally`, including when a QR assertion fails after link creation.

## Preserved release boundaries

- Version remains **2.4.0**.
- Migration remains `0010_advanced_link_platform.sql`; no migration 0011 was added.
- Existing migrations 0001–0009 are unchanged.
- The three-second notice, local-only collection during countdown, opt-out behavior, server-only data minimization and QR attribution contract remain unchanged.
- No production, GitHub, Vercel, Neon, DNS, credential, live Smartlink or paid-service changes.

## Verification performed in this authoring runtime

- JavaScript/MJS syntax: **8 files, PASS**.
- TypeScript/TSX syntax transpilation: **160 files, zero syntax diagnostics** (transpile-only; not a semantic typecheck).
- `npm run check:sql-bind-types`: **PASS**, 139 source files / 78 parameterized templates.
- `npm run check:tokens`: **PASS**.
- `npm run check:contrast`: **PASS**, all configured pairs.
- Targeted source assertions for the continuation/cancel separation, no-script destination, TOTP schema coverage and cross-browser project inclusion: performed during packaging.

## Not rerun / not claimed

- Full `npm run check`, ESLint, Prettier, strict project typecheck and Next production build were not run after these changes.
- PostgreSQL 16 migration execution and the security-db TOTP workflow were not run in this runtime.
- The full 176/16 Playwright suite and WebKit/Android/iOS/Edge browser runs were not run after these changes.
- The authoring runtime has Node 22.16.0 (package requires >=22.22.2), no installed project `node_modules`, and no local PostgreSQL service. The owner-reported prior build PASS does not establish a post-fix build result.

**Disposition:** corrected complete 2.4.0 source package delivered for Karn's rerun and audit. No production approval or deployment implied.

# CPA Smartlink 2.4.0 — final three audit corrections

## December 16 owner audit — final three workflow/lifecycle corrections

### Owner-reported baseline

- `npm run check`: PASS.
- Production build: PASS.
- Playwright: **170 passed / 22 failed**.
- Remaining reported issues:
  1. Lifecycle revision history stored the reason in `actor_email` and actor email in `reason`.
  2. Smartlink workflow statistics omitted the `Cancelled 50.0%` rate text.
  3. Continue workflow test expected HTTP 302 from a bare opening token but received HTTP 403.

### Root causes and fixes

#### 1. Lifecycle revision actor/reason positional binding

- `updateLink()` supplied its parameter array as `[... reason, actorEmail]`, but the SQL selected `$6` into `actor_email` and `$7` into `reason`.
- Corrected the SQL to bind `$6::text` as `actor_email` and `$7::varchar(500)` as `reason`.
- Corrected the lifecycle-event audit actor to `$6::text`.
- Added a regression assertion for both `actor_email` and `reason` on the generated revision row.

#### 2. Missing cancellation percentage

- Smartlink cards previously showed the cancelled visit count only.
- Added `Cancelled <percentage>` using cumulative `cancelled_visits / notice_openings`, with retained-record fallback when no opening count exists.
- Preserved the cancelled visit count alongside the percentage. The existing workflow test asserts `Cancelled 50.0%`.

#### 3. Continue workflow 403

- `/api/continue` intentionally rejects a bare opening token with HTTP 403. A redirect requires an explicit `fallback=1` cancellation/fallback request or `noscript=1` no-script continuation.
- The failing test requested the bare URL but expected 302, so it did not exercise the supported fallback path.
- Corrected the test to assert that a bare request is rejected with 403, then request `fallback=1` and assert the expected 302 destination.
- No API bypass was introduced; the three-second notice behavior and fallback policy remain intact.

### Verification performed on this candidate

- Focused source assertions for all three corrections: PASS.
- JavaScript/MJS syntax: 8/8 files PASS.
- TypeScript/TSX syntax transpilation: 159 files, zero syntax diagnostics (not a semantic typecheck).
- `npm run check:sql-bind-types`: PASS (139 source files, 78 parameterized templates).
- `npm run check:tokens`: PASS.
- `npm run check:contrast`: PASS.
- Full `npm run check`, production build and Playwright/PostgreSQL tests were not rerun in this runtime. Node is 22.16.0 while the package requires >=22.22.2, and project dependencies/PostgreSQL test runtime are not installed here. The owner-reported 170/22 result is the previous candidate's result, not a post-fix result.

### Preserved constraints

- Version remains 2.4.0; migration 0010 retained; no migration 0011.
- Three-second opening notice source remains unchanged.
- No production database, deployment, GitHub, Vercel or paid-service changes.

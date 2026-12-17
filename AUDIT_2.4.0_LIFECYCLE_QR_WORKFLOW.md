# 2.4.0 lifecycle, QR and workflow audit follow-up

## Latest owner-reported result — December 16, 2026

- `npm run check`: PASS.
- Production build: PASS.
- Playwright: **150 passed / 42 failed**, improved from **131 passed / 59 failed**.
- Remaining reported issues: lifecycle save returns `503 Could not save lifecycle settings`; QR workflow and browser workflow failures; additional 403/503 responses.
- No new Playwright output, server stderr, API response bodies, or PostgreSQL SQLSTATE/constraint log was supplied or found in the conversation/library artifacts. The exact SQLSTATE is therefore not yet established; it must not be guessed.

## Changes in this candidate

### Lifecycle / PostgreSQL diagnostics

- The lifecycle save route already used a test-only diagnostic hook; the logger now unwraps nested Neon errors, `cause`, `originalError`, and `AggregateError.errors`, retaining PostgreSQL SQLSTATE (`code`), severity, message, detail, hint, constraint, schema/table/column, position, routine, and SQL text when available.
- The local disposable PostgreSQL HTTP transport now logs the **actual PostgreSQL error** before converting it to the Neon-compatible HTTP response. It includes SQLSTATE, constraint metadata, the failing batch query index, and SQL text, but never logs bound parameter values.
- Test transport 403 rejections now log the non-secret connection host/path and expected host/path, making a proxy/auth mismatch distinguishable from a PostgreSQL SQL error.
- Lifecycle and bulk-lifecycle transactions explicitly request `READ COMMITTED` and `readOnly: false`. This makes the intended write transaction contract explicit; it is not represented as the confirmed cause of the reported 503.

### QR workflow

- QR design rendering/validation failures remain HTTP 400.
- QR database lookup/save failures now log SQLSTATE and return HTTP 503 instead of being incorrectly classified as HTTP 400 with a database error message.
- Admin and public QR event endpoints now log database failures.
- QR-attribution failures during successful collection/continuation are logged in test mode but remain non-fatal to the user's completed redirect.

### Collection / browser workflow / 403-503

- Collection, consent, and continuation API catch paths now emit test-only structured diagnostics.
- Additional test-only SQLSTATE diagnostics cover public shortener creation/availability/reporting, password verification, admin settings/reports/export, bulk retry/cancel/failed-row export, device deletion, and the remote-security rate-limit database path.
- Browser workflow tests capture the response body for API 403/5xx responses and log failed API network requests.
- QR workflow and lifecycle API status assertions include response bodies when the expected status differs.
- Existing same-origin protections remain strict. No CSRF bypass or relaxed origin acceptance was added.

### Log markers for the next local rerun

- `[smartlink-test-postgres-error]` — authoritative PostgreSQL `sqlstate`, constraint metadata, failing transaction query index, and SQL text (bound values excluded).
- `[smartlink-test-api-error]` — nested Neon/PostgreSQL error objects and SQLSTATE from route catch paths.
- `[smartlink-test-browser-api-failure]` — browser API 403/5xx status and response body.
- `[smartlink-test-origin-rejected]` — request Origin versus expected origin and Fetch Metadata.
- `[smartlink-test-postgres-transport-rejected]` — test transport 403 reason without exposing connection credentials.

## Verification boundary

- Static syntax and repository checks are run after the patch.
- The latest owner-reported `check PASS` and `build PASS` apply to the prior candidate, not this patched candidate.
- The full Playwright/PostgreSQL suite was not rerun here: this runtime has Node 22.16.0 while the package requires Node >=22.22.2; project dependencies are not installed, PostgreSQL binaries are unavailable, and no test database connection is present.
- Therefore the SQLSTATE instrumentation is ready to capture the exact failing statement on the next supported local audit, but the actual SQLSTATE and final lifecycle/QR/workflow pass count remain unverified. No database schema change or speculative SQL constraint alteration was made.

## Preserved constraints

- Version remains 2.4.0; migration 0010 is retained and no migration 0011 is added.
- The three-second notice behavior and its privacy/consent sequence are unchanged.
- No production database, deployment, GitHub, Vercel, or paid-service changes.

## PostgreSQL parameter-type audit correction — December 16, 2026

### Owner-reported audit baseline

- Owner reported `npm run check`: PASS and production build: PASS on the prior candidate.
- Playwright: **130 passed / 62 failed**.
- Root cause supplied by owner: PostgreSQL SQLSTATE `42P08` (`inconsistent types deduced for parameter`) in folder creation:
  `INSERT INTO smartlink_folders(name,created_by) SELECT $1,$2 WHERE $1::text IS NOT NULL ...`
  The same bind was constrained to `text` by the predicate and to `varchar` by the target `name` column.

### Root-cause fixes

1. **Lifecycle folder creation:** both the single-link lifecycle save and bulk lifecycle folder-creation statements now use `SELECT $1::varchar,$2::text` and `WHERE $1::varchar IS NOT NULL`.
2. **Folder lookup consistency:** lifecycle save and bulk lifecycle folder lookup predicates explicitly cast the folder-name binds to `varchar`, matching `smartlink_folders.name`.
3. **Second conflicting bind discovered in the repository-wide scan:** destination rollback used `$2::bigint` to select the revision and `$2::text` to build the history reason. The reason now uses `($2::bigint)::text`, so the bind itself has only one inferred type.
4. **Regression coverage:** the lifecycle database test already exercises folder creation and destination rollback; it now additionally asserts that bulk folder creation assigns the new folder to both selected links.
5. **Permanent guard:** added `scripts/check-sql-bind-types.mjs` and wired `npm run check:sql-bind-types` into `npm run check`. It scans source SQL templates for conflicting explicit casts, and enforces consistent casts in both folder INSERTs, both folder lookups, and the rollback revision query.

### Repository-wide SQL review

- Scanned **139 source files** and **70 parameterized SQL templates**.
- The explicit-cast scan found one additional conflicting bind: rollback revision `$2` (`bigint` versus `text`); fixed as above.
- The INSERT-plus-text-cast review found the two folder INSERTs where a bind was inferred as text but inserted into a varchar target; both fixed.
- Remaining reviewed cases use the same parameter type or compare text-typed binds against text columns / expressions; no additional mixed explicit parameter casts were found by the static scan.
- Current guard result: **PASS**, 139 source files / 70 parameterized templates / 2 folder INSERTs checked.

### Verification boundary

- JavaScript syntax check: all 8 `.mjs` files pass `node --check`.
- TypeScript/TSX syntax transpilation: 159 files, zero syntax diagnostics.
- SQL bind-type guard: PASS.
- Design-token check: PASS.
- Contrast check: PASS.
- Full `npm run check`, production build, and Playwright/PostgreSQL suite were not rerun in this environment. This runtime has Node 22.16.0 while the project requires Node >=22.22.2; project dependencies are not installed and a PostgreSQL test runtime is unavailable. The owner-reported 130/62 result remains the last full-suite result; no new test pass count is claimed.
- The folder/lifecycle/rollback integration tests are present, and the bulk-folder assignment assertion was strengthened, but database execution is still required for final confirmation.

### Preserved constraints

- Version remains 2.4.0; migration 0010 is unchanged and no migration 0011 was added.
- The three-second notice source is byte-identical to the preceding candidate.
- No production database, deployment, GitHub, Vercel, or paid-service changes.

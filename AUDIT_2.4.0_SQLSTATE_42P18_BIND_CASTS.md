# CPA Smartlink 2.4.0 — SQLSTATE 42P18 audit correction\n\n

## December 16 audit — SQLSTATE 42P18 bind typing correction

### Owner-reported baseline

- `npm run check`: PASS.
- Production build: PASS.
- Playwright: **133 passed / 59 failed**.
- Remaining failures concentrated in QR workflow (28), workflow (28), lifecycle (1), and security database (2).
- The reported PostgreSQL diagnostics were SQLSTATE **42P18** (`could not determine data type of parameter $1/$3`, four occurrences). The supplied summary did not include the exact four SQL statements, so this correction addresses every ambiguous positional bind and polymorphic JSON argument in the QR, collection, lifecycle, and security paths rather than guessing which four callsites triggered it.

### Corrections in this candidate

- Collection/consent:
  - Explicitly typed every positional bind in `recordChoice`, `recordRejection`, `recordServerOnlyClick`, and `saveClick`.
  - Rate-limit bucket hashes use `char(64)`; UUIDs, revision integers, timestamps, JSONB, inet, fingerprint text/version, and trust fields now have explicit matching types.
  - Active-policy, fallback, QR-attribution and request-rate-limit keys are explicitly typed.
- QR / shortener workflow:
  - Explicit types added to public/admin QR event format and slug binds.
  - Explicit types added to standard Smartlink creation, public shortlink creation, alias lookup, shortlink password lookup, and abuse-report binds.
  - QR design lookup/save retain UUID/JSONB casts.
- Lifecycle:
  - Explicit casts added to all positional parameters for lifecycle save, folders/tags, event/audit writes, rollback, archive/recycle/favorite/pin, permanent deletion, duplicate, bulk edits and revisions.
- Security:
  - Explicit types added to quarantine IDs/actors, security-check classifications/providers/explanations, domain mutations, deletion-request IDs/actors/record UUID arrays, MFA/session token/email/hash parameters, audit filters and security event values.
  - Polymorphic `jsonb_build_object` values now have explicit `text`, `boolean`, `uuid`, integer or bigint types as appropriate.
- Regression prevention:
  - Expanded `scripts/check-sql-bind-types.mjs`, which runs as part of `npm run check`, to reject any uncast positional bind in the critical QR/collection/lifecycle/security files and any untyped bound argument passed to `jsonb_build_object`.
  - The SQL guard itself passes against the complete source tree: 139 source files and 78 parameterized templates.

### Verification after this patch

- SQL bind-type guard: PASS, including critical-path explicit-cast checks and polymorphic JSONB checks.
- JavaScript/MJS syntax: 8/8 files pass.
- TypeScript/TSX syntax transpilation: 159 files, zero syntax diagnostics (not a semantic typecheck).
- Design-token check: PASS.
- Configured contrast check: PASS.
- Full `npm run check`, production build, Stylelint, and Playwright/PostgreSQL suite were not rerun in this runtime. Node is 22.16.0 while the project requires >=22.22.2; project dependencies and a PostgreSQL test runtime are unavailable here. The reported 133/59 result is the previous candidate's result, not a post-fix result.

### Preserved constraints

- Version remains 2.4.0; migration 0010 retained; no migration 0011.
- Three-second opening notice source is unchanged.
- No production database, deployment, GitHub, Vercel or paid-service changes.

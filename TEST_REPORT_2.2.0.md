# Test report — 2.2.0

## Environment

- Node.js: `v22.16.0` (project engine requires `>=22.22.2`).
- npm: `10.9.2`.
- Global TypeScript compiler: `5.8.3`.
- Chromium executable: `/usr/bin/chromium`.
- PostgreSQL client/server binaries: unavailable.
- Project dependencies: not installed. `npm ci` first rejected Node `22.16.0` under `engine-strict`; retrying with `--engine-strict=false` failed because registry requests returned `EAI_AGAIN` and npm exited with `Exit handler never called!`.

## Checks completed

| Check                               | Result               | Notes                                                                                                                                                                                                                                   |
| ----------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Baseline ZIP SHA-256                | PASS                 | Matches the supplied 2.1.0 checksum.                                                                                                                                                                                                    |
| Baseline ZIP integrity              | PASS                 | `ZipFile.testzip()` returned no bad entry.                                                                                                                                                                                              |
| Historical migrations 0001–0005     | PASS                 | Byte-identical to the supplied archive.                                                                                                                                                                                                 |
| Migration 0006 source audit         | PASS                 | Replaced the accidental Playwright-file duplicate with SQL DDL/DML; checked columns, defaults, constraints, backfills, indexes, revision bump and ledger behavior against source references. PostgreSQL execution remains NOT VERIFIED. |
| Local PostgreSQL test coverage      | PASS (source review) | Expanded `tests/support/local-postgres.mjs` to assert fresh-install settings/no seed rows, legacy trust backfills, unchanged expiry, revision increment and full decline-field constraint. The test itself was not run.                 |
| Fingerprint v1 function             | PASS                 | Function source byte-identical to 2.1.0.                                                                                                                                                                                                |
| Core strict TypeScript check        | PASS                 | Changed core modules only; global TS 5.8.3 with temporary Node ambient declarations.                                                                                                                                                    |
| TypeScript/TSX syntax transpilation | PASS                 | 76 source/test files, zero syntax diagnostics.                                                                                                                                                                                          |
| Core behavior checks                | PASS                 | v1/v2 HMAC, v2 exclusions, null tokens, trust version, missing-signal neutrality, privacy flags and Vercel metadata filtering.                                                                                                          |
| Design token check                  | PASS                 | `node scripts/check-design-tokens.mjs`.                                                                                                                                                                                                 |
| Contrast check                      | PASS                 | `node scripts/check-contrast.mjs`.                                                                                                                                                                                                      |
| JavaScript syntax checks            | PASS                 | `node --check` on `scripts/*.mjs` and `tests/support/*.mjs`.                                                                                                                                                                            |
| Package JSON parse                  | PASS                 | `package.json` and `package-lock.json`.                                                                                                                                                                                                 |
| Final ZIP integrity                 | PASS                 | Verified after packaging.                                                                                                                                                                                                               |

## Core behavior assertions

The isolated behavior check confirmed:

- Fingerprint v1 returns a 64-character HMAC.
- Fingerprint v2 returns a 64-character HMAC when sufficient stable signal groups are present.
- Changing User-Agent, screen/viewport values, timezone offset, network hints, GPC/DNT flags and JA4 header does not change the v2 hash.
- Changing the server HMAC secret changes the v2 hash.
- Missing stable observations produce an explicit all-null v2 signal object and no v2 hash.
- Trust version is `trust-v2.0`.
- Missing APIs, GPC/DNT flags and software renderer do not add negative trust reasons.
- Accessibility-preference keys such as reduced motion are rejected by the observation schema.
- `canvas` is not an accepted API signal.
- Vercel metadata is null off-platform and only accepts the documented coarse headers on the trusted-platform path.

## Not verified — exact commands for Muse

Dependencies could not be installed:

```bash
npm ci
```

The npm registry returned `EAI_AGAIN` for package tarballs. The following checks were therefore not run:

```bash
npm run check
npm run lint
npm run typecheck
npm run format:check
npm run stylelint
npm run test:unit
npm run test:local
npm run test:e2e
npm run build
```

**Formatting gate status:** NOT VERIFIED. The project-pinned Prettier package could not be installed in this container because Node is below the required engine and registry DNS requests failed. No claim is made that `npm run format:check` is green. Muse's audit finding remains a release gate to rerun with `npm ci` on Node `22.22.2` or newer.

Database and migration checks not run:

- The corrected `0006_advanced_device_intelligence.sql` is a real forward-only SQL migration, not a TypeScript test copy. Static source review confirms the fields referenced by application code and the described migration invariants.
- No local `psql` or `postgres` executable is available.
- No isolated PostgreSQL connection was supplied or used.
- `npm run db:migrate` and `npm run test:local` were not run. PostgreSQL syntax/runtime behavior, fresh install and 2.1.0 upgrade remain NOT VERIFIED until Muse runs them.

Browser and platform checks not run:

- No Playwright package/browser driver was installed.
- No live Next.js server was built.
- Safari/iOS, Firefox, Facebook/Messenger, Instagram, WhatsApp, Telegram and Android/iOS WebViews were not tested.
- No genuine screenshots were captured.
- Actual Vercel request headers were not observed.

Measurement limitations:

- No real v1/v2 candidate-rate dataset or physical-device ground truth was available.
- No false-positive review was possible.
- No production performance measurement was possible.
- Dashboard comparison values are query-derived and will remain empty until accepted visits are collected after migration.

## Post-migration comparison queries for Muse

Run these only on the isolated audit database after collecting accepted test visits. They do not modify data.

```sql
-- v1/v2 comparison agreement and v2 candidate rate.
SELECT
  count(*) FILTER (
    WHERE fingerprint_hash IS NOT NULL AND fingerprint_v2_hash IS NOT NULL
  ) AS comparable_visits,
  count(*) FILTER (
    WHERE fingerprint_hash IS NOT NULL
      AND fingerprint_v2_hash IS NOT NULL
      AND duplicate_device = fingerprint_v2_duplicate_candidate
  ) AS matching_decisions,
  count(*) FILTER (
    WHERE fingerprint_v2_hash IS NOT NULL
  ) AS v2_available_visits,
  count(*) FILTER (
    WHERE fingerprint_v2_duplicate_candidate
  ) AS v2_candidate_visits
FROM smartlink_clicks
WHERE consent_status='accepted' AND expires_at > now();

-- Missing field rates grouped by browser family.
SELECT
  browser_name,
  count(*) AS accepted_visits,
  count(*) FILTER (WHERE fingerprint_v2_signals->>'osFamily' IS NULL) AS os_family_missing,
  count(*) FILTER (WHERE fingerprint_v2_signals->>'deviceModel' IS NULL) AS model_missing,
  count(*) FILTER (WHERE fingerprint_v2_signals->>'architecture' IS NULL) AS architecture_missing,
  count(*) FILTER (WHERE fingerprint_v2_signals->>'bitness' IS NULL) AS bitness_missing,
  count(*) FILTER (WHERE fingerprint_v2_signals->>'cpuBucket' IS NULL) AS cpu_bucket_missing,
  count(*) FILTER (WHERE fingerprint_v2_signals->>'memoryBucket' IS NULL) AS memory_bucket_missing,
  count(*) FILTER (WHERE fingerprint_v2_signals->>'touchBucket' IS NULL) AS touch_bucket_missing,
  count(*) FILTER (WHERE fingerprint_v2_signals->>'gpuRenderer' IS NULL) AS renderer_missing,
  count(*) FILTER (WHERE fingerprint_v2_signals->>'primaryLanguage' IS NULL) AS language_missing,
  count(*) FILTER (WHERE fingerprint_v2_signals->>'timezone' IS NULL) AS timezone_missing,
  count(*) FILTER (WHERE fingerprint_v2_signals->>'platformFamily' IS NULL) AS platform_missing
FROM smartlink_clicks
WHERE consent_status='accepted'
  AND fingerprint_v2_version='v2'
  AND expires_at > now()
GROUP BY browser_name
ORDER BY accepted_visits DESC;
```

A v1/v2 decision agreement rate is not an accuracy or false-positive rate. The project has no verified physical-device ground-truth dataset. Do not interpret candidate matches as proof of identity.

## Release decision

The source and supported static/core checks are prepared, but the full project check, database migration and production build are **NOT VERIFIED**. Muse must run the listed checks in the supported Node/PostgreSQL/browser environment before approving deployment.

## Muse independent audit addendum (2026-12-14)

- First package rejected: migration 0006 was a duplicate test file, not SQL; formatting gate failed on 21 files.
- Corrected package (sha256 64dde56dfe73f18ac64ff44512a669cb8c889c752e1b746f35970bc02685d572) contained the real forward-only SQL migration.
- Manager-disclosed fixes by Muse: project Prettier formatter run (sole formatting exception); two test-only corrections (trust-reason expectation "time zone"; pagination fixture now supplies trust_score_version and evidence categories required by the new constraint). No functional code changed by Muse.
- Independent results: npm ci pass; npm run check pass (tokens, contrast, lint, typecheck, format, stylelint); production build pass; full local suite 58/58 passed against PostgreSQL 16 (fresh install, 2.1.0 upgrade, decline constraint, engine, workflow in Chromium, branded Chrome, branded Edge, Firefox, WebKit, Android, iOS).
- Screenshots inspected: consent 360/1280, admin dashboard 1280, privacy 360. Consent disclosure is long; dashboard metric grid has uneven card heights and an orphan card. Both carried into 2.3.0 as design corrections.
- Verdict: 2.2.0 APPROVED as the audited baseline for 2.3.0. Not deployed standalone; production receives the verified final 2.3.0 (which includes 2.2.0) after its own audit.

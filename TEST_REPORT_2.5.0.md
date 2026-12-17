# Test report — CPA Smartlink Device Intelligence 2.5.0 (Stages 1–3)

## New Stage 2/3 test coverage

- Exact model-code token matching rejects substrings and suffix collisions.
- Wikitext parser accepts only exact model-code matches and explicit labeled fields; unknown/release date values remain empty when not present.
- Parser does not infer physical CPU core count from marketing/chipset text.
- Research URL allowlist rejects HTTP, non-Wikipedia hosts (including Wikidata API hosts), deceptive suffix hosts, credentials, nonstandard ports and paths outside the fixed robots/REST/wiki set.
- robots.txt wildcard and product-specific Crawl-delay rules are parsed; REST disallow rules are enforced and missing Crawl-delay defaults to zero.
- A fixture matching the current English Wikipedia policy verifies that `/w/rest.php/v1/` is blocked and no research request should follow the robots check.
- Cache key normalizes model code and pins source key/version.
- Retry delay is exponential, capped and never shorter than `Retry-After`.
- Candidate field validation enforces field-specific types, bounds and source-confirmed display resolution.
- Signal matching requires repeated values and multiple independent compatible signals for corroboration.
- GPU family and display conflicts are flagged for review.
- Browser CPU and RAM hints are treated as ambiguous where logical-core/bucket behavior prevents a strict comparison.
- Visitor-only catalog values without source URLs and estimated screen values are excluded as catalog reference specifications.
- Signal output explicitly records `model_match_suggested=false`.
- Aggregated signal rows use last-seen + 90-day expiry and are deleted by the daily matcher; they do not copy click IDs or raw UA/IP/referrer values.
- Migration 0012 static Playwright test verifies the forward-only queue/cache/candidate/history/match schema and explicit candidate grade (added, not run in this environment).

## Administrator audit action regression coverage

- Root cause: migration 0012 replaced `admin_audit_events_action_check` with an incomplete allowlist, dropping actions introduced in migration 0010, including the MFA/session actions required by the owner test.
- Fix: new forward-only migration `0013_admin_audit_action_union.sql` restores all 29 historical and current actions without deleting audit rows.
- The local PostgreSQL harness now verifies every allowed action by inserting the complete action list, rejects an unknown action, and simulates the already-applied broken 0012 constraint before applying 0013.
- Fresh and populated-upgrade migration ledger expectations are now 13 entries.

## Verification run in this build environment

Runtime: Node.js 22.16.0 / npm 10.9.2; project engine requires Node.js 22.22.2+ / npm 10.9+.

| Check                                                                             | Status                                                                                                          |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Stage 1 owner audit (`check`, `build`, 222 tests)                                 | PASS — owner-reported handoff result; one additional Playwright migration test added but not executed here      |
| Stage 2/3 core + robots-policy unit tests                                         | PASS — 17/17                                                                                                    |
| Device research static SSRF/robots/rate-limit/cache/consent audit                 | PASS                                                                                                            |
| Design-token audit                                                                | PASS / rerun                                                                                                    |
| Typed-route regression                                                            | PASS / rerun                                                                                                    |
| SQL bind-type audit                                                               | PASS / rerun                                                                                                    |
| WCAG contrast audit                                                               | PASS / rerun                                                                                                    |
| Node syntax checks for new `.mjs` files                                           | PASS                                                                                                            |
| Migration 0012/0013 source review                                                 | PASS — 0013 restores the cumulative 29-action administrator audit CHECK                                         |
| ZIP CRC and SHA256 manifest                                                       | PASS                                                                                                            |
| Research admin page targeted strict TypeScript check                              | PASS — actual database wrapper and NeonQueryPromise type contract; unrelated framework imports stubbed          |
| Full ESLint / project TypeScript / Prettier check                                 | Not run — dependency installation unavailable; full project check remains pending                               |
| Next.js production build                                                          | Blocked — `next` binary unavailable; Node 22.16.0 is below required 22.22.2                                     |
| Existing full Playwright suite                                                    | Not rerun — dependencies/browser binaries unavailable                                                           |
| Fresh/populated PostgreSQL 16 migration tests, including 0013 audit-action repair | Not run — no disposable PostgreSQL server installed; expanded integration test is included                      |
| Live public-source research                                                       | Not run — current Wikipedia robots policy blocks REST paths; no alternative source passed license/robots review |

`npm ci --ignore-scripts --no-audit --no-fund --engine-strict=false` was attempted but timed out after 240 seconds. The available Node.js 22.16.0 is below the project's 22.22.2 minimum; `node_modules` remained incomplete and did not provide ESLint or Next.js. A global `tsc --noEmit` was blocked by missing type packages. Targeted strict checks for the changed page and worker passed using the actual database wrapper and Neon query-promise type contract; this is not a substitute for the full project check. Do not treat static checks or the new pure unit tests as a substitute for the full project build, Playwright suite or PostgreSQL migration run.

## Commands for owner audit

```sh
npm ci
npm run check
npm run build
npm run test:device-research
npm run test:local
npm run test:e2e
```

Use Node.js 22.22.2+ and npm 10.9+. `npm run test:local` must target a disposable loopback PostgreSQL server. No production database or deployment should be used for this audit.

## Final administrator audit repair verification

- Migration 0013 contains all 29 historical/current actions from the cumulative 0002/0007/0010/0012 allowlist.
- `tests/support/local-postgres.mjs` now asserts and inserts every allowed action, rejects an unknown action, and simulates the incomplete 0012 CHECK before reapplying 0013.
- Both migration ledger assertions now expect 13 entries.
- `node --check` passed for the modified PostgreSQL harness and migration runner.
- Static design-token, typed-route, SQL bind-type, WCAG contrast and research safety checks passed; the Stage 2/3 core and robots-policy unit suite passed 17/17.
- PostgreSQL integration execution remains pending a disposable PostgreSQL 16 service; no local PostgreSQL server is installed here. Full project check/build were not rerun in this patch environment.

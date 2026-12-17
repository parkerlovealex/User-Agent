# Test report — CPA Smartlink Device Intelligence 2.6.0

## Executed in authoring environment

- **26/26 focused Node tests passed** across device-research core, robots policy and the new GSMArena/Wikidata adapters.
- Static checks passed: research safety, catalog routes (9 assertions), design tokens, WCAG contrast and SQL bind types (155 source files / 119 parameterized templates).

- `node --experimental-strip-types --test tests/device-research-core.test.mjs tests/robots-policy.test.mjs tests/device-research-adapters.test.mjs`
- `node scripts/check-device-research-safety.mjs`
- `node --check` for the new adapter, tests, safety script and migration helper scripts.
- `node --experimental-strip-types --check src/lib/device-research.ts`
- `node --experimental-strip-types --check src/lib/safe-remote-url.ts`
- `node --check src/lib/device-research-adapters.mjs`
- `node --check tests/support/local-postgres.mjs`

The focused test suite covers:

- Existing cache key, retry, value validation and robots policy behavior.
- Exact GSMArena model token matching; false suffix matches rejected.
- Explicit `data-spec` extraction for chipset, CPU cores, GPU, RAM, storage, resolution and PPI.
- Empty GSMArena results when the `models` row is absent.
- Exact Wikidata P13351 query construction and injection rejection.
- One-QID-only Wikidata matching; ambiguous results rejected.
- Unit-safe RAM/storage extraction and explicit display/date mapping.
- Fixed host/path allowlists for Wikipedia, Wikidata and GSMArena.

## Static safety audit

Checks:

- Per-source fixed hostname/path and HTTPS.
- SSRF-safe `fetchPublicUrl` with per-hop redirect validation.
- robots policy caching and per-path checks.
- Source-specific hourly/daily budgets and min intervals.
- 30/7-day cache, retry and cooldown.
- Candidate-grade-only source behavior.
- API-Anything-compatible operation request/response shape.
- Migrations 0014–0015 source registry, target table and owner-approved GSMArena activation; 0015 resets stale robots cache and preserves stricter administrator pacing/budgets.
- Local PostgreSQL test fixture now asserts the three sources in `ORDER BY source_key` order, including `wikidata_wdqs` enabled with 10/hour and 30/day.
- Batch maximum 3 and worker time budget.

## Not run

- `npm ci` was not run; `node_modules` is absent.
- `npm run check` ran through design tokens, typed routes, SQL bind audit, contrast, research safety and all 26 focused tests, then stopped at `eslint: not found`.
- `npm run build` was attempted and stopped at `next: not found`.
- PostgreSQL 16 fresh-install and populated 2.3.2 upgrade execution, including the new migration-0015 legacy-paused-source regression scenario.
- Full Playwright suite.
- Live Wikidata or GSMArena network fetch / live robots check.

Reason: authoring runtime has Node 22.16.0 (package requires Node 22.22.2+) and project dependencies are not installed; no `psql` or PostgreSQL server is available. Do not treat focused tests as full build or production verification.

## Owner-audit correction — source seed and GSMArena activation

- The source assertion in the supplied candidate already contained `wikidata_wdqs`; the mismatch was that the expected array ordered `wikipedia_en` before `wikidata_wdqs`, while the SQL query uses `ORDER BY source_key`. The expected list is now in the actual lexical order: `gsmarena`, `wikidata_wdqs`, `wikipedia_en`.
- The assertion explicitly expects Wikidata enabled with 10 seconds minimum, 10/hour and 30/day.
- Migration 0014 now seeds GSMArena as enabled. New migration 0015 upgrades databases that already applied the previous paused 0014 candidate, resets stale robots state for a fresh check, and preserves stricter configured intervals/budgets.
- Added a local PostgreSQL regression scenario that simulates the prior paused row and verifies migration 0015 restores enabled/active state while preserving a stricter 20-second / 3-hourly / 5-daily configuration.
- Re-run in this environment: 26/26 focused Node tests PASS; research safety, catalog route (9 assertions), design-token, SQL bind-type and WCAG contrast checks PASS. `npm run check` reaches `eslint` and exits 127 because dependencies are not installed (`eslint: not found`). `npm run build` exits 127 because Next.js is not installed (`next: not found`). PostgreSQL integration and Playwright were not run; no PostgreSQL server is available here.

## Second owner-audit correction — runtime source seed consistency

- `src/lib/device-research.ts` now has explicit runtime seed declarations: `source_key: "gsmarena", enabled: true`, `source_key: "wikidata_wdqs", enabled: true`, and `source_key: "wikipedia_en", enabled: true`. Runtime source lookup uses `source.source_key` consistently.
- `scripts/check-device-research-safety.mjs` checks all three runtime declarations, migration 0014's GSMArena/Wikidata enabled seeds, and whitespace-tolerant source expectations in the PostgreSQL fixture.
- `tests/support/local-postgres.mjs` now deep-compares the full expected three-source seed set. Wikidata is explicitly present with enabled=true, `query.wikidata.org`, `wikidata_sparql`, active status, 10-second interval, 10/hour and 30/day.
- Re-run: research safety audit PASS; focused research tests 26/26 PASS; design-token, catalog-route (9 assertions), SQL bind-type, WCAG contrast, local PostgreSQL harness syntax and TypeScript source syntax checks PASS.
- Full `npm run check`, Next.js build and PostgreSQL integration remain unverified here: Node is 22.16.0 (project requires 22.22.2+), dependencies are not installed, and no PostgreSQL server is available.

## Third owner-audit correction — multiline source seed assertions

- Root fix: the worker-source assertions now use whitespace-tolerant regexes (`\s*`) between the source key and enabled flag. They pass when `source_key` and `enabled` are on separate lines.
- Added an explicit Node fixture check for newline-separated GSMArena, Wikidata and Wikipedia declarations; all three passed.
- `node scripts/check-device-research-safety.mjs`: PASS.
- Focused research tests: 26/26 PASS.
- Design-token, catalog-route (9 assertions), SQL bind-type and WCAG contrast checks: PASS.
- `node --check tests/support/local-postgres.mjs` and TypeScript source syntax check: PASS.
- Formatting: `npm run format` was attempted before tests but could not execute because the Prettier command is unavailable/denied in this archive environment (`prettier: Permission denied`). The two touched source/test files were manually formatted to Prettier-style multiline layout before verification. A full Prettier run is therefore NOT claimed.
- Full `npm run check` passes through focused tests but stops at ESLint (`eslint: Permission denied`, exit 127). `npm run build` stops at Next (`next: Permission denied`, exit 127). `node_modules` is absent; runtime Node is 22.16.0 while the package requires >=22.22.2.
- PostgreSQL integration and Playwright were not run. No production/deployment changes.

## Owner-audit correction — JSX placeholder parse

- TypeScript parser scan across all 51 TSX/JSX files: PASS, zero parse diagnostics after escaping the research page's literal `<id>` placeholder.
- Common raw placeholder scan: PASS, no remaining unescaped placeholders.
- Device research safety PASS; focused research tests 26/26 PASS; design tokens, catalog routes (9 assertions), SQL bind types, WCAG contrast and PostgreSQL harness syntax PASS.
- Full Next.js build not run because dependencies are not installed in this extracted environment.

## Owner-audit correction — typed adapters and queue state

- Targeted strict `tsc --noEmit` for `src/lib/device-research.ts` and imported local modules: PASS, 0 diagnostics; both `.d.mts` declaration files resolved.
- Runtime adapter export inspection: all five exports are declared.
- Device research safety: PASS; focused research tests: 27/27 PASS; design tokens, catalog routes (9 assertions), SQL bind types, WCAG contrast and PostgreSQL harness syntax: PASS.
- Full project `tsc --noEmit` was attempted but is blocked by unavailable project dependencies (`next`, `react/jsx-runtime`, `@playwright/test`, Node built-ins/types and JSX definitions); no TS7016 or TS2367 diagnostic appears. `npm ci` timed out even with engine override. `npm run check` reaches ESLint then exits 127 (permission denied); `npm run build` exits 127 (Next permission denied). Node 22.16.0 is below required >=22.22.2.
- PostgreSQL integration and Playwright not run. No production changes.

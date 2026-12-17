# Test report — CPA Smartlink Device Intelligence 2.9.0

## Baseline

- Supplied ZIP: `CPA-Smartlink-Device-Intelligence-2.8.1.zip`
- Baseline ZIP SHA-256: `032484cdbd3f6d49d2315735cfcd07cf45baec05011d767d1e0bc0ef27c46e4f`
- Baseline archive: 339 entries, ZIP CRC/integrity passed, root `package.json` present, no wrapper directory.
- Baseline `SHA256SUMS.txt`: 338 entries verified; zero mismatches.
- Package version and lockfile root version are now 2.9.0. Dependencies were not changed.

## TechAPI implementation

- New adapter key: `techapi`, hostname fixed to `gettechapi.github.io`, adapter `techapi_static_json`; no API key or secret.
- Requests are built only from four fixed collection paths under `/TechAPI/v1/`: `device-catalog/search.json`, `smartphones/search.json`, `socs/search.json`, and `gpus/search.json`.
- Device-catalog is used only as an exact model-code identity bridge. It must uniquely identify one row and link to one exact smartphone slug; the smartphone record must then uniquely match that slug. Direct smartphone model-code fields are also accepted. Partial/family matches and multiple matches return no facts.
- SoC/GPU enrichment uses only exact, validated `soc_slug` / `gpu_slug` references and one unique slug match in the corresponding collection. URLs contained in upstream JSON are never fetched.
- Supported candidate fields are chipset/SoC, GPU, RAM, storage, physical display resolution and release date/year. No firmware, Build ID, CSC, Android version or other unsupported value is inferred.
- TechAPI candidates and candidate fields are explicitly inserted with `grade='candidate'`; each candidate stores a fixed-host source URL and `CC-BY-SA 4.0` licence. Field notes include the exact model match and SoC/GPU record links where applicable.
- TechAPI candidate generation is limited to empty catalog fields. Candidate review now also refuses any field whose evidence grade is already `verified`, including inconsistent null-value cases. Existing non-null values still require manual conflict resolution.
- Static collection cache: four independently cached JSON payloads, 30-day TTL, content hash, shape validation on cache reads, stale-but-valid cache fallback on fetch failure.
- Fetch controls: fixed HTTPS host/path allowlist, no redirects, final URL validation, 12 MB response bound, 5-second request timeout, JSON content type and collection shape checks. Rate limit is five seconds minimum, six requests/hour and twelve/day. 429/5xx/timeout failures preserve good cached payloads and persist a cooldown using Retry-After or bounded fallback backoff.
- The source row is disabled by default. The worker checks the database `enabled` state before any cache read/fetch/candidate creation; the admin Resume/Pause control updates the existing source registry and audit log.
- Attribution is shown in the admin research source area and privacy page. Both link to TechAPI and the CC BY-SA 4.0 licence.

## Migration

- Filename: `db/migrations/0020_techapi_device_research.sql`
- Adds `device_research_sources.last_success_at`.
- Creates `techapi_collection_cache` for the four collections.
- Inserts the TechAPI source as disabled, with a five-second minimum interval, six requests/hour and twelve/day.
- Forward-only/idempotent conventions: `IF NOT EXISTS`, `ON CONFLICT DO NOTHING`, and migration-ledger insert.
- **Migration execution:** not run. No production or connected database was changed.

## Verification actually run

| Check                                                       | Result                                                  |
| ----------------------------------------------------------- | ------------------------------------------------------- |
| `npm run test:device-research`                              | PASS — 33/33 tests                                      |
| `npm run check:device-research-safety`                      | PASS                                                    |
| `npm run check:sql-bind-types`                              | PASS — 164 source files, 128 parameterized templates    |
| `npm run check:catalog-routes`                              | PASS — 28 assertions, 56 TSX files scanned              |
| `npm run check:tokens`                                      | PASS                                                    |
| `npm run check:contrast`                                    | PASS — all configured contrast pairs                    |
| `npm run check:link-template-seed`                          | PASS — 52 templates, 65 nested fields, 52 SQL seed rows |
| TypeScript parser on modified TS/TSX/declaration files      | PASS — zero syntax diagnostics                          |
| Node syntax checks on modified MJS files                    | PASS                                                    |
| ZIP CRC, root package, wrapper-folder and SHA256SUMS checks | PASS — final archive checked; all entries verified      |

The 33 device-research tests include exact direct and identity-bridge matching, ambiguous/partial rejection, SoC/GPU exact slug resolution, fixed-host SSRF rejection, per-record source URL, candidate-grade evidence, disabled-by-default source, cache/stale fallback wiring, Retry-After/backoff, verified-field protection and attribution assertions.

## Checks that could not be completed

- Current runtime is Node `v22.16.0`; the project requires `>=22.22.2`. npm is `10.9.2`.
- No complete `node_modules` directory is present.
- `npm run lint`: attempted; exit 127, `eslint: Permission denied`.
- `npm run typecheck`: attempted; exit 127, `next: Permission denied` before `tsc`.
- `npm run build`: attempted; exit 127, `next: Permission denied`.
- `npm run test:e2e -- --list`: attempted; exit 1, Playwright CLI module missing.
- `npm run check`: attempted; it completed the preceding static checks and 33/33 unit tests, then stopped at the same ESLint permission error.
- The TechAPI live JSON endpoints could not be retrieved through the available web/runtime network path in this build session. Adapter tests use documented static-search JSON shapes and controlled fixtures; the first enabled live run must validate the actual upstream payload. If the shape differs, the adapter fails closed, preserves cache and does not create partial candidates.
- Local PostgreSQL migration integration test was not run; migration was not executed.

## Exact files changed/added

Changed:

1. `ADMIN_GUIDE.md`
2. `README.md`
3. `package.json`
4. `package-lock.json`
5. `scripts/check-device-research-safety.mjs`
6. `src/app/admin/(console)/catalog/research/page.tsx`
7. `src/app/privacy/page.tsx`
8. `src/lib/device-research-adapters.d.mts`
9. `src/lib/device-research-adapters.mjs`
10. `src/lib/device-research.ts`
11. `tests/device-research-adapters.test.mjs`
12. `tests/support/local-postgres.mjs`
13. `SHA256SUMS.txt` — regenerated manifest.

Added:

1. `CHANGELOG_2.9.0.md`
2. `MIGRATION_2.9.0.md`
3. `db/migrations/0020_techapi_device_research.sql`
4. `TEST_REPORT_2.9.0.md` (this report)

No dependencies, API credentials, existing production data, or migrations were executed or changed in a live database.

# Owner Audit Fix Report — Smartlink 2.6.0 final5

**Input:** `CPA-Smartlink-Device-Intelligence-2.6.0-final4.zip`  
**Output:** `CPA-Smartlink-Device-Intelligence-2.6.0-final5-types-queue-fixed.zip`

## 1. TS7016 — adapter module declaration

Added `src/lib/device-research-adapters.d.mts`, the correct declaration-file pairing for the imported `device-research-adapters.mjs` ESM module.

The declaration covers every actual runtime export:

- `exactModelCodeMatch`
- `isAllowedResearchUrl`
- `extractGsmaFacts`
- `buildWikidataQuery`
- `extractWikidataFacts`

Types match the call sites: source keys are a closed union, facts use `Record<string, unknown>` and `Record<string, string>` rather than `any`, and the untrusted Wikidata payload is accepted as `unknown` and validated by the implementation. `device-research-core.d.mts` was also corrected to describe the optional source-key parameter of its re-exported URL-policy function.

## 2. TS2367 — real queue state handling

The queue processor previously returned only `completed` or `retrying`, while the batch processor handled a `blocked` result. The comparison was therefore unreachable under the inferred return type.

Implemented the missing terminal state instead of removing the comparison or casting:

- Each source is classified as `active`, `paused`, `blocked`, `error`, or `missing`.
- A queue item becomes `blocked` only when every configured source is confirmed permanently blocked.
- Admin-paused, missing, or error-state sources remain retryable; a paused source is never mistaken for a permanently blocked source.
- Permanent request failures are counted as blocked after the source failure is persisted.
- `processQueueItem` now explicitly returns `Promise<QueueProcessingStatus>`, where `QueueProcessingStatus` includes `completed`, `retrying`, and `blocked`.
- When an administrator successfully re-enables a source, terminally blocked queue rows are returned to `queued`, including models for which no source target had yet been discovered.

No `any` casts, `@ts-ignore`, `@ts-expect-error`, or diagnostic suppressions were added.

## 3. Regression coverage

Added a pure helper, `allResearchSourcesPermanentlyBlocked`, with tests for:

- all configured sources blocked => terminal blocked;
- one paused source => not terminally blocked;
- missing source state => not terminally blocked;
- duplicate source state => not terminally blocked;
- error source state => not terminally blocked.

The device-research safety audit now checks the terminal blocked transition, admin requeue behavior, and the complete adapter declaration surface.

## 4. Verification results

| Check                                                                              | Result                                          |
| ---------------------------------------------------------------------------------- | ----------------------------------------------- |
| Targeted strict `tsc --noEmit` for `device-research.ts` and imported local modules | PASS — 0 diagnostics                            |
| TypeScript module resolution                                                       | PASS — both `.d.mts` declaration files resolved |
| Adapter runtime export inspection                                                  | PASS — all 5 exports declared                   |
| Device-research safety audit                                                       | PASS                                            |
| Research unit tests                                                                | 27/27 PASS                                      |
| Design-token audit                                                                 | PASS                                            |
| Catalog route audit                                                                | PASS — 9 assertions                             |
| SQL bind-type audit                                                                | PASS                                            |
| WCAG contrast audit                                                                | PASS                                            |
| PostgreSQL harness syntax                                                          | PASS                                            |

## 5. Environment limitations

A full project `tsc --noEmit` was attempted but cannot complete in this environment because project dependencies are unavailable: TypeScript cannot resolve `next`, `react/jsx-runtime`, `@playwright/test`, Node built-ins/types (`@types/node`), and related JSX definitions. The resulting full-project diagnostics are dependency-resolution/contextual-typing failures; no TS7016 or TS2367 diagnostic is present. `npm ci` was attempted, but the available Node runtime (v22.16.0) is below the project's >=22.22.2 engine requirement; retrying with the engine override timed out.

`npm run check` completed its static audits and all 27 research tests, then stopped at ESLint with `Permission denied` (exit 127). `npm run build` stopped at Next.js with `Permission denied` (exit 127). PostgreSQL integration and Playwright were not run.

The targeted strict TypeScript check (available TypeScript 5.8.3) compiles the affected worker and its imported local modules, including both `.d.mts` files, with zero diagnostics. This verifies the two reported errors are resolved in the affected compilation scope, but is not represented as a successful full-project typecheck.

## 6. Scope

No database migration was needed. Existing source adapters, pacing, robots policy, cache, candidate grading, and signal matching are preserved. The only runtime behavior change is correct terminal blocking when every source is permanently blocked, plus requeue on successful administrator re-enable.

No production, GitHub, Vercel, Neon, database, or deployment changes were made.

# 3.0.0 judge corrective report

## Baseline

- Corrected from: `CPA-Smartlink-Device-Intelligence-3.0.0.zip`
- Prior ZIP SHA-256: `f6dadea603d8c7b0b020d3d9158ee0238693c9a484267cc77e4471f45ba7d752`
- Package version remains `3.0.0`.
- No feature was removed; TechAPI remains in the `ResearchSourceKey` union and remains disabled by default.

## Judge findings and fixes

| Judge finding                                   | Root cause                                                                                                                                       | Corrected files and change                                                                                                                                                         | Correctness preserved                                                                                                                                                         |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `link-generator`: `targetPlatform` not narrowed | The component checked a separately memoized `safeBuilt` value, which does not narrow the discriminated `TemplateBuildResult` union.              | `src/components/link-generator.tsx`: `useLink()` now returns immediately when `!built.ok`, then validates `safeBuilt` and `selected`.                                              | `built.targetPlatform` and `built.fallbackUrl` are read only from the success variant. No cast, widened type or suppression.                                                  |
| `link-generator`: `fallbackUrl` union access    | The same missing discriminant guard left a success-only optional field inaccessible to the compiler.                                             | `src/components/link-generator.tsx`: after the success guard, canonicalize the optional fallback and include it only when canonical HTTPS validation succeeds.                     | Invalid/empty fallback values are omitted; destination, template and platform behavior remain unchanged.                                                                      |
| `opening-notice`: unused `Observations`         | The payload type was imported but the promise was left inferred.                                                                                 | `src/components/opening-notice.tsx`: explicitly type the best-effort observation promise as `Promise<Observations                                                                  | null>`.                                                                                                                                                                       | The same `readObservations()` call, consent request and collection request remain; only the payload contract is made explicit. |
| `public-shortener-form`: unused preview values  | `previewAppName` and `previewContentType` were computed but the preview rendered the raw detection fields and did not reflect owner corrections. | `src/components/public-shortener-form.tsx`: render the computed app name and selected content label in the preview, and relabel the selector as a confirmation/correction control. | Owner sees the current app/content interpretation before saving; selection continues to drive template and platform metadata.                                                 |
| `qr-workflow`: missing `openingPattern`         | The QR test referenced an undeclared regex; lifecycle/helper code duplicated the same token pattern.                                             | `tests/helpers.ts`: export one shared `openingPattern`; `tests/qr-workflow.spec.ts`: import and use it; `tests/lifecycle.spec.ts`: reuse it.                                       | QR and lifecycle tests parse the same existing signed `opening.*` token format. No schema change is appropriate because this is a test regex, not persisted application data. |

## QR end-to-end propagation audit

The QR source marker already has an end-to-end path and remains intact:

1. `src/app/[slug]/page.tsx` and `src/app/s/[slug]/page.tsx` parse `?qr=1`.
2. Both pass `qrOrigin` to `src/components/smartlink-interstitial.tsx`.
3. The interstitial passes `qrOrigin` to `src/components/opening-notice.tsx`.
4. On an explicit Open choice, the notice adds `X-Smartlink-QR: 1` to the consent-granted collection request.
5. `src/app/api/collect/route.ts` validates the accepted opening grant and records aggregate QR completion through `recordQrCompletedVisit` in `src/lib/collection.ts`.

The opening token itself is created and authenticated by `src/lib/opening.ts`; the test-side `openingPattern` parses that established token format. No new DB field, default or migration is required.

## Additional same-kind audit

- Searched all `TemplateBuildResult` and `buildTemplateLink` consumers. The Link Generator is the only UI consumer reading success-only `targetPlatform`/`fallbackUrl`; the existing `tests/shortener.spec.ts` already narrows with `if (!built.ok) continue` before reading success fields.
- Searched all opening-token regular expressions. The common helper, lifecycle test and QR test now use the same exported `openingPattern`; duplicate literals are removed.
- Traced `qrOrigin` through both short-link route entry points, the interstitial, notice, request header, collect endpoint and QR completion recorder; no missing workflow hop was found.
- Targeted strict component compilation with `noUnusedLocals` and `noUnusedParameters` found no further unused imports/locals in the corrected components. The `Observations` type and both preview values are now used.
- Repository-wide search found no `as any`, `@ts-ignore`, `@ts-expect-error` or `eslint-disable` directives. No TypeScript, ESLint or build configuration was weakened.
- No additional same-kind source defect was identified in this audit.

## Verification actually run

| Command/check                                                                                                                                     | Result                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node scripts/check-design-tokens.mjs`                                                                                                            | PASS                                                                                                                                                                                  |
| `node scripts/check-catalog-routes.mjs`                                                                                                           | PASS — 28 assertions; 56 TSX files                                                                                                                                                    |
| `node scripts/check-link-template-seed.mjs`                                                                                                       | PASS — 52 templates; 65 nested fields; migrations 0017–0022 checked                                                                                                                   |
| `node scripts/check-sql-bind-types.mjs`                                                                                                           | PASS — 167 source files; 126 parameterized templates                                                                                                                                  |
| `node scripts/check-contrast.mjs`                                                                                                                 | PASS — all configured contrast pairs                                                                                                                                                  |
| `node scripts/check-device-research-safety.mjs`                                                                                                   | PASS                                                                                                                                                                                  |
| `node --test tests/app-link-detection.test.mjs`                                                                                                   | PASS — 13/13                                                                                                                                                                          |
| `node --experimental-strip-types --test tests/device-research-core.test.mjs tests/robots-policy.test.mjs tests/device-research-adapters.test.mjs` | PASS — 33/33, including TechAPI disabled-default and fixed-host checks                                                                                                                |
| TypeScript syntax parse                                                                                                                           | PASS — 184 `.ts`/`.tsx`/`.mts` files; no parse diagnostics                                                                                                                            |
| `node --check` for `.mjs`                                                                                                                         | PASS — 18 files                                                                                                                                                                       |
| Focused strict typecheck of `TemplateBuildResult`, `LinkPlatform` and canonical URL types                                                         | PASS                                                                                                                                                                                  |
| Focused strict typecheck of corrected Link Generator, Opening Notice and Public Shortener components                                              | PASS with temporary declarations for missing external/UI packages; `strictNullChecks`, `noUnusedLocals` and `noUnusedParameters` enabled; not a substitute for full project typecheck |

## Full-check limitations — do not treat as PASS

- Runtime: Node `v22.16.0`; required Node: `>=22.22.2`.
- `npm ci --engine-strict=false --ignore-scripts --no-audit --no-fund` timed out after 300 seconds. npm logs contain registry DNS `EAI_AGAIN` errors; dependencies were not installed. Any partial `node_modules` directory was removed before packaging.
- `npm run typecheck`: could not start (`next: not found`, exit 127).
- `npm run lint`: could not start (`eslint: not found`, exit 127).
- `npm run build`: could not start (`next: not found`, exit 127).
- `npm run test:unit`: could not start (`@playwright/test/cli.js` missing, exit 1).
- A global fallback `tsc --noEmit` was attempted but absent Next/React/Node type dependencies caused unresolved-module and cascading JSX diagnostics; it is not a valid full-project typecheck.
- QR/lifecycle Playwright tests, PostgreSQL migration integration and physical Android/iOS tests were not run.

The judge must rerun dependency installation, typecheck, lint, build, unit/e2e tests and QR/lifecycle tests with Node `>=22.22.2`, registry access and the configured test database.

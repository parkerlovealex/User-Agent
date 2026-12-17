# 3.0.0 verification report

## Baseline verification

- Input: `CPA-Smartlink-Device-Intelligence-2.9.0-final.zip`
- Baseline SHA-256: `2b9dd289ed8a2f9cc233edb81164c79c573049334babc4b3f45371f2ba4a180b`
- ZIP integrity: verified by successful extraction.
- Root layout: `package.json` is at the archive root; no wrapper directory.
- Baseline package version: `2.9.0`.
- TechAPI `ResearchSourceKey` union member: present.
- TechAPI migration setting: `enabled=false`; preserved in 3.0.0.

## Focused tests and static checks actually run

| Check                                                                          | Result                                                                                                |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `npm run check:app-links`                                                      | PASS — 13/13 tests                                                                                    |
| `npm run test:device-research`                                                 | PASS — 33/33 tests, including TechAPI exact-match, fixed-host, attribution and disabled-default tests |
| `npm run check:device-research-safety`                                         | PASS                                                                                                  |
| `npm run check:link-template-seed`                                             | PASS — 52 templates and 65 nested fields matched; migration ledger checks passed                      |
| `npm run check:catalog-routes`                                                 | PASS — 28 assertions, 56 TSX files scanned                                                            |
| `npm run check:sql-bind-types`                                                 | PASS — 167 source files, 126 parameterized templates audited                                          |
| `npm run check:tokens`                                                         | PASS — 2 CSS files                                                                                    |
| `npm run check:contrast`                                                       | PASS — all configured WCAG contrast pairs                                                             |
| Node syntax checks for new/modified `.mjs` and scripts                         | PASS                                                                                                  |
| Node `--experimental-strip-types --check` for modified `.ts` source/test files | PASS — 13 files; syntax only, not typechecking                                                        |

## Checks not completed

- `npm ci --ignore-scripts --engine-strict=false` and a second retry with `--no-audit --no-fund --prefer-offline` were attempted; both timed out before dependencies were installed.
- Runtime is Node `v22.16.0`; the project requires Node `>=22.22.2`.
- Full TypeScript typecheck: NOT RUN successfully (`next`/`tsc` dependencies unavailable).
- ESLint/lint: NOT RUN successfully (`eslint` unavailable).
- Next.js production build: NOT RUN successfully (`next` unavailable).
- Full `test:unit`: NOT RUN successfully (the Playwright runner could not find `node_modules/@playwright/test/cli.js`).
- Playwright/e2e browser matrix: NOT RUN for the same missing Playwright package.
- PostgreSQL migration/integration harness: NOT RUN; no local PostgreSQL server/client is available. Migration SQL was reviewed and the local harness was extended, but migrations were not executed against a database in this environment.
- Android/iOS physical-device and in-app-webview testing: NOT RUN.

The modified TSX files were not independently parsed/typechecked by a TypeScript compiler in this environment. No full typecheck, lint, build, database integration or device PASS is claimed.

## Security and behavior notes

- Android routes are derived only from the static app allowlist and include the canonical HTTPS `browser_fallback_url`; they are activated only by the visitor's Open in app tap.
- iOS uses canonical HTTPS. The custom-scheme fallback allowlist is intentionally empty because the supplied research summary flags undocumented/conflicting schemes and did not include its referenced per-app evidence tables.
- Short-link expansion tests use injected DNS/redirect fixtures. They cover HTTPS-only hops, private/loopback/link-local/metadata rejection, credentials, raw-scheme redirects, loops, hop limits and timeouts. No external redirect was fetched during these tests.
- The three-second countdown only highlights the app choice. Cancel and page close do not launch or collect. Collection starts only after an explicit Open in app or Open in browser choice.
- WhatsApp is labeled as a share link. The old stored key is migrated and retained as an application compatibility alias.
- TechAPI remains disabled by default; no source credential or secret was added.

## Research-source limitation

The supplied `report.md` was read in full. It is a short index/summary, says the research is not device-tested, and references `notes/table1.md`, `notes/table2.md` and `notes/sources.md`; those referenced files were not included. `RESEARCH_FINDINGS_3.0.0.md` records the applicable findings and the conservative decision not to enable unverified iOS schemes.

## Judge corrective pass — source and workflow audit

| Check                                                                                           | Result                                                                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TemplateBuildResult` union narrowing in Link Generator                                         | PASS — success-only fields are read only after `built.ok` is true                                                                                                                                                                                                   |
| Targeted strict TypeScript check of corrected component files                                   | PASS — the three corrected TSX components compiled with temporary ambient declarations for unavailable React/Lucide/adjacent UI modules; `strictNullChecks`, `noUnusedLocals` and `noUnusedParameters` remained enabled; this is targeted, not a full app typecheck |
| Focused typecheck of actual `TemplateBuildResult`, `LinkPlatform` and canonical URL declaration | PASS — success branch proves `targetPlatform` and optional `fallbackUrl` types                                                                                                                                                                                      |
| `Observations` import/use audit                                                                 | PASS — the notice now types the observations promise as `Promise<Observations                                                                                                                                                                                       | null>` |
| Owner preview unused-variable audit                                                             | PASS — detected app name and selected content type are rendered in the owner preview                                                                                                                                                                                |
| Shared opening-token pattern audit                                                              | PASS — QR and lifecycle workflows import the same `openingPattern`; duplicate regex copies removed                                                                                                                                                                  |
| QR origin propagation audit                                                                     | PASS — `/[slug]?qr=1` and `/s/[slug]?qr=1` -> `SmartlinkInterstitial` -> `OpeningNotice` -> `X-Smartlink-QR` collection header -> `recordQrCompletedVisit`                                                                                                          |
| TypeScript/TSX/MTS syntax parse                                                                 | PASS — 184 source/test files parsed without syntax diagnostics                                                                                                                                                                                                      |
| JavaScript module syntax                                                                        | PASS — 18 `.mjs` files passed `node --check`                                                                                                                                                                                                                        |
| Suppression audit                                                                               | PASS — no `as any`, `@ts-ignore`, `@ts-expect-error` or `eslint-disable` found in the project                                                                                                                                                                       |

### Additional same-kind audit

- `buildTemplateLink`/`TemplateBuildResult` consumers were searched across `src` and `tests`. The Link Generator was the only UI consumer reading the success-only fields; the existing shortener test already narrows with `if (!built.ok) continue` before reading them.
- All opening-token regex copies were searched. The common helper, lifecycle test and QR test now share the same exported pattern.
- QR origin propagation was traced through both public route entry points, the interstitial, the notice, the collection request header and the aggregate QR-completion recorder. `openingPattern` is a test-side parser for the existing signed token, not a persisted business field; adding a duplicate schema/default/migration field would be incorrect.
- No additional 3.0.0 unused-import/unused-local issue was found in the targeted strict component check. The two previously reported preview values are now rendered, and `Observations` is now used as the collection payload type.
- No type/lint suppressions or configuration weakening were added.

### Environment limits on full checks

- Runtime remains Node `v22.16.0`; project engine requires `>=22.22.2`.
- A fresh `npm ci --engine-strict=false --ignore-scripts --no-audit --no-fund` attempt timed out after 300 seconds. npm logs show registry DNS failures (`EAI_AGAIN`) while fetching package tarballs; dependencies were not installed. The partial `node_modules` directory was removed before packaging.
- `npm run typecheck` could not start: `next: not found` (exit 127).
- `npm run lint` could not start: `eslint: not found` (exit 127).
- `npm run build` could not start: `next: not found` (exit 127).
- `npm run test:unit` could not start: `@playwright/test/cli.js` missing (exit 1).
- The full-project fallback `tsc --noEmit` was attempted, but absent Next/React/Node typings caused unresolved-module and cascading JSX diagnostics; it is not claimed as a valid full typecheck.
- QR/lifecycle Playwright tests and PostgreSQL integration were not executed. The judge must rerun `npm ci`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:unit` and the QR/lifecycle Playwright tests using Node `>=22.22.2` with registry access and the configured test database.

## Judge lint correction — same 3.0.0 release

### Exact corrections

| Judge rule / location                                               | File                                | Change                                                                                                                                         | Visible behavior                                                                                                                                                    |
| ------------------------------------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@next/next/no-html-link-for-pages` — two internal Cancel links     | `src/components/opening-notice.tsx` | Imported `Link` from `next/link`; replaced the normal Cancel `<a href="/">` and the `<noscript>` Cancel `<a href="/">` with `<Link href="/">`. | Both still navigate to `/`; normal Cancel retains `onClick={cancel}`, class names and “Cancel” copy. The no-script fallback still renders an anchor in server HTML. |
| `react/no-unescaped-entities` — two apostrophes in explanatory copy | `src/components/opening-notice.tsx` | Replaced both `host app's menu` JSX text occurrences with `host app&apos;s menu`.                                                              | The rendered apostrophe and all visible wording remain unchanged.                                                                                                   |

### Whole-codebase audit evidence

- Parsed all 188 `.ts`/`.tsx`/`.mts`/`.cts`/`.jsx` source and test files with the installed TypeScript parser: 0 parse diagnostics (including all 56 TSX/JSX files).
- JSX text-node scan for unescaped `"`, `'`, `>` and `}`: 0 findings.
- Raw literal internal-page anchor scan (`<a href="/...">` / single-quoted equivalents, excluding `/api/` route handlers): 0 findings.
- The two reported internal literal links were the only such findings; both are now Next.js `Link` elements.
- There are computed internal-route anchors in the admin pages (e.g. generated record/device/catalog URLs and pagination). These are not literal `href="/..."` instances. They are intentionally retained as native anchors because `next.config.ts` enables `typedRoutes: true` and `scripts/check-catalog-routes.mjs` explicitly asserts that computed route-string hrefs remain native anchors. Converting those to `Link` would violate the existing route-policy check or require unsafe route assertions. API CSV/JSON downloads, external HTTPS references, mailto links, app/browser destinations and the `#main` skip link are likewise correctly left as anchors because they are not internal page links.
- No ESLint suppression, lint-rule change, `tsconfig`/Next config change, cast, `any`, `ts-ignore` or feature removal was made.

### Checks actually run for this correction

| Check                                                                                                                                             | Result                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `node scripts/check-catalog-routes.mjs`                                                                                                           | PASS — 28 assertions; 56 TSX files scanned                |
| `node scripts/check-design-tokens.mjs`                                                                                                            | PASS — 2 CSS files                                        |
| `node scripts/check-link-template-seed.mjs`                                                                                                       | PASS — 52 templates, 65 nested fields, 52 SQL upsert rows |
| `node scripts/check-sql-bind-types.mjs`                                                                                                           | PASS — 167 source files, 126 parameterized templates      |
| `node scripts/check-contrast.mjs`                                                                                                                 | PASS — all configured WCAG pairs                          |
| `node scripts/check-device-research-safety.mjs`                                                                                                   | PASS                                                      |
| `node --test tests/app-link-detection.test.mjs`                                                                                                   | PASS — 13/13                                              |
| `node --experimental-strip-types --test tests/device-research-core.test.mjs tests/robots-policy.test.mjs tests/device-research-adapters.test.mjs` | PASS — 33/33, including TechAPI disabled-by-default       |
| TypeScript parser audit of TSX/JSX                                                                                                                | PASS — 56 files, 0 syntax diagnostics                     |
| JSX unescaped-entity scan                                                                                                                         | PASS — 0 findings                                         |
| Raw literal internal-page anchor scan                                                                                                             | PASS — 0 findings                                         |

### Checks unavailable in this environment

- Runtime: Node `v22.16.0`; package engine requires `>=22.22.2`.
- This extracted working tree has no `node_modules`; `npm run lint` exits 127 (`eslint: not found`), `npm run typecheck` exits 127 (`next: not found`), and `npm run build` exits 127 (`next: not found`).
- `npm run test:unit` exits 1 because `node_modules/@playwright/test/cli.js` is unavailable. `npm run format:check` and `npm run stylelint` also could not start because `prettier` and `stylelint` are not installed.
- The earlier judge reported BUILD PASS for the prior corrected ZIP. This lint-only correction changes one component's navigation element/import and JSX entity escaping only; no package, config, compiler, lint or build settings were changed. A new build was not executable in this environment, so no new build PASS is claimed. Judge should rerun `npm ci`, `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:unit` with Node `>=22.22.2` and working package-registry access.

## Judge Stylelint specificity correction — same 3.0.0 release

### Reported findings and source-order corrections

| Original location                                                              | Selector                                        | Earlier higher-specificity selector                                                                                                                                                                                                                    | Corrected location / order                                                                                                            |
| ------------------------------------------------------------------------------ | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/globals.css:1909`                                                     | `.app-link-detection-preview > div` — `(0,1,1)` | `.distribution li > div` — `(0,1,2)`; `.privacy-page .privacy-signal-list > div`, `.work-area .slug-capacity > div`, `.work-area .report-heading > div`, `.work-area .report-details > div`, and `.revision-list .revision-row > div` — each `(0,2,1)` | Moved to line 397, before `.distribution li > div` at line 402 and all later higher-specificity `div` selectors.                      |
| `src/app/globals.css:1937`                                                     | `.opening-choice-list .button` — `(0,2,0)`      | `.choice form .button` — `(0,2,1)` at original line 1430; `.choice > .button` was equal specificity `(0,2,0)` in the same grouped rule.                                                                                                                | Now line 1443. `.choice > .button` is retained separately at line 1436; `.choice form .button` is separated and follows at line 1460. |
| `src/app/globals.css:1980` (declaration inside selector at original line 1976) | `.opening-noscript-actions .button` — `(0,2,0)` | `.choice form .button` — `(0,2,1)` at original line 1430.                                                                                                                                                                                              | Now line 1453, before `.choice form .button` at line 1460.                                                                            |

The `.choice > .button` / `.choice form .button` selector list was split without changing either selector's declarations. This preserves the original equal-specificity order for `.choice > .button` (it remains before the moved visitor rules), while the higher-specificity `.choice form .button` rule follows them and continues to win whenever it matches. The opening notice's visitor links are in `.opening-choice-list` and `.opening-noscript-actions`, not inside `.choice` forms.

### Cascade equivalence and state review

- The app-preview direct-child rule now precedes `.distribution li > div`; the latter is more specific `(0,1,2)` than the moved preview selector `(0,1,1)` and therefore remains the winner if both were ever to match. The remaining higher-specificity privacy, slug-capacity, report and revision `div` selectors now follow the preview rule and remain more specific. In the actual markup, their parent classes are distinct from `.app-link-detection-preview`, so they do not style the preview's direct children.
- The visitor button rules retain all original declarations and their relative order. `.choice > .button` remains before them at equal specificity; `.choice form .button` remains more specific and now follows them. The actual visitor anchors are under `.opening-flow`, not `.choice` or `.report-actions`.
- No hover, focus, disabled, dark-mode, `@layer` or `@supports` rule was moved or changed. The global `.button:where(:hover)`, `:focus-visible`, and `button:disabled` rules remain unchanged. The visitor choices are anchors, so the native-button disabled selector does not apply to them.
- Both `prefers-reduced-motion` media blocks remain unchanged and in their original order relative to the `.opening-app-choice` and `.opening-app-choice.recommended` rules. The mobile `@media` rule containing `.report-actions > .button` is unchanged and remains in its original media context.
- A parser-based before/after comparison flattened selector lists and compared selectors, declaration names/values, `!important` flags, and at-rule contexts: 397 selector-rule entries before and after; 0 removed/changed entries; 0 added/changed entries; 0 CSS parse diagnostics. Only source order changed and the equivalent `.choice` selector list was split.

### Whole-CSS specificity audit

The project Stylelint glob covers exactly three CSS files: `src/app/globals.css`, `src/components/admin-login.module.css`, and `src/styles/tokens.css`.

A selector-specificity/source-order audit using CSS parsing and selector specificity reproduced exactly the three reported descending-specificity findings in the baseline. After the corrections it reports **0 descending-specificity findings across all three CSS files**. No additional same-kind instances were found. All three CSS files parse without diagnostics. No `stylelint-disable`, rule disable/downgrade, `!important` addition, specificity inflation, or config change was made.

### Checks actually run after the CSS correction

| Check                                                                                                                                             | Result                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Selector specificity/source-order audit, all `src/**/*.css`                                                                                       | PASS — 0 findings in 3 CSS files (baseline reproduced exactly 3 judge findings) |
| CSS syntax parse, all 3 CSS files                                                                                                                 | PASS — 0 parse diagnostics                                                      |
| CSS selector/declaration/at-rule equivalence                                                                                                      | PASS — 397 entries; 0 additions/removals/changes                                |
| `node scripts/check-design-tokens.mjs`                                                                                                            | PASS — 2 CSS files checked                                                      |
| `node scripts/check-catalog-routes.mjs`                                                                                                           | PASS — 28 assertions; 56 TSX files scanned                                      |
| `node scripts/check-link-template-seed.mjs`                                                                                                       | PASS — 52 templates, 65 nested fields, 52 SQL upsert rows                       |
| `node scripts/check-sql-bind-types.mjs`                                                                                                           | PASS — 167 source files, 126 parameterized templates                            |
| `node scripts/check-contrast.mjs`                                                                                                                 | PASS — all configured WCAG pairs                                                |
| `node scripts/check-device-research-safety.mjs`                                                                                                   | PASS                                                                            |
| `node --test tests/app-link-detection.test.mjs`                                                                                                   | PASS — 13/13                                                                    |
| `node --experimental-strip-types --test tests/device-research-core.test.mjs tests/robots-policy.test.mjs tests/device-research-adapters.test.mjs` | PASS — 33/33, including TechAPI exact-match and disabled-by-default checks      |

### Environment limitations

- Runtime is Node `v22.16.0`; `package.json` requires Node `>=22.22.2`. The initial `npm ci` was rejected by the repository's `engine-strict=true` setting (`EBADENGINE`). A retry with `npm_config_engine_strict=false npm ci --ignore-scripts --no-audit --no-fund` timed out after 180 seconds with npm registry DNS errors (`EAI_AGAIN`). The partial `node_modules` directory was removed before packaging.
- `npm run stylelint` was attempted and exited 127 (`stylelint: not found`); the actual Stylelint binary was unavailable. The parser-based specificity audit is reported separately and is not represented as an executed Stylelint pass.
- `npm run lint` exited 127 (`eslint: not found`); `npm run typecheck` exited 127 (`next: not found`); `npm run build` exited 127 (`next: not found`); `npm run test:unit` exited 1 because `@playwright/test/cli.js` was unavailable.
- The judge's BUILD PASS on the previous ZIP is acknowledged and not contradicted. This correction changes only `src/app/globals.css` plus release/test documentation and the checksum manifest; no application TypeScript/JavaScript, dependencies, package metadata, Next/ESLint/TypeScript configuration or build scripts changed. A new local build or actual Stylelint run is not claimed.

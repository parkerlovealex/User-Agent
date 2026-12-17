# 3.0.0 Judge Stylelint Specificity Correction Report

## Baseline

- Input archive: `CPA-Smartlink-Device-Intelligence-3.0.0-JUDGE-LINT-FIX.zip`
- Input archive size: 1,253,824 bytes
- Input SHA-256: `45cdb01fb1e32ba9cbf2fbcc075002aec5a92d5a5dad5ae2214dad1fa663cc40`
- Project version remains `3.0.0`.
- Judge-provided baseline build status: PASS.

## Corrected file

Only application source file changed: `src/app/globals.css`.

### Finding 1 — original line 1909

- Selector: `.app-link-detection-preview > div`
- Specificity: `(0,1,1)`.
- Earlier higher-specificity selectors with the same terminal `div` compound:
  - `.distribution li > div` — original line 396, `(0,1,2)`.
  - `.privacy-page .privacy-signal-list > div` — original line 1390, `(0,2,1)`.
  - `.work-area .slug-capacity > div` — original line 1508, `(0,2,1)`.
  - `.work-area .report-heading > div` — original line 1553, `(0,2,1)`.
  - `.work-area .report-details > div` — original line 1564, `(0,2,1)`.
  - `.revision-list .revision-row > div` — original line 1754, `(0,2,1)`; this was the latest earlier higher-specificity selector in the baseline audit.
- Correction: moved the unchanged rule to line 397, before `.distribution li > div` at new line 402 and all remaining higher-specificity `div` rules.
- Cascade proof: `.distribution li > div` is still more specific and now follows the moved selector; the other higher-specificity rules also follow and remain dominant. In the actual markup, those selectors target distribution rows, privacy signal cells, slug-capacity cards, report cells and revision history, not the app-link preview's direct children. The moved rule's declarations (`display`, `gap`, `min-width`) are byte-for-byte unchanged.

### Finding 2 — original line 1937

- Selector: `.opening-choice-list .button`
- Specificity: `(0,2,0)`.
- Earlier higher-specificity selector: `.choice form .button` — original line 1430, `(0,2,1)`, in a grouped rule with `.choice > .button`.
- Correction: moved the unchanged opening-choice rule to new line 1443. Split the former grouped `.choice > .button, .choice form .button` selector into two separate rules: `.choice > .button` remains at new line 1436, before the visitor rules, and `.choice form .button` is now at new line 1460, after the visitor rules.
- Cascade proof: the equal-specificity `.choice > .button` keeps its original relative order before the visitor selector. The higher-specificity `.choice form .button` remains the winner if it matches and now appears after the visitor rule. Actual visitor links are in `.opening-choice-list`, not inside `.choice` forms. Both split `.choice` rules retain the exact original declaration set.

### Finding 3 — original declaration line 1980

- Selector: `.opening-noscript-actions .button` (selector began at original line 1976)
- Specificity: `(0,2,0)`.
- Earlier higher-specificity selector: `.choice form .button` — original line 1430, `(0,2,1)`.
- Correction: moved the unchanged rule to new line 1453, before `.choice form .button` at new line 1460.
- Cascade proof: the higher-specificity form rule remains dominant if it matches. The actual no-script visitor links are inside `.opening-noscript-actions` in the opening notice, not inside `.choice` forms. All original declarations remain unchanged.

## Whole-codebase CSS audit

The `stylelint` script targets `src/**/*.css`, which resolves to:

1. `src/app/globals.css`
2. `src/components/admin-login.module.css`
3. `src/styles/tokens.css`

A CSS parser + selector-specificity/source-order audit reproduced exactly the three baseline judge findings, then reported zero descending-specificity findings after the correction across all three files. No additional same-kind issue was found.

A before/after declaration equivalence comparison flattened selector lists and compared selector text, declarations, `!important` flags and conditional at-rule context:

- Baseline selector-rule entries: 397
- Corrected selector-rule entries: 397
- Removed/changed selector-declaration-context entries: 0
- Added selector-declaration-context entries: 0
- CSS parse diagnostics: 0 before and after

Only source order changed; the grouped `.choice` selector was split into two equivalent selector rules with the same declarations. No declarations, property values, state rules or at-rule contexts changed.

### State and conditional-context review

- No affected selector contains `:hover`, `:focus`, `:focus-visible`, `:disabled` or other pseudo-state logic.
- Global `.button:where(:hover)`, `:focus-visible` and `button:disabled` rules are unchanged.
- The visitor choices are anchors; the native `button:disabled` rule does not match them.
- Both `prefers-reduced-motion` media blocks remain unchanged and in their original order relative to `.opening-app-choice` and `.opening-app-choice.recommended`.
- The responsive `.report-actions > .button` rule remains in its original `@media (max-width: 1000px)` context and is for a different component.
- The stylesheet has no `@layer`, `@supports`, dark-mode selector or `prefers-color-scheme` context affecting these rules.
- The app preview's remaining container, label, code and select rules remain in their original position. Only its direct-child `div` rule moved.

## No weakening

- No Stylelint rule was disabled, downgraded or reconfigured.
- No stylelint-disable comments were added.
- No `!important` declaration was added.
- No specificity inflation or selector workaround was added.
- No app component, markup, dependency, lockfile, package version, build configuration or TypeScript/ESLint configuration changed.
- Version remains `3.0.0`; all app-link, QR, previous judge fixes and TechAPI behavior remain untouched.

## Checks actually run

Passed:

- CSS specificity/source-order audit: 0 findings across all 3 CSS files (baseline audit reproduced exactly 3 reported findings).
- CSS syntax parse: 0 diagnostics across all 3 CSS files.
- CSS declaration/context equivalence: 397 entries before and after; zero added/removed/changed entries.
- Design-token audit: PASS.
- Catalog/navigation route audit: PASS — 28 assertions, 56 TSX files.
- Link-template seed audit: PASS — 52 templates, 65 nested fields, 52 SQL upsert rows.
- SQL bind audit: PASS — 167 files, 126 parameterized templates.
- WCAG contrast audit: PASS.
- Device-research safety audit: PASS.
- App-link tests: 13/13 PASS.
- Device-research/robots tests: 33/33 PASS, including TechAPI disabled-by-default.

Not run successfully:

- Node runtime: `v22.16.0`; project requires `>=22.22.2`.
- `npm ci` was first rejected by `engine-strict=true` (`EBADENGINE`). A retry with engine-strict disabled timed out after 180 seconds because npm registry requests failed with `EAI_AGAIN`.
- `npm run stylelint`: exit 127, `stylelint: not found`.
- `npm run lint`: exit 127, `eslint: not found`.
- `npm run typecheck`: exit 127, `next: not found`.
- `npm run build`: exit 127, `next: not found`.
- `npm run test:unit`: exit 1, Playwright CLI unavailable.

The previous judge BUILD PASS is acknowledged. No new local build or actual Stylelint PASS is claimed. The judge should rerun `npm ci`, `npm run stylelint`, `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:unit` using Node `>=22.22.2` with working npm registry access.

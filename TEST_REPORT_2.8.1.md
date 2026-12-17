# Test report — CPA Smartlink 2.8.1 compact app-drawer picker

## Build basis and scope

- **Version:** 2.8.1
- **Baseline:** user-uploaded `CPA-Smartlink-Device-Intelligence-2.8.0-final6.zip`
- **Scope:** template/icon picker tile presentation only, plus version metadata, documentation and regression assertions.
- **Production:** no database migration, deployment, external service, API, or production configuration was changed.

## UI changes

1. Template picker cells are now uniform **96 × 96 CSS px** tiles.
2. Icon wells are **48 × 48 CSS px**.
3. Tile labels are a single line with clean ellipsis truncation. The full template name remains available through the button's accessible name, `title`, and the selected-item heading.
4. Per-tile `Web`, `Fallback`, `Verified`, and `Unverified` status text has been removed. The selected-item evidence line remains and is the only place the selected template's status is displayed.
5. Each category remains its own non-wrapping horizontal-scroll row. The category filter remains horizontally scrollable.
6. Selected state is shown with the brand outline and subtle surface tint. Hover no longer translates the tile; selected styling does not change the tile's dimensions or position.
7. Search, category filtering, selected-item fields, generated-link preview, and Copy/Test/Use actions retain their existing behavior and handlers.

## Regression coverage added

`tests/public-cross-browser.spec.ts` extends the existing category-row test to assert:

- nine populated categories remain separate horizontal scroll rows;
- each picker tile is 96 × 96 CSS px;
- each icon well is 48 × 48 CSS px;
- labels use one-line ellipsis truncation;
- no status element is rendered inside a tile;
- full template names remain available as accessible names and `title` values;
- selecting the Android browser tile preserves its exact bounding-box position and dimensions;
- the selected-item evidence/status line remains visible.

The existing checks for category scrolling and brand SVG icons remain in place. Existing search/selection/preview transfer coverage remains in the suite.

## Exact changed files

1. `package.json` — version 2.8.1.
2. `package-lock.json` — root package version metadata 2.8.1; dependency versions unchanged.
3. `README.md` — 2.8.1 heading and compact-picker release notes.
4. `src/components/link-generator.tsx` — remove per-tile status text; retain full name through accessible name and title.
5. `src/app/globals.css` — compact fixed-size app-drawer tiles, 8px row gap, one-line ellipsis, no hover translation, stable selected outline.
6. `src/styles/tokens.css` — tile width/height 96px; icon well 48px.
7. `tests/public-cross-browser.spec.ts` — compact tile, accessibility, no-status, horizontal-scroll and no-shift assertions.
8. `TEST_REPORT_2.8.1.md` — this report.
9. `SHA256SUMS.txt` — regenerated project checksums.

All other project files are byte-identical to the supplied 2.8.0-final6 ZIP.

## Verification actually run

| Check                                              | Result                                                  |
| -------------------------------------------------- | ------------------------------------------------------- |
| TypeScript parser — `link-generator.tsx`           | PASS — 0 parse diagnostics                              |
| TypeScript parser — `public-cross-browser.spec.ts` | PASS — 0 parse diagnostics                              |
| PostCSS parse — `src/app/globals.css`              | PASS                                                    |
| `node scripts/check-design-tokens.mjs`             | PASS                                                    |
| `node scripts/check-catalog-routes.mjs`            | PASS — 28 assertions                                    |
| `node scripts/check-link-template-seed.mjs`        | PASS — 52 templates, 65 nested fields, 52 SQL seed rows |
| `node scripts/check-sql-bind-types.mjs`            | PASS — 164 source files, 124 parameterized templates    |
| `node scripts/check-contrast.mjs`                  | PASS — all configured contrast pairs                    |
| `node scripts/check-device-research-safety.mjs`    | PASS                                                    |
| `npm run test:device-research`                     | PASS — 27/27                                            |

## Checks not run

The environment reports **Node v22.16.0 / npm 10.9.2**. The project requires Node `>=22.22.2` and npm `>=10.9.0`.

- `npm ci` was rejected by the environment's strict engine setting because Node is below the declared minimum.
- A retry with `--engine-strict=false --prefer-offline` timed out before dependency installation completed. The partial `node_modules` directory was removed and is not included in the deliverable.
- Consequently, ESLint, Prettier format-check, full TypeScript typecheck, Stylelint, Next.js build, and Playwright browser projects were **not run**.
- The new Playwright regression assertions are present in the source, but no browser pass is claimed.

A full verification run should use Node `>=22.22.2`, install dependencies with `npm ci`, and execute the project's `npm run check`, `npm run build`, and cross-browser `npm run test:e2e` suite.

## Integrity

`SHA256SUMS.txt` was regenerated from the final project files. The deliverable ZIP is checked for archive integrity, root-level `package.json`, absence of a wrapper directory, and every checksum entry is verified against the exact archived file bytes. The final ZIP SHA-256 and size are provided with the download.

## Owner addition — current app-icon refresh (same 2.8.1 build)

### Scope and icon audit

The picker has 32 `BrandAppIconName` values and 32 corresponding inline-SVG switch cases. All 32 were audited against current publisher-provided Google Play/App Store listing artwork and primary brand-resource pages checked on 2026-12-17.

- **27 icon compositions updated:** Amazon, Facebook, Google Maps, Instagram, Messenger, Netflix, Reddit, Signal, Slack, Snapchat, SoundCloud, Steam, Teams, TikTok, Twitch, Uber, Viber, WhatsApp, Waze, Spotify, X, Google Play, Zoom, Notion, YouTube, Chrome, and Apple Maps.
- **5 retained as current:** LinkedIn, Discord, Pinterest, Telegram, and App Store.
- No brand icon case was removed or added; 32/32 remain.
- All marks remain local inline SVGs. No remote `src`, external `href`, hotlinked image, or icon-font dependency was introduced.
- The existing 32×32 SVG viewBox and 48px icon wells are retained. The icon vectors remain crisp at the compact picker size.
- The tile has no `Fallback`, `Unverified`, `Verified`, or other status text; the selected-template status/evidence line remains in the selected-item area only.
- `link-generator.tsx`, CSS, tokens, catalog, seeds, migrations, search, categories, selection, form, preview and Copy/Test/Use handlers are byte-identical to the previous 2.8.1 package.

The exact per-icon before/after notes, retained-icon evidence, source links and brand-asset caveat are in `ICON_AUDIT_2.8.1.md`.

### Asset provenance and permission note

The current store listing images and primary brand resources were used as visual references. The project embeds locally authored SVG recreations, not the original official downloadable vector files. Some brands (including TikTok, Signal, Snap and Meta) restrict brand asset use to their approved packs and/or require permission; visual matching does not grant permission or imply affiliation. `ICON_AUDIT_2.8.1.md` records this limitation and the relevant brand rules. Before public/commercial distribution, use the official asset downloads only after satisfying each brand's requirements.

### Exact files changed in this icon-refresh pass

1. `src/components/brand-app-icon.tsx` — updated 27 icon SVG compositions; 5 retained.
2. `ICON_AUDIT_2.8.1.md` — full 32-icon audit, sources and permission caveat.
3. `TEST_REPORT_2.8.1.md` — this verification update.
4. `SHA256SUMS.txt` — regenerated for the refreshed package.

No package version, dependency, lockfile, migration, application behavior, CSS, template catalogue or test assertion changed in this pass.

### Icon-refresh verification actually run

| Command / check                                                                  | Actual result                                                          |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| TypeScript `transpileModule` / TSX parser on `src/components/brand-app-icon.tsx` | PASS — 0 syntax diagnostics                                            |
| Brand type-to-switch audit                                                       | PASS — 32 names, 32 cases, no missing or extra case                    |
| External image/URL audit of `brand-app-icon.tsx`                                 | PASS — 0 external `href`/`src` references                              |
| `node scripts/check-design-tokens.mjs`                                           | PASS                                                                   |
| `node scripts/check-catalog-routes.mjs`                                          | PASS — 28 assertions                                                   |
| `node scripts/check-link-template-seed.mjs`                                      | PASS — 52 templates, 65 nested fields, 52 SQL upsert rows              |
| `node scripts/check-sql-bind-types.mjs`                                          | PASS — 164 source files, 124 parameterized templates                   |
| `node scripts/check-contrast.mjs`                                                | PASS — all configured pairs                                            |
| `node scripts/check-device-research-safety.mjs`                                  | PASS                                                                   |
| `npm run test:device-research`                                                   | PASS — 27/27                                                           |
| Source check for picker status placement                                         | PASS — no status text in tile; selected-template evidence line remains |

### Full-toolchain checks unavailable in this environment

The actual commands were attempted after the icon edits:

| Command                      | Actual result                                                                                                         |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`               | Exit 127 — `eslint: Permission denied`                                                                                |
| `npm run typecheck`          | Exit 127 — `next: Permission denied` before `tsc`                                                                     |
| `npm run build`              | Exit 127 — `next: Permission denied`                                                                                  |
| `npm run test:e2e -- --list` | Exit 1 — missing `node_modules/@playwright/test/cli.js`                                                               |
| `npm run check`              | Exit 127 — source checks and 27/27 device-research tests completed, then lint failed with `eslint: Permission denied` |

Available Node is `v22.16.0`; the package requires `>=22.22.2`. The extracted project has no complete `node_modules` installation. No full lint, full typecheck, Next.js build, or Playwright run is claimed.

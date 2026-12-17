# Test report — 2.8.0

## Checks that passed in the available environment

| Command / check                                 | Result                                                                                                                                                  |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node scripts/check-design-tokens.mjs`          | PASS — 2 CSS files checked; approved design-token scales and raw-value policy satisfied                                                                 |
| `node scripts/check-catalog-routes.mjs`         | PASS — 28 assertions; 56 TSX files scanned                                                                                                              |
| `node scripts/check-link-template-seed.mjs`     | PASS — 52 catalogue templates, 65 nested fields and 52 SQL seed rows matched across migrations 0017–0019                                                |
| `node scripts/check-sql-bind-types.mjs`         | PASS — 165 source files; 124 parameterized SQL templates                                                                                                |
| `node scripts/check-contrast.mjs`               | PASS — all configured WCAG contrast pairs                                                                                                               |
| `node scripts/check-device-research-safety.mjs` | PASS                                                                                                                                                    |
| `npm run test:device-research`                  | PASS — 27 passed, 0 failed                                                                                                                              |
| App-template builder smoke tests                | PASS — all 16 original templates, 35 popular-app templates and the WhatsApp share-link template built and passed destination inspection                 |
| Fallback selection helper smoke tests           | PASS — 3/3 HTTPS/custom-URI fallback cases                                                                                                              |
| TypeScript `transpileModule` syntax check       | PASS — 8 changed TS/TSX files, zero syntax diagnostics                                                                                                  |
| CSS parser/source-order audit                   | PASS — 382 qualified selectors inspected; zero CSS parse errors; zero potential same-context descending-specificity pairs with overlapping declarations |
| ZIP/checksum validation                         | See final archive report; performed after archive creation                                                                                              |

## Dependency-backed checks attempted but blocked

The available runtime is Node `v22.16.0` and npm `10.9.2`. The project requires Node `>=22.22.2` and npm `>=10.9.0`. Only Node 22.16.0 is installed; no nvm/Volta/asdf/n alternative was found. The project has no installed `node_modules`, and the npm cache contains none of the required Next.js, Playwright or Stylelint packages.

| Command                | Exact result                                                                                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`        | Exit 127 — design tokens, route policy, seed checker, SQL bind audit, contrast, device-research safety and 27/27 device-research tests passed; stopped at `eslint: Permission denied` |
| `npm run typecheck`    | Exit 127 — `next: Permission denied`                                                                                                                                                  |
| `npm run build`        | Exit 127 — `next: Permission denied`                                                                                                                                                  |
| `npm run test:unit`    | Exit 1 — missing `node_modules/@playwright/test/cli.js`                                                                                                                               |
| `npm run test:local`   | Exit 1 — missing package `pg`                                                                                                                                                         |
| `npm run format:check` | Exit 127 — `prettier: Permission denied`                                                                                                                                              |
| `npm run stylelint`    | Exit 127 — `stylelint: Permission denied`                                                                                                                                             |
| `npm ci --offline`     | Exit 1 — `EBADENGINE`; Node 22.16.0 does not satisfy the project's `>=22.22.2` engine requirement                                                                                     |

No full TypeScript typecheck, Next.js production build, Playwright suite, PostgreSQL migration integration test, Prettier check or official Stylelint run is claimed as passed.

## Required owner staging verification

1. Use Node 22.22.2+ and npm 10.9+; run `npm ci`.
2. Run `npm run check`, `npm run build`, `npm run test:unit` and `npm run test:local`.
3. Apply migrations 0018–0019 on a disposable PostgreSQL database and confirm 19 ledger entries and 52 enabled/published templates.
4. Verify the category filter is one horizontal row and each populated category has one horizontally scrollable app-icon row on mobile.
5. Test representative app links on physical Android and iOS devices. Until then, retain the displayed fallback-only/not-verified labels.
6. Confirm the three-second app-name/destination notice, cancel-before-countdown behavior, HTTPS fallback, Viber fallback, and shortener creation end to end.

No production database, Vercel, GitHub, DNS or live Smartlink deployment was modified during this work.

## Follow-up audit: WhatsApp share link and CSS overflow shorthand

- The two horizontal-scroll rows now use `overflow: auto hidden;`, which preserves `overflow-x: auto` and `overflow-y: hidden` behavior while satisfying the shorthand requirement. In the final CSS this is line 985 under `.link-category-list` and line 1033 under `.link-template-grid`. No other `overflow-x`/`overflow-y` longhand pairs remain in `src/app/globals.css`.
- WhatsApp handoff uses the documented `https://wa.me/?text=<encoded HTTPS URL>` click-to-chat route. It pre-fills a link for the user to send; it does not force an arbitrary page into WhatsApp's in-app browser. The template is `fallback-only`, with the original HTTPS destination retained as the website fallback.
- Follow-up seed audit: 52 templates, 65 fields and 52 SQL upsert rows across migrations 0017–0019.
- See the round-two release verification for the commands actually run; official Stylelint remains unverified if the local executable is unavailable.

## Round-two owner addition and CSS shorthand verification

| Command / check                                                                                                                                                   | Actual result                                                                                                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `node scripts/check-link-template-seed.mjs`                                                                                                                       | PASS — 52 catalogue templates, 65 fields and 52 migration rows matched across migrations 0017–0019; WhatsApp route, fallback and ledger registration checked |
| `tsc --strict --noEmit --target ES2022 --module ESNext --moduleResolution bundler --lib ES2022,DOM,DOM.Iterable src/lib/validation.ts src/lib/universal-links.ts` | PASS — focused typecheck of the changed link-builder module                                                                                                  |
| Compiled `universal-links.ts` builder smoke test                                                                                                                  | PASS — HTTPS-only input, `wa.me/?text=` output, WhatsApp app label, auto-launch metadata and original-URL fallback                                           |
| CSS parser audit                                                                                                                                                  | PASS — zero syntax errors; both horizontal-scroll rows use `overflow: auto hidden`; no `overflow-x`/`overflow-y` longhand pairs remain                       |
| `npm run stylelint`                                                                                                                                               | NOT RUNNABLE — exit 127, `stylelint: Permission denied`; no installed `node_modules` or executable was available                                             |
| Full `npm run check` / full Next typecheck / production build                                                                                                     | Not claimed as passed; dependency-backed tooling is unavailable in this environment                                                                          |

The official WhatsApp Help Center documents `https://wa.me/?text=<url-encoded-message>` as a click-to-chat route that opens a contact list with a prefilled message. It does not document a URL that forces an arbitrary HTTPS destination directly into WhatsApp's in-app browser. The new template therefore remains `fallback-only`: the user must choose a contact and send the link, and the original HTTPS destination is retained as the website fallback.

## Exact round-two environment results

- `npm run check`: exit 127. All script-based checks and `test:device-research` (27/27) passed; the pipeline stopped at `npm run lint` with `eslint: Permission denied`.
- `npm run stylelint`: exit 127 — `stylelint: Permission denied`. No `node_modules` directory or global Stylelint executable is installed, so an official Stylelint PASS is not claimed.
- `npm run typecheck`: exit 127 — `next: Permission denied`.
- `npm run build`: exit 127 — `next: Permission denied`.
- `npm run test:unit`: exit 1 — missing `node_modules/@playwright/test/cli.js`.
- `npm run test:local`: exit 1 — missing package `pg`.
- Focused strict TypeScript check of `src/lib/validation.ts` and `src/lib/universal-links.ts`: PASS.
- TypeScript syntax transpilation of `src/lib/universal-links.ts`, `src/app/api/shortener/route.ts`, `tests/shortener.spec.ts` and `tests/public-cross-browser.spec.ts`: PASS, zero syntax diagnostics.
- Runtime smoke test of WhatsApp URL generation, template inference, WhatsApp app-name mapping, auto-launch metadata, HTTPS-only validation and original-destination fallback: PASS.

## Round 3 judge fix — Playwright strict locator uniqueness

### Changes

- The all-category Link Generator renders one `.link-template-grid` per populated category. The all-category view has nine populated categories. The public-cross-browser test now asserts exactly nine category sections and nine grids, inspects all nine with `evaluateAll`, verifies every grid is visible and horizontally scrollable, and checks all nine category-specific accessible group names in order. It no longer calls a single-element visibility assertion on the multi-element grid locator.
- The generated URL input now receives the accessible name `Generate ${field.label}` when its field id is `url`. Its visible label text remains unchanged.
- The public URL Shortener destination input now has the accessible name `URL Shortener Destination URL`. Its visible label remains `Destination URL`.
- Public homepage tests now use exact accessible names for the correct field. WhatsApp's generated input is `Generate HTTPS destination URL`; the URL Shortener field is `URL Shortener Destination URL`.
- Workflow visitor tests use the URL Shortener accessible name. Admin create/edit tests retain `Destination URL`, but those locators are scoped to their named Create/Edit Smartlink forms and remain unambiguous.
- No visual styles or CSS were changed.

### Locator before / after

| Target              | Before                                                       | After                                                                                                         |
| ------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| All category grids  | `.link-template-grid` treated as one visible element         | Assert 9 category sections + 9 grids; inspect all nine; assert unique category group names                    |
| Generate URL field  | `getByLabel("Destination URL")` / template field label alone | `getByLabel("Generate Website URL")` for Website; `getByLabel("Generate HTTPS destination URL")` for WhatsApp |
| URL Shortener field | `getByLabel("Destination URL")`                              | `getByLabel("URL Shortener Destination URL", { exact: true })`                                                |

### Audit and execution

- All test specs were searched for `.link-template-grid` and destination URL label locators. The only remaining `Destination URL` locators in workflow tests are scoped to the named admin create/edit forms.
- Test inventory unchanged: 18 test files and 128 test declarations before and after. No test was removed, skipped, or marked fixme. No `.first()` was added to the affected tests.
- Source/JSX structure audit: PASS. The Link Generator and URL Shortener render in separate sibling sections; their URL inputs have distinct explicit accessible names. The category source has nine populated categories and each category section renders one grid with its own `aria-label`.
- Runtime catalogue audit: PASS. The compiled `LINK_CATEGORIES` and `LINK_TEMPLATES` data produces exactly nine populated categories in the asserted order; all four URL-field templates produce the expected `Generate …` accessible-name prefix.
- TypeScript/TSX syntax transpilation: PASS for both changed components and both changed test specs; zero syntax diagnostics.
- Available project checks: link-template seed checker PASS (52 templates / 65 fields / 52 seed rows), design tokens PASS, catalog routes PASS (28 assertions), SQL bind types PASS, WCAG contrast PASS, device-research safety PASS, and device-research tests PASS (27/27).
- Affected Playwright execution attempted with `npm run test:e2e -- --project=chromium tests/public-cross-browser.spec.ts tests/workflow.spec.ts`. It exited 1 because `node_modules/@playwright/test/cli.js` is missing. The affected browser tests therefore were not executed, and no Playwright PASS is claimed.
- A live rendered-browser DOM inspection was not possible without the Playwright/Next dependencies. Uniqueness was verified by inspecting the component JSX, workspace composition, field labels, category rendering loop, and the exact test locators; this is a source-structure verification, not a live browser run.

## Round-four judge fix: cross-browser category-row geometry

- Replaced every `CSSStyleDeclaration` camelCase read in the 2.8 browser specs with `getComputedStyle(element).getPropertyValue(...)` using kebab-case CSS property names. The test suite contains no remaining `style.flexWrap`, `style.overflowX`, `style.overflowY`, `style.flexDirection`, `style.whiteSpace`, `style.columnGap`, `style.paddingTop` or `style.paddingBottom` reads.
- The category filter still asserts computed `flex-wrap: nowrap` and `overflow-x: auto`.
- All nine category grids still assert exact computed `flex-wrap: nowrap`, `display: flex` and `overflow-x: auto`.
- Added per-grid geometry assertions: every category has at least one tile; all tile bounding-rectangle tops match within 1.5 CSS pixels; grid height fits one tile row plus vertical padding; `scrollWidth >= clientWidth`; and when the measured sum of tile widths plus flex gaps exceeds the client width, `scrollWidth` must be strictly greater than `clientWidth`.
- Existing source CSS already sets `.link-template-grid { display: flex; flex-wrap: nowrap; overflow: auto hidden; }`. No CSS change was needed, avoiding visual/layout changes.
- Audit of all `tests/` files found no other computed-style camelCase reads; the only `getComputedStyle` calls are in `tests/public-cross-browser.spec.ts`, and all CSS properties are now read with `getPropertyValue`.

### Execution status

Attempted the affected test across Chromium, Firefox, WebKit, Android and iOS projects:

`npm run test:e2e -- --project=chromium --project=firefox --project=webkit --project=android --project=ios tests/public-cross-browser.spec.ts`

Result: **exit 1 before test discovery** — `Cannot find module '.../node_modules/@playwright/test/cli.js'`. The project has no `node_modules` directory in this environment; Node is v22.16.0 while `package.json` requires Node `>=22.22.2`. Therefore no browser project was executed and no browser-specific PASS is claimed.

`node scripts/check-link-template-seed.mjs`: PASS — 52 templates, 65 nested fields and 52 SQL rows matched across migrations 0017–0019.

`node --check scripts/check-link-template-seed.mjs`: PASS.

`node --check tests/support/local-postgres.mjs`: PASS.

`typescript.transpileModule` syntax check of `tests/public-cross-browser.spec.ts`: PASS — zero syntax diagnostics. This is not a substitute for running Playwright or a full project typecheck.

## Round-five judge fix — public QR shortener creation across browser projects

### Diagnosis and confirmed evidence

- The original public shortener rate-limit key was only run-scoped: `playwright:<run UUID>:public-shortener-create:<client IP>`. It did not include the Playwright project, worker or test identity.
- In the ordinary Playwright app server on `127.0.0.1:3000`, `VERCEL` is not `"1"`, so `getClientIp()` intentionally returns `null`. Chromium, Firefox, WebKit, Android and iOS therefore all used the same `unknown` client-IP bucket inside one test run. This shared identity is confirmed by `src/lib/request-security.ts`, `src/lib/rate-limit.ts` and `playwright.config.ts`.
- The prior QR test waited only for the success heading. It did not capture the POST response, so the historical failure report cannot establish whether that particular iOS request received HTTP 429 or whether the submit event never fired. The structural shared-bucket flaw is confirmed; the exact historical failure mechanism is not recoverable from the old test output.
- A destination/custom-code collision is not indicated by the QR test source: it creates a destination containing `randomUUID()` and supplies no custom alias. Other public-shortener tests use random UUID aliases or generated slugs.
- The public form already renders API failures in a visible `role="alert"`; the previous QR test did not inspect it when the success heading timed out.

### Fixes

- Added a deterministic test-only scope containing Playwright project, test ID, repeat index, retry, worker index and parallel index. The same scope is applied to browser `/api/shortener*` requests and the test `APIRequestContext`.
- The manually created visitor context in `workflow.spec.ts` now applies the same scoped header only to same-origin shortener API requests.
- The create, availability and abuse-report rate-limit buckets use this test scope. The per-test reset helper clears the matching scoped keys.
- The server accepts the scope header only when `SMARTLINK_TEST_MODE=1`. Missing/invalid test scopes fail closed. In production, the header is ignored and rate-limit keys remain unchanged. Production limits are unchanged: 25 creates per 15 minutes, 45 availability checks per minute, and 10 reports per hour. No bypass or raised limit was added.
- `PublicShortenerForm` marks its form `data-hydrated="true"` from its client effect and exposes `aria-busy`. This is a DOM readiness marker only; it introduces no state update and no visual change.
- The QR test waits for hydration and an enabled submit button, scrolls the button into view, uses a touch tap in touch projects and a click otherwise, then waits for the actual POST response. It asserts HTTP 201 and validates the response body before retaining the success-heading and QR assertions. If no POST occurs, its failure message includes project, hydration state, button enabled state and visible form error. Non-201 responses include the HTTP status and response body in the assertion message.
- Added a cross-project 429 test proving the form surfaces the server error in its visible alert instead of leaving the user without feedback.
- Audited all shortener creation call sites in `public-cross-browser.spec.ts`, `workflow.spec.ts`, `database.spec.ts` and `qr-workflow.spec.ts`. Browser-page calls use the scoped page route; the manually created workflow visitor uses its own scoped route; API fixture calls use the scoped `request` context. No unscoped shortener-create test call site remains.

### Exact changed files

1. `src/lib/rate-limit.ts`
2. `src/app/api/shortener/route.ts`
3. `src/app/api/shortener/availability/route.ts`
4. `src/app/api/shortener/report/route.ts`
5. `src/components/public-shortener-form.tsx`
6. `tests/support/public-shortener-rate-limit.ts`
7. `tests/helpers.ts`
8. `tests/rate-limit.spec.ts`
9. `tests/workflow.spec.ts`
10. `tests/public-cross-browser.spec.ts`
11. `TEST_REPORT_2.8.0.md`
12. `SHA256SUMS.txt` (regenerated for the release ZIP)

### Verification results

| Command/check                                                                     | Actual result                                                                                                    |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `node scripts/check-design-tokens.mjs`                                            | PASS                                                                                                             |
| `node scripts/check-catalog-routes.mjs`                                           | PASS — 28 assertions                                                                                             |
| `node scripts/check-link-template-seed.mjs`                                       | PASS — 52 templates, 65 nested fields, 52 seed rows                                                              |
| `node scripts/check-sql-bind-types.mjs`                                           | PASS — 164 source files, 124 parameterized templates                                                             |
| `node scripts/check-contrast.mjs`                                                 | PASS — all configured contrast pairs                                                                             |
| `node scripts/check-device-research-safety.mjs`                                   | PASS                                                                                                             |
| `npm run test:device-research`                                                    | PASS — 27/27                                                                                                     |
| TypeScript `transpileModule` on all 10 changed TS/TSX files                       | PASS — zero syntax diagnostics; not a full typecheck                                                             |
| Runtime smoke test of rate-limit scope keys/header validation/production immunity | PASS                                                                                                             |
| Runtime smoke test of generated project/test/worker scope                         | PASS — deterministic and distinct by project/worker                                                              |
| Test inventory audit                                                              | 125 baseline test declarations → 128; three tests added, no test files removed, no new skip/fixme                |
| `npm run test:e2e -- --project=ios tests/public-cross-browser.spec.ts`            | NOT RUN — exit 1 before test discovery; missing `node_modules/@playwright/test/cli.js`                           |
| Cross-browser Playwright command for Chromium/Firefox/WebKit/Android/iOS          | NOT RUN — same missing Playwright CLI                                                                            |
| `npm run test:unit`                                                               | NOT RUN — exit 1; missing `node_modules/@playwright/test/cli.js`                                                 |
| `npm run typecheck`                                                               | NOT RUN — exit 127; `next: not found`                                                                            |
| `npm run build`                                                                   | NOT RUN — exit 127; `next: not found`                                                                            |
| `npm run check`                                                                   | Partial — all script checks and 27/27 device-research tests passed; exit 127 at lint because `eslint: not found` |

The available Node is `v22.16.0`; the project requires `>=22.22.2`. No other qualifying Node installation was found, and the npm cache has no Next.js, Playwright, ESLint or Stylelint packages. Browser execution and full typecheck/build remain unverified in this environment. No production database, deployment, rate-limit threshold or production environment setting was changed.

## Round-six judge fix — Playwright fixture lint / unused fixture binding

### Root cause and source correction

In `tests/helpers.ts`, the custom Playwright `page` fixture used the callback parameter name `use` and invoked `await use(page)`. The React Hooks ESLint rule interprets a bare identifier named `use` as a hook-like call even though this is Playwright's fixture-provider callback. Renamed the callback parameter to `provide` and updated the invocation to `await provide(page)`. Playwright's fixture lifecycle and the provided `page` value are unchanged.

The shared `test.beforeEach` callback destructured `{ request }` but never read it. The hook only resets the admin login buckets and the current test's scoped public shortener buckets. Removed that unused fixture binding by using `async (...[, testInfo])`, which skips Playwright's first callback argument and retains its second `TestInfo` argument with contextual typing. The custom `request` fixture itself remains defined and still creates an authenticated API context with `x-smartlink-test-public-shortener-scope`.

### Repository audit

- Scanned all test `.ts`, `.tsx`, `.js` and `.mjs` sources for non-hook declarations/calls named `use` and for `useX`-named identifiers. No other hook-like non-React identifiers were found. `testInfo.project.use` references are Playwright project configuration properties, not hook calls.
- Scanned all TypeScript sources with the project's `noUnusedLocals` / `noUnusedParameters` settings through the available global TypeScript compiler. The incomplete compiler run emitted no TS6133/TS6192/TS6196 unused-symbol diagnostics. This is not a full typecheck because project dependencies and their type declarations are absent.
- Reviewed the other `beforeEach` callbacks that destructure `request`; each uses it to call `authenticateAdmin`. No other unused `request` fixture destructuring was found.
- No ESLint suppressions, TypeScript suppressions, `any` casts, rule/config changes, tsconfig changes or test assertion changes were made.

### Exact source diff

```diff
- page: async ({ page, baseURL }, use, testInfo) => {
+ page: async ({ page, baseURL }, provide, testInfo) => {
...
-    await use(page);
+    await provide(page);
...
- test.beforeEach(async ({ request }, testInfo) => {
+ test.beforeEach(async (...[, testInfo]) => {
```

### Round-six verification results

| Command / check                                                                                                | Actual result                                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node scripts/check-design-tokens.mjs`                                                                         | PASS                                                                                                                                                                              |
| `node scripts/check-catalog-routes.mjs`                                                                        | PASS — 28 assertions                                                                                                                                                              |
| `node scripts/check-link-template-seed.mjs`                                                                    | PASS — 52 templates, 65 nested fields, 52 seed rows                                                                                                                               |
| `node scripts/check-sql-bind-types.mjs`                                                                        | PASS — 164 source files, 124 parameterized templates                                                                                                                              |
| `node scripts/check-contrast.mjs`                                                                              | PASS                                                                                                                                                                              |
| `node scripts/check-device-research-safety.mjs`                                                                | PASS                                                                                                                                                                              |
| `npm run test:device-research`                                                                                 | PASS — 27/27                                                                                                                                                                      |
| TypeScript `transpileModule` on `tests/helpers.ts`                                                             | PASS — zero syntax diagnostics                                                                                                                                                    |
| Contextual typing check for `async (...[, testInfo])` with `strict`, `noUnusedLocals` and `noUnusedParameters` | PASS                                                                                                                                                                              |
| Repo-wide hook-like identifier audit                                                                           | PASS — no other non-hook `use` declaration/call or use-prefixed test helper                                                                                                       |
| Round 5 rate-limit isolation preservation                                                                      | PASS — route injection, API request fixture, project/test/worker scope, reset helper, production code and thresholds unchanged                                                    |
| `npm run lint`                                                                                                 | NOT RUNNABLE — exit 127, `eslint: Permission denied`                                                                                                                              |
| `npm run typecheck`                                                                                            | NOT RUNNABLE — exit 127, `next: Permission denied` before `tsc`                                                                                                                   |
| `npm run build`                                                                                                | NOT RUNNABLE — exit 127, `next: Permission denied`                                                                                                                                |
| `npm run check`                                                                                                | Partial — all source checks and 27/27 device-research tests passed; exit 127 at lint (`eslint: Permission denied`)                                                                |
| `tsc --noEmit --pretty false --incremental false`                                                              | Exit 2 — 4,029 diagnostics due missing Next.js, React, Node and Playwright modules/type declarations and cascading JSX/implicit-any errors; zero TS6133/TS6192/TS6196 diagnostics |
| `npm run test:e2e -- --project=ios tests/public-cross-browser.spec.ts`                                         | NOT RUN — exit 1, missing `node_modules/@playwright/test/cli.js`                                                                                                                  |
| `npm run test:unit`                                                                                            | NOT RUN — exit 1, missing `node_modules/@playwright/test/cli.js`                                                                                                                  |

The available Node is `v22.16.0`; the package requires `>=22.22.2`. The working tree has no `node_modules`; npm cache inspection found no cached ESLint, Next.js or Playwright packages. Consequently, official ESLint, full Next typecheck, production build and Playwright execution remain unverified. No production settings, database, deployment, rate-limit limits or dependencies were changed.

## Round-seven judge fix — canonical Playwright fixture callback signature

### Root cause and correction

The Round-six hook used an array-rest first parameter:

```ts
test.beforeEach(async (...[, testInfo]) => {
```

Although TypeScript accepted that callback shape, Playwright's fixture analyzer requires an object-binding pattern when a hook declares fixture parameters. The array-rest parameter therefore failed Playwright's fixture analysis.

The hook now uses the canonical fixture signature:

```ts
test.beforeEach(async ({ request }, testInfo) => {
  const scope = publicShortenerTestScope(testInfo);
  await resetTestAdminLoginBuckets({ request });
  await resetTestPublicShortenerBuckets({ scope, request });
});
```

The empty object pattern was deliberately avoided because the project uses the ESLint recommended rules, which include `no-empty-pattern`. The actual `request` fixture is destructured and passed to both reset helpers.

### How the request fixture is used

- Both reset helpers now accept the Playwright `APIRequestContext`.
- The existing Neon SQL deletion, bucket keys, run IDs, time windows, and public-shortener scope derivation are unchanged.
- If a reset query fails, the helper reads the request context's storage state and includes only the cookie/origin counts in the diagnostic error. It never logs cookie values or other secrets.
- This preserves the Round-five/six testInfo-derived scope and gives reset failures useful API-fixture context without changing successful reset behavior.
- The page and API request fixtures continue to inject the same test-only public-shortener scope. The Round-six `provide` rename remains unchanged.

### Repository-wide Playwright fixture analysis audit

A TypeScript AST audit scanned repository `.ts` and `.tsx` files for `test(...)`, `test.beforeEach/afterEach/beforeAll/afterAll(...)`, and `.extend({...})` fixture callbacks.

- 139 test/hook/fixture callbacks inspected.
- 72 callbacks intentionally take no fixture parameter; they are valid zero-fixture callbacks.
- All 67 callbacks that declare a fixture parameter use an object binding pattern.
- Zero array-binding, identifier, empty-object-pattern, or other invalid fixture first parameters remain.
- Both custom fixture callbacks in `tests/helpers.ts` use object destructuring.
- No other fixture-signature violations were found.

### Exact source changes

1. `tests/helpers.ts`
   - Replaced the Round-six array-rest callback with `async ({ request }, testInfo)`.
   - Passed the same request fixture and unchanged testInfo-derived scope to both reset helpers.
   - Preserved `provide` as the page fixture provider name.

2. `tests/support/admin-login-rate-limit.ts`
   - Added optional `APIRequestContext` to reset options.
   - Uses the request context only for safe cookie/origin-count diagnostics if the SQL reset fails.

3. `tests/support/public-shortener-rate-limit.ts`
   - Added optional `APIRequestContext` to reset options.
   - Uses the request context only for safe cookie/origin-count diagnostics if the SQL reset fails.

4. `TEST_REPORT_2.8.0.md` — this report update.
5. `SHA256SUMS.txt` — regenerated for this ZIP.

No production application code, migrations, catalogue, UI, CSS, test assertions, Playwright configuration, dependency versions, or rate-limit thresholds were changed.

### Round-seven verification results

| Command / check                                                                                                                   | Actual result                                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Repository-wide TypeScript AST fixture audit                                                                                      | PASS — 139 callbacks; 67 fixture-parameter callbacks use object destructuring; 72 zero-fixture callbacks; 0 violations |
| Empty-pattern audit                                                                                                               | PASS — no empty object fixture patterns                                                                                |
| TypeScript `transpileModule` on all 3 changed `.ts` files                                                                         | PASS — zero syntax diagnostics                                                                                         |
| Isolated strict TypeScript fixture-signature check with `noUnusedLocals` and `noUnusedParameters`                                 | PASS                                                                                                                   |
| Isolated strict TypeScript check of both reset helpers with typed `APIRequestContext` and `noUnusedLocals` / `noUnusedParameters` | PASS                                                                                                                   |
| Design token check                                                                                                                | PASS                                                                                                                   |
| Catalog route check                                                                                                               | PASS — 28 assertions                                                                                                   |
| Link-template seed check                                                                                                          | PASS — 52 templates, 65 nested fields, 52 SQL seed rows                                                                |
| SQL bind-type check                                                                                                               | PASS — 164 source files, 124 parameterized templates                                                                   |
| Contrast check                                                                                                                    | PASS                                                                                                                   |
| Device research safety check                                                                                                      | PASS                                                                                                                   |
| `npm run test:device-research`                                                                                                    | PASS — 27/27                                                                                                           |
| `npm run lint`                                                                                                                    | NOT RUNNABLE — exit 127, `eslint: Permission denied`                                                                   |
| `npm run typecheck`                                                                                                               | NOT RUNNABLE — exit 127, `next: Permission denied` before `tsc`                                                        |
| `npm run build`                                                                                                                   | NOT RUNNABLE — exit 127, `next: Permission denied`                                                                     |
| `npm run test:e2e -- --list`                                                                                                      | NOT RUN — exit 1, missing `node_modules/@playwright/test/cli.js`                                                       |
| `npm run check`                                                                                                                   | Partial — source checks and 27/27 device-research tests passed; exit 127 at lint (`eslint: Permission denied`)         |

The environment remains Node `v22.16.0` while `package.json` requires `>=22.22.2`, and the project has no installed `node_modules`. Thus the actual Playwright fixture parser, ESLint `no-empty-pattern` execution, full project typecheck, production build, and Playwright test listing could not be run here. No PASS is claimed for those unavailable gates.

## Round-eight judge fix — Playwright object-destructuring fixture signature

### Root cause and correction

The Round-seven hook signature now uses the canonical Playwright fixture form:

```ts
test.beforeEach(async ({ request }, testInfo) => {
  const scope = publicShortenerTestScope(testInfo);
  await resetTestAdminLoginBuckets({ request });
  await resetTestPublicShortenerBuckets({ scope, request });
});
```

This replaces the rejected Round-six array-rest parameter. The first argument is an object binding pattern as required by Playwright's fixture analyzer. The empty object pattern was not used, so the ESLint `no-empty-pattern` rule is not implicated. The `request` binding is not unused: it is passed to both reset helpers.

### Reset behavior and request-context use

- The same `publicShortenerTestScope(testInfo)` calculation is used. Project, test ID, repeat index, retry, worker index and parallel index remain the scope inputs.
- `resetTestAdminLoginBuckets` and `resetTestPublicShortenerBuckets` still delete the same HMAC-hashed bucket keys with the same run IDs, windows and SQL.
- Both helpers now accept the `APIRequestContext`. If the SQL reset fails, they read its storage state and include only the cookie and origin counts in the thrown diagnostic. Cookie values and other secrets are never logged.
- The request context is therefore genuinely used by both reset helpers, while the successful reset path and all rate-limit isolation keys remain unchanged.
- The Round-six `provide` page-fixture callback rename is preserved.

### Repository-wide Playwright fixture audit

A TypeScript AST audit scanned TypeScript and JavaScript sources across the repository for Playwright-style `test(...)`, `test.beforeEach/afterEach/beforeAll/afterAll(...)`, and `.extend({...})` fixture callbacks.

- 166 test/hook/fixture callbacks inspected.
- 99 callbacks intentionally declare no fixture parameter; these are valid zero-fixture callbacks.
- All 67 callbacks that declare a fixture parameter use an object binding pattern.
- Zero invalid identifier, array-binding, empty-object-pattern or other fixture first parameters remain.
- No other fixture callback or test/hook signature needed changing.

### Exact changed files

1. `tests/helpers.ts` — canonical `async ({ request }, testInfo)` signature; same scope passed to both reset helpers.
2. `tests/support/admin-login-rate-limit.ts` — accepts request context and adds safe failure diagnostics.
3. `tests/support/public-shortener-rate-limit.ts` — accepts request context and adds safe failure diagnostics.
4. `TEST_REPORT_2.8.0.md` — this Round-eight report.
5. `SHA256SUMS.txt` — regenerated for this ZIP.

All other files are byte-identical to the Round-six package. No production application code, migrations, catalogue, UI, CSS, test assertions, Playwright configuration, dependencies, rate-limit thresholds, or bucket-key derivation changed.

### Round-eight verification results

| Command / check                                                                        | Actual result                                                                                                                                                   |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repository-wide TypeScript AST fixture audit                                           | PASS — 166 callbacks; 67 fixture-parameter callbacks use object destructuring; 99 zero-fixture callbacks; 0 violations                                          |
| Empty fixture-pattern audit                                                            | PASS — no empty object patterns                                                                                                                                 |
| TypeScript `transpileModule` on all 3 changed `.ts` files                              | PASS — zero syntax diagnostics                                                                                                                                  |
| Isolated strict fixture-signature check with `noUnusedLocals` and `noUnusedParameters` | PASS                                                                                                                                                            |
| Isolated strict typecheck of both reset helpers with typed `APIRequestContext`         | PASS                                                                                                                                                            |
| Global `tsc --noEmit --pretty false --incremental false`                               | Exit 2 — 4,033 diagnostics caused by absent Next.js, React, Node and Playwright packages/type declarations; zero TS6133/TS6192/TS6196 unused-symbol diagnostics |
| Design token check                                                                     | PASS                                                                                                                                                            |
| Catalog route check                                                                    | PASS — 28 assertions                                                                                                                                            |
| Link-template seed check                                                               | PASS — 52 templates, 65 nested fields, 52 SQL seed rows                                                                                                         |
| SQL bind-type check                                                                    | PASS — 164 source files, 124 parameterized templates                                                                                                            |
| Contrast check                                                                         | PASS                                                                                                                                                            |
| Device research safety check                                                           | PASS                                                                                                                                                            |
| `npm run test:device-research`                                                         | PASS — 27/27                                                                                                                                                    |
| `npm run lint`                                                                         | NOT RUNNABLE — exit 127, `eslint: Permission denied`                                                                                                            |
| `npm run typecheck`                                                                    | NOT RUNNABLE — exit 127, `next: Permission denied` before `tsc`                                                                                                 |
| `npm run build`                                                                        | NOT RUNNABLE — exit 127, `next: Permission denied`                                                                                                              |
| `npm run test:e2e -- --list`                                                           | NOT RUN — exit 1, missing `node_modules/@playwright/test/cli.js`                                                                                                |
| `npm run check`                                                                        | Partial — source checks and 27/27 device-research tests passed; exit 127 at lint (`eslint: Permission denied`)                                                  |

The environment has Node `v22.16.0`; the project requires `>=22.22.2`. There is no `node_modules` directory and no cached ESLint package. Consequently the actual Playwright fixture parser/test listing, ESLint, full project typecheck and production build could not be executed. The AST and isolated TypeScript checks are not represented as substitutes for those unavailable official gates.

## Round-nine judge fix — disambiguate the public shortener alert

### Root cause: three distinct alerts, not duplicate rendering

The page-wide `page.getByRole("alert")` locator was ambiguous because the homepage test state contains three distinct alert regions:

1. **Next.js App Router route announcer** — framework-generated route announcement (`#__next-route-announcer__`), an assertive live region using the alert role. This is framework accessibility behavior and is not an application error.
2. **Link Generator preview validation** — the default Website template is selected with no URL entered, so its preview correctly reports `Enter a valid public HTTP or HTTPS URL.` This is a genuine validation alert rendered by `src/components/link-generator.tsx`.
3. **Public URL Shortener submission error** — the intercepted HTTP 429 response is rendered by `src/components/public-shortener-form.tsx` as `Creation limit reached. Please try again later.` This is the alert the test is intended to verify.

The Link Generator's catalogue-load error is not the alert under test: when the catalogue loads successfully, the default Website preview validation is the Link Generator alert. These three elements are distinct and serve different purposes. No alert was duplicated by a UI rendering bug, and no legitimate alert/live-region role was removed.

### UI accessibility correction

The public shortener error now has the meaningful accessible name `URL shortener error`:

Before:

```tsx
<p className="error" role="alert">
  {error}
</p>
```

After:

```tsx
<p className="error" role="alert" aria-label="URL shortener error">
  {error}
</p>
```

The visible error text and styling are unchanged. The `aria-label` gives screen-reader users and tests a clear indication of which form the alert belongs to.

### Test locator correction — exact assertion retained

Before:

```ts
await expect(page.getByRole("alert")).toHaveText(
  "Creation limit reached. Please try again later.",
);
```

After:

```ts
const shortenerError = page
  .getByRole("region", { name: "URL Shortener", exact: true })
  .getByRole("alert", { name: "URL shortener error", exact: true });
await expect(shortenerError).toHaveText(
  "Creation limit reached. Please try again later.",
);
```

The test still asserts the complete exact error message. It does not use `.first()`, `.nth()`, count-only or visibility-only assertions. The locator is both named and scoped to the section labelled by the `URL Shortener` heading.

The diagnostic locator in the QR-creation test was updated to use this same named/scoped alert. Its short diagnostic timeout only applies when collecting an error after a missing API response; it does not affect the success assertions or API response timeout.

### Other live-region locator audit

The full test suite contains three `getByRole` locators for alert/status/log live regions:

- Rate-limit form error: named `URL shortener error`, scoped to the `URL Shortener` region.
- Opening countdown: scoped to `.opening-flow`, then `getByRole("status")`.
- QR test failure diagnostics: named `URL shortener error`, scoped to the `URL Shortener` region.

An AST-based repository test-source audit found:

- 3 live-region `getByRole` locators.
- 0 ambiguous/unscoped locators.
- No remaining page-wide `getByRole("alert")`, `getByRole("status")`, or `getByRole("log")`.
- No direct `[aria-live]` or `[role=...]` live-region locators elsewhere in the test suite.

The application source was also audited for explicit `role="alert"` declarations (27 declarations). They are attached to actual validation errors, failed actions, server errors, or the application error boundary. No non-error element was found misusing the alert role. The Next.js route announcer is generated by the framework and remains intact.

### Other status locator correction

Before:

```ts
await expect(page.getByRole("status")).toContainText(
  /Opening Default email app in [123] seconds/,
);
```

After:

```ts
const openingCountdown = page.locator(".opening-flow").getByRole("status");
await expect(openingCountdown).toContainText(
  /Opening Default email app in [123] seconds/,
);
```

The countdown text assertion is retained. The scope identifies the actual opening countdown without removing its status semantics.

### Exact changed files

1. `src/components/public-shortener-form.tsx` — added `aria-label="URL shortener error"` to the actual submission error alert.
2. `tests/public-cross-browser.spec.ts` — named/scoped alert assertions and diagnostics; scoped opening countdown status locator.
3. `TEST_REPORT_2.8.0.md` — this Round-nine report.
4. `SHA256SUMS.txt` — regenerated for this ZIP.

No visual CSS, form behavior, shortener/API behavior, rate limits, production security, other UI behavior, or prior 2.8.0 fixes were changed.

### Round-nine verification results

| Command / check                                           | Actual result                                                              |
| --------------------------------------------------------- | -------------------------------------------------------------------------- |
| TypeScript/TSX syntax transpilation of both changed files | PASS — zero syntax diagnostics                                             |
| Repository-wide test live-region locator audit            | PASS — 3 locators, all uniquely named or scoped; 0 ambiguous               |
| Explicit application `role="alert"` audit                 | PASS — 27 declarations reviewed; all are actual errors or error boundary   |
| Design token check                                        | PASS                                                                       |
| Catalog route check                                       | PASS — 28 assertions                                                       |
| Link-template seed check                                  | PASS — 52 templates, 65 nested fields, 52 SQL seed rows                    |
| SQL bind-type check                                       | PASS — 164 source files, 124 parameterized templates                       |
| Contrast check                                            | PASS                                                                       |
| Device research safety check                              | PASS                                                                       |
| `npm run test:device-research`                            | PASS — 27/27                                                               |
| Affected Playwright test command                          | NOT RUN — exit 1 because `node_modules/@playwright/test/cli.js` is missing |

The environment has Node `v22.16.0` while the project requires `>=22.22.2`, and the extracted project has no `node_modules` directory. Therefore the affected test could not be executed in Chromium, Firefox, WebKit, Android, or iOS. No cross-browser PASS is claimed. The syntax and static accessibility-locator audits are not represented as substitutes for the unavailable browser run.

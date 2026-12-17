# Test report — CPA Smartlink Device Intelligence 2.3.0

## Test environment

- Runtime: Node.js 22.16.0
- npm: 10.9.2
- Project-required runtime: Node.js 22.22.2 or newer
- Database: no local PostgreSQL server available
- Browser tooling: Playwright package and browser binaries unavailable
- Network: npm registry fetches failed with `EAI_AGAIN`

## Executed checks

| Check                               | Result | Evidence                                                                                                               |
| ----------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------- |
| Audited 2.2.0 baseline SHA-256      | PASS   | Exact expected digest `e114ff08d5d0b3a97575a7f8b6fe95ac9b0726ef220ef9fe28f6fb68f36d8da9`                               |
| Baseline archive integrity          | PASS   | ZIP CRC test returned no corrupt member                                                                                |
| Design-token validation             | PASS   | `node scripts/check-design-tokens.mjs`                                                                                 |
| Configured WCAG contrast pairs      | PASS   | `node scripts/check-contrast.mjs`; all configured token pairs passed                                                   |
| TypeScript/TSX syntax transpilation | PASS   | Global TypeScript 5.8.3 transpiled 91 `.ts`/`.tsx` files with zero syntax diagnostics; this is not a project typecheck |
| JavaScript syntax                   | PASS   | `node --check` on all 7 project `.js`, `.mjs` and `.cjs` files, including configs, scripts and test support            |
| Historical migrations               | PASS   | Migrations `0001–0006` byte-identical to the audited 2.2.0 archive                                                     |
| Policy scan                         | PASS   | No banned words, emoji, unfinished-work markers, gradient/glass/parallax styles or `Math.random` in the source         |
| 2.3.0 ZIP integrity                 | PASS   | Final archive test performed before delivery                                                                           |
| Internal file manifest              | PASS   | Every packaged file other than the manifest has a matching SHA-256 entry                                               |
| Duplicate-content scan              | PASS   | All 146 source files hashed; no duplicate-content groups found                                                         |
| Root packaging                      | PASS   | Application files are at archive root; no wrapper directory                                                            |
| CSS syntax                          | PASS   | `tinycss2` parsed 187 top-level rules with zero syntax errors                                                          |

## Tests added or extended

### `tests/shortener.spec.ts`

- Approved alphabet and theoretical capacity.
- Cryptographic four-character slug generation.
- Uppercase, lowercase and digit requirements.
- Custom alias length and character whitelist.
- Reserved route rejection.
- Case-insensitive custom-alias collision returns conflict without substitution.
- Public destination URL validation for HTTP(S), credentials, localhost, private IP literals, link-local metadata and IPv6 local ranges.

### `tests/workflow.spec.ts`

- Public homepage renders the request User-Agent and copy control.
- Homepage visitor-specific response is no-store.
- Homepage does not call consent or collection APIs.
- Custom alias availability appears above its input.
- Availability UI states include checking, available, unavailable, invalid and request-error.
- A repeated custom alias is shown as unavailable and creation returns conflict rather than silently substituting another code. A separate PostgreSQL fixture checks the case-folded unique key across a valid public alias (`xdf3`) and an admin-created slug (`Xdf3`).
- Automatic slug creation produces an exact four-character code with all three required character classes.
- Public link creation works without visitor authentication.
- Public response does not disclose internal numbering; the internal sequence advances for each created link.
- Root-domain route displays destination transparency.
- Social metadata does not include destination metadata.
- Declined public link navigates to its destination without calling `/api/collect`.
- Declined database row contains no IP, User-Agent, fingerprint, trust score or advanced intelligence.
- Public abuse report can be submitted.
- Admin can inspect the public link and report, then disable the reported link.
- Database workflow test checks all 16 dashboard metrics at 360px and 1280px, requiring complete rows and equal card heights.
- Database workflow test expires an abuse report and verifies the retention endpoint removes it.

### `tests/support/local-postgres.mjs`

- Fresh migration count updated to seven.
- Fresh settings expected at revision 3 with 90-day default retention.
- Case-insensitive slug uniqueness tested at database level using `xdf3` (valid public alias) and `Xdf3` (valid legacy/admin-created slug).
- Invalid automatic public slug constraint tested.
- Migration rerun idempotence checked through the migration ledger.
- Populated 2.1.0 upgrade path continues through 0007 and expects revision 3.

These tests are included but were not executed in this environment. The exact public alphabet `34679CdfHjKmnPrUvWxY` contains no letter for which both uppercase and lowercase forms are present. Therefore, a case-variant pair of two valid public custom aliases cannot exist without changing the mandated whitelist. The database fixture tests the canonical unique index across a valid public alias and a case-variant admin-created slug instead; the public form workflow tests repeated-alias availability and authoritative conflict handling.

## NOT VERIFIED — required external audit

The following commands and checks remain outstanding:

| Command / check                         | Status       | Reason                                                                                                     |
| --------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------- |
| `npm ci`                                | NOT VERIFIED | Node 22.16.0 is below engine minimum; `--engine-strict=false` retry failed on npm registry DNS `EAI_AGAIN` |
| `npm run check`                         | BLOCKED      | Token and contrast stages pass; then stops at `eslint: not found`                                          |
| `npm run lint`                          | NOT VERIFIED | ESLint is unavailable; the three reported source defects were corrected but lint could not be rerun        |
| `npm run typecheck`                     | BLOCKED      | `next: not found` before project TypeScript checking could start                                           |
| `npm run format:check`                  | NOT VERIFIED | Prettier is unavailable; the reported 22-file formatting gate could not be rerun or confirmed fixed        |
| `npm run stylelint`                     | NOT VERIFIED | Stylelint is unavailable; six reported selector-order fixes were applied but cannot be executed here       |
| `npm run build`                         | BLOCKED      | `next: not found`                                                                                          |
| `npm run test:unit`                     | BLOCKED      | Incomplete Playwright install; CLI returned `unknown command 'test'`                                       |
| `npm run test:e2e`                      | BLOCKED      | Incomplete Playwright install; CLI returned `unknown command 'test'`                                       |
| `npm run test:local`                    | NOT VERIFIED | `pg` package entrypoint missing; no local PostgreSQL 16 server or `psql` executable                        |
| Fresh PostgreSQL migration through 0007 | NOT VERIFIED | No database runtime                                                                                        |
| Populated 2.2.0 upgrade through 0007    | NOT VERIFIED | No database runtime                                                                                        |
| Chromium workflow                       | NOT VERIFIED | Browser dependencies unavailable                                                                           |
| Branded Chrome and Edge                 | NOT VERIFIED | Browser binaries unavailable                                                                               |
| Firefox and WebKit                      | NOT VERIFIED | Browser binaries unavailable                                                                               |
| Android and iOS browser projects        | NOT VERIFIED | Browser binaries unavailable                                                                               |
| Physical mobile and in-app browsers     | NOT VERIFIED | No physical devices                                                                                        |
| Real Vercel header behavior             | NOT VERIFIED | No deployed request environment                                                                            |
| Real screenshots                        | NOT VERIFIED | Application could not be built and launched                                                                |

`npm ci --ignore-scripts --no-audit --no-fund` first rejected the local Node 22.16.0 runtime under the package engine requirement (`EBADENGINE`). The retry with `npm ci --engine-strict=false --ignore-scripts --no-audit --no-fund` attempted registry downloads but timed out after 300 seconds while emitting engine warnings. The partial `node_modules` directory was removed before packaging. The package manager could not complete dependency installation; no complete dependency tree was retained. The project formatter, linter and stylelint executables remain unavailable.

## Muse correction round

The following source and test corrections were applied after Muse's audit:

- Replaced JSX apostrophes in the privacy page with JSX `&apos;` entities to resolve `react/no-unescaped-entities`.
- Removed synchronous state updates from the availability effect. Empty/invalid/checking state is now set in the input event handler; the effect only schedules the 300 ms request and applies asynchronous results. Request sequence invalidation and `AbortController` preserve stale-response protection.
- Increased the page-scoped specificity of six CSS selectors without changing declarations or intended appearance, addressing the reported no-descending-specificity order conflicts. The responsive slug-capacity selector uses matching specificity.
- Changed the abuse-report expiry fixture to move `created_at` back two days together with `expires_at` one day back, preserving the migration check constraint.
- Updated the interstitial heading assertion to `Choose whether to share device information` and the redirected privacy-page assertion to its actual heading, `Privacy, consent and signal catalog`.
- Replaced the shared fixed workflow alias with a cryptographically random four-character alias generated only from the approved alphabet, so browser projects sharing one database do not collide.
- Repeated-alias UI/API checks reuse the generated alias within the same workflow, verifying unavailable state and authoritative conflict without cross-project collisions.
- The exact mandated alphabet `34679CdfHjKmnPrUvWxY` has no letter whose uppercase and lowercase forms are both present. Therefore a pair of two valid public aliases differing only by case is mathematically impossible without violating the whitelist. The database fixture verifies case-folded uniqueness using valid public `xdf3` and a legacy/admin-created `Xdf3`; the public form itself does not accept `Xdf3` as a new alias.

**Whitelist clarification:** the mandated alphabet has no uppercase/lowercase letter pair. Adding `X` would change the explicit whitelist, so it was not added. A public alias case-variant pair cannot be both valid under the current exact alphabet. This is a specification constraint, not a code workaround; the database-level canonical uniqueness check remains in place.

The current runtime is Node.js 22.16.0; the project requires 22.22.2. `npm ci` fails under strict engine enforcement. A retry with `npm_config_engine_strict=false` began downloading dependencies but stalled on npm registry `EAI_AGAIN` and timed out. The incomplete `node_modules` directory was removed before packaging. As a result, the reported ESLint, Prettier and Stylelint commands could not be run after these fixes. Formatting is explicitly **NOT VERIFIED**; no claim is made that `npm run check` is green.

## Correction-round execution log

| Command / check                        | Exact result                                                                                |
| -------------------------------------- | ------------------------------------------------------------------------------------------- |
| `npm run check:tokens`                 | PASS, exit 0                                                                                |
| `npm run check:contrast`               | PASS, exit 0; all configured contrast pairs passed                                          |
| `npm run lint`                         | NOT VERIFIED, exit 127: `eslint: not found`                                                 |
| `npm run format:check`                 | NOT VERIFIED, exit 127: `prettier: not found`                                               |
| `npm run stylelint`                    | NOT VERIFIED, exit 127: `stylelint: not found`                                              |
| `npm run typecheck`                    | NOT VERIFIED, exit 127: `next: not found`                                                   |
| `npm run check`                        | BLOCKED, exit 127; token and contrast phases pass, aggregate stops at `eslint: not found`   |
| `npm run build`                        | NOT VERIFIED, exit 127: `next: not found`                                                   |
| `npm run test:unit`                    | NOT VERIFIED, exit 1: incomplete Playwright package reports `unknown command 'test'`        |
| `npm run test:e2e`                     | NOT VERIFIED, exit 1: incomplete Playwright package reports `unknown command 'test'`        |
| `npm run test:local`                   | NOT VERIFIED, exit 1: package `pg` cannot be imported; no local PostgreSQL server or `psql` |
| Global TypeScript syntax transpilation | PASS, 91 TypeScript/TSX files, zero syntax diagnostics                                      |
| `node --check`                         | PASS, 7 JavaScript/MJS/CJS files, zero syntax errors                                        |
| CSS syntax parse                       | PASS, 187 top-level rules, zero parse errors                                                |

The reported JSX apostrophe defects, effect state-update defect, and six CSS selector-order issues were corrected in source. Their tools were not available to verify those corrections. **Prettier remains a known unverified gate:** Muse reported 22 files failing the prior `format:check`; this environment could not run the formatter, so no claim is made that the 22-file finding is resolved. The request to run the project formatter over the whole tree could not be completed because dependency installation failed before Prettier was available. The package is not represented as passing `npm run check`.

The required command for the owner audit is:

```sh
npm ci
npm run check
npm run build
SMARTLINK_TEST_PG_URL=postgresql://127.0.0.1/postgres npm run test:local
```

The local runner creates and drops disposable databases and must only be pointed at a loopback PostgreSQL server. It runs the complete configured Playwright project matrix unless project names are supplied.

## 2.2.0 baseline evidence

Muse reported that the audited 2.2.0 baseline passed `npm ci`, production build and 58/58 local tests against PostgreSQL 16, including Chromium, branded Chrome, branded Edge, Firefox, WebKit, Android and iOS. Those are manager-provided audit results. They were not rerun against 2.3.0 and must not be interpreted as 2.3.0 test results.

## Release conclusion

The 2.3.0 source and test package is prepared and archived. The reported code and test defects have been corrected in source, but the release remains **NOT BUILD-VERIFIED in this environment**. In particular, Prettier formatting and Stylelint execution remain NOT VERIFIED because their binaries could not be installed. Muse's independent PostgreSQL, full-check, build, browser and screenshot audit remains the release gate.

## Muse independent audit addendum (2026-12-14)

- First 2.3.0 package (sha256 7c3d0b2d…) NOT APPROVED: lint 3 errors, Prettier 22 files, stylelint 6, real test failures (abuse-report expiry fixture, stale consent headings, shortener alias collision/invalid-alphabet case).
- Corrected package sha256 83dde52907de24a6a95a300ba3e637edb8d6afe40ae430260a79aa0aa0c1e7da verified; internal SHA256SUMS all OK; migrations 0001–0006 preserved, 0007 real SQL.
- Manager-disclosed change: Muse ran the project Prettier formatter (24 files; sole formatting exception). No functional code changed by Muse.
- Independent results: npm ci pass; npm run check fully green after formatting (tokens, contrast, lint, typecheck, format, stylelint); production build pass; full local suite 69/69 passed against PostgreSQL 16 (fresh install, upgrade, decline constraint, shortener, abuse reports, workflow in Chromium, branded Chrome, branded Edge, Firefox, WebKit, Android, iOS).
- Screenshots inspected: homepage 360/1280 (own UA, IP unavailable state locally, availability "Available" with green check above custom-code input), consent 360/1280 (summary + structured signal groups, destination prominent, equal Accept/Decline), admin 360/1280 (16 metric cards, complete symmetrical rows, capacity 67,200). Minor: device-distribution grid has one orphan card (Trust risk level).
- Verdict: 2.3.0 APPROVED for production deployment by Muse under Karn's 2026-12-14 full-authority order.

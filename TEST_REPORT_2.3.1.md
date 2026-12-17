# Test report — CPA Smartlink Device Intelligence 2.3.1

## Scope

Narrow custom-alias correction from deployed 2.3.0: custom aliases accept 4–7 ASCII letters or digits (`[A-Za-z0-9]{4,7}`). Automatic aliases retain the original restricted alphabet and generation rules.

## Tests added or updated

- Unit validation: `adjd` and `Jdjd` accepted; length below four or above seven rejected; underscore, spaces (including leading/trailing), punctuation and reserved routes rejected.
- Automatic generation: the existing 500-code unit test continues to assert exactly four characters, restricted alphabet membership and uppercase/lowercase/digit presence.
- Workflow: create a unique custom alias; check an opposite-case variant is unavailable; reject punctuation, underscore, whitespace and reserved aliases through the UI/API; preserve the six availability states and status position above the input.
- PostgreSQL fresh install: apply migrations 0001–0008; verify custom `adjd` and `Jdjd` insert, canonical case collision rejected by the unique index, invalid custom aliases rejected by CHECK, invalid automatic slug rejected, and migration rerun is skipped.
- PostgreSQL populated 2.3.0 upgrade: apply 0001–0007, insert an existing public custom alias, apply 0008, verify the existing link and settings remain, new aliases are accepted, and automatic slug constraints remain enforced.

These are test cases included in the package. PostgreSQL and Playwright tests were not executable in this environment; do not interpret the test descriptions as executed results.

## Executed checks

| Check                               | Result | Evidence                                                                                                                                                                                                                                             |
| ----------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Supplied deployed 2.3.0 ZIP SHA-256 | PASS   | `a92812e92246d6b11ae11f2c63c5eb6bb7d4bb81830cfada7621c614944371df` matched; archive opened and CRC test passed.                                                                                                                                      |
| Historical migrations 0001–0007     | PASS   | Byte-for-byte comparisons against the supplied deployed 2.3.0 ZIP; no differences.                                                                                                                                                                   |
| Design-token check                  | PASS   | `node scripts/check-design-tokens.mjs`; 2 CSS files checked.                                                                                                                                                                                         |
| WCAG contrast check                 | PASS   | `node scripts/check-contrast.mjs`; all configured pairs passed, minimum text contrast 4.5:1 and focus/border 3:1.                                                                                                                                    |
| TypeScript/TSX syntax transpilation | PASS   | Global TypeScript transpile-only parse of 91 TS/TSX files; zero syntax diagnostics. This is not a project typecheck.                                                                                                                                 |
| JavaScript/MJS/CJS syntax           | PASS   | `node --check` over all 7 packaged JS/MJS/CJS files.                                                                                                                                                                                                 |
| CSS syntax                          | PASS   | Global PostCSS parser parsed `src/app/globals.css` and `src/styles/tokens.css`.                                                                                                                                                                      |
| Shortener source logic              | PASS   | Direct execution of transpiled project source: `adjd`/`Jdjd` accepted; underscore, spaces, punctuation, invalid lengths and reserved alias rejected; 500 generated automatic slugs valid; capacity remains 67,200. This is not the Playwright suite. |
| Banned-word scan                    | PASS   | No banned terms found.                                                                                                                                                                                                                               |
| Emoji scan                          | PASS   | No emoji/pictograph codepoints found.                                                                                                                                                                                                                |
| Custom-alias copy scan              | PASS   | No “approved letters”, “approved characters”, “same whitelist” or “approved” alias prompt remains in current source/README/database guide.                                                                                                           |

## Dependency-backed checks attempted

Runtime Node.js is `v22.16.0`; `package.json` requires `>=22.22.2`. npm is `10.9.2`.

- `npm ci --ignore-scripts --prefer-offline --no-audit --no-fund`: failed with `EBADENGINE` because Node 22.16.0 is below the declared minimum.
- `npm ci --engine-strict=false --ignore-scripts --prefer-offline --no-audit --no-fund`: timed out while resolving/installing dependencies; no complete `node_modules` tree was retained in the release.
- `npm run check`: token and contrast checks passed; stopped at lint with `eslint: not found` (exit 127).
- `npm run typecheck`: NOT VERIFIED; `next: not found` (exit 127).
- `npm run format:check`: NOT VERIFIED; `prettier: not found` (exit 127).
- `npm run stylelint`: NOT VERIFIED; `stylelint: not found` (exit 127).
- `npm run build`: NOT VERIFIED; `next: not found` (exit 127).
- `npm run test:unit`: NOT VERIFIED; available Playwright CLI returned `unknown command 'test'` (exit 1).
- `SMARTLINK_TEST_PG_URL=postgresql://127.0.0.1/postgres npm run test:local`: NOT VERIFIED; package `pg` was unavailable (`ERR_MODULE_NOT_FOUND`). No `psql`, `pg_isready` or PostgreSQL server binary is installed in this environment.
- Browser matrix and screenshots: NOT VERIFIED; no project browser dependencies or PostgreSQL test environment available.

## Migration review

`0008_custom_alias_alphanumeric.sql` drops and recreates only `smartlinks_public_slug_check`. Custom public aliases require `is_custom_alias=true` and `[A-Za-z0-9]{4,7}`. Non-custom automatic public slugs still require length four, exact membership in `34679CdfHjKmnPrUvWxY`, and uppercase/lowercase/digit presence. Reserved-route protection remains application-level and case-insensitive. The migration does not change `smartlink_settings.revision`, consent copy, retention settings, existing links, visits or expiry values.

The SQL was inspected but not executed here. PostgreSQL 16 fresh-install and populated-2.3.0-upgrade tests are included for Muse to run.

## Packaging checks

- Standalone archive; all project files at ZIP root.
- Migrations 0001–0007 byte-identical to the supplied 2.3.0 final ZIP; migration 0008 is new.
- No `node_modules`, `.env` or production secrets included.
- Every packaged file is SHA-256 hashed in `SHA256SUMS.txt` (manifest excludes itself).
- Duplicate-content scan: 152 files scanned, 152 unique SHA-256 values, zero duplicate-content groups.
- `SHA256SUMS.txt` contains one entry for each of the other 151 files; it excludes itself.
- Final archive CRC and internal manifest are rechecked after packaging; final size and SHA-256 are stated in the delivery message.

## Privacy and deployment boundary

No consent, collection, fingerprint, trust, retention or Decline logic was changed. No paid services, BotID or prohibited collection methods were added. No production database, live application, GitHub repository, Vercel project, DNS or production secret was accessed or modified.

## Muse independent audit addendum (2026-12-14)

- Package sha256 4355168162c7d0fd2c7095a4c0c82ff354fac394eb2e65745a1c788bc5c3f2de verified; migration 0008 real SQL, custom alias [A-Za-z0-9]{4,7}, auto slug restricted rule preserved.
- Muse ran project Prettier formatter (sole disclosed exception); npm run check fully green; production build green.
- Full suite: 63 passed + 6 branded-browser environment failures (Chrome/Edge missing after VM restart), then branded Chrome+Edge rerun 7/7 passed. Total 69/69.
- Verdict: 2.3.1 APPROVED, deployed by Muse under Karn's authority.

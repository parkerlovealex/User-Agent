# Test report — 2.7.1

## Passed in this environment

| Command                                         | Result                                                                                                                                                            |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check:link-template-seed`              | PASS — 16 top-level templates, 21 nested fields and 16 SQL upsert rows matched; URLs, recipient/input contracts, platforms, enablement and Telegram URI validated |
| `node scripts/check-design-tokens.mjs`          | PASS                                                                                                                                                              |
| `node scripts/check-catalog-routes.mjs`         | PASS — 28 assertions; 55 TSX files                                                                                                                                |
| `node scripts/check-sql-bind-types.mjs`         | PASS — 163 source files; 124 parameterized templates                                                                                                              |
| `node scripts/check-contrast.mjs`               | PASS — all configured contrast pairs                                                                                                                              |
| `node scripts/check-device-research-safety.mjs` | PASS                                                                                                                                                              |
| `npm run test:device-research`                  | PASS — 27 passed, 0 failed                                                                                                                                        |
| TypeScript `transpileModule` syntax check       | PASS — 5 changed TS/TSX files, zero syntax diagnostics                                                                                                            |
| `node --check`                                  | PASS — migration runner, template seed check and local PostgreSQL test script                                                                                     |

## Full checks attempted but blocked by missing dependencies

| Command                | Exact result                                                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`        | Exit 127 — all static checks and 27 device-research tests passed; stopped at `eslint: not found`                                                                    |
| `npm run typecheck`    | Exit 127 — `next: not found`                                                                                                                                        |
| `npm run build`        | Exit 127 — `next: not found`                                                                                                                                        |
| `npm run test:unit`    | Exit 1 — `Cannot find module .../node_modules/@playwright/test/cli.js`                                                                                              |
| `npm run test:local`   | Exit 1 — `Cannot find package 'pg'`                                                                                                                                 |
| `npm run format:check` | Exit 127 — `prettier: not found`                                                                                                                                    |
| `npm run stylelint`    | Exit 127 — `stylelint: not found`                                                                                                                                   |
| global `tsc --noEmit`  | Exit 2 — project dependency/type declarations are missing; 3,823 diagnostics, including missing React/Next/Node declarations. This is not a project typecheck PASS. |

The environment has Node 22.16.0; the project requires Node 22.22.2 or newer. The project `node_modules` directory is absent. No full TypeScript check, production build, Playwright suite, or PostgreSQL integration test is claimed as passed.

## Required staging verification

1. Run `npm ci` under Node 22.22.2+.
2. Set production-like `NEXT_PUBLIC_SITE_URL`, `DATABASE_URL`, `RATE_LIMIT_SECRET` and direct `MIGRATION_DATABASE_URL` values.
3. Apply migrations with `npm run db:migrate` against a disposable/staging database.
4. Confirm all 16 templates are enabled and `telegram-native` is present.
5. Create a Telegram `tg://resolve?domain=telegram` link and an `https://example.com` custom-alias link through the public API.
6. Run `npm run check`, `npm run build`, `npm run test:unit` and `npm run test:local`.

No production database, Vercel, GitHub or live deployment was modified during this work.

## Seed-checker parser regression tests

- Formatting-tolerance fixture (multiline SQL tuple and `ARRAY[...]`): PASS.
- Invalid source URL fixture: correctly rejected with exit code 1 and a specific field-level diagnostic.
- `node --check scripts/check-link-template-seed.mjs`: PASS.

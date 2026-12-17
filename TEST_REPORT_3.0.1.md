# 3.0.1 owner correction — verification report

## Locked input

- Source: the attached owner `CPA-Smartlink-Device-Intelligence-3.0.0-final3.zip`.
- SHA-256: `ce7ebc3b1b6385555c30bd88e49f0a54d98ae9f6a17119982fe1320b0bad82aa`.
- 358 files including the internal checksum manifest; all 357 listed checksums verified.
- No wrapper directory; version 3.0.0 before modification.

## Scope and navigation contract

- One shared visitor notice serves public short links, legacy admin short links, and QR-origin links.
- The visible-time clock completes once at 3,000 ms. The completion branch navigates directly, never calls the explicit-choice consent/collection handler, and never reads the collection observation payload.
- Cancel synchronously stops the timer before the home link navigates. Page hide/exit stops the timer; hidden tabs pause it. Manual Open in app and Open in browser remain available before completion and stop the automatic timer.
- Manual choices retain the disclosed accepted-choice gate; browser observation reading now follows a successful signed grant response. Automatic navigation is never treated as consent and creates no visit/QR completion record or visitor cookie.
- Plain and recognized HTTPS links automatically use their canonical HTTPS destination (app association or browser). Validated Android intent, iOS custom, cross-platform native and system URI targets are attempted directly on supported platforms. Unsupported platforms use the validated HTTPS fallback.
- External protocol dispatch is controlled by the browser/OS; some apps require a real user gesture. An automatic attempt may be blocked, so the manual app and browser fallback links remain available. JavaScript-disabled clients retain static manual navigation, with no meta-refresh or collection.
- Existing URL validation, template publication policy, lifecycle/password/QR gates, Android allowlists and HTTPS fallback checks are retained. No new migration or dependency version change was made; the package and lock root versions are 3.0.1.
- For testability and existing behavior preservation: repaired the prior WhatsApp chat generator alias dispatch (share detection/storage compatibility remains), updated the stale initial migration ledger assertion to 22, and anchored the logic project test matcher so the existing database-only bulk-import tests run in the database project, not twice.
- The complete source was run through its pinned Prettier version to repair inherited format issues. Comparison against the input established 177 files changed only by the exact formatter, with no migration or binary asset changes. CSS selector order and prior Stylelint corrections were preserved.

## Actual verification

Environment: Node 24.24.0, npm 11.21.3, pinned dependencies from the lockfile.

| Check                                                                          | Result                              |
| ------------------------------------------------------------------------------ | ----------------------------------- |
| Input archive manifest                                                         | 357/357 PASS                        |
| npm ci (ignore scripts; no audit)                                              | PASS                                |
| App-link and timer tests                                                       | 15/15 PASS                          |
| Device-research tests                                                          | 33/33 PASS                          |
| Playwright logic project (DB-free)                                             | 87/87 PASS                          |
| Design token, contrast, catalog route, seed, SQL bind, research safety         | PASS                                |
| ESLint                                                                         | PASS: 0 errors, 2 existing warnings |
| Typecheck                                                                      | PASS                                |
| Prettier format check                                                          | PASS                                |
| Stylelint                                                                      | PASS                                |
| Next.js production build                                                       | PASS                                |
| Full browser/database suite, migration execution, actual installed-app handoff | NOT RUN / not verified              |

The initial logic run exposed the WhatsApp generator failure and seven wrongly
selected database tests (browser binary missing). These were resolved in the
source and test selection as described above; the final DB-free logic project
passed without exclusions. The seven database cases remain assigned to the
database project. A disposable PostgreSQL service and working Playwright browser
binaries were not available; real device and app protocol behavior must be
checked by the owner. Two existing non-fatal lint warnings concern internal
navigation in security-center and an unused smartlinks parameter. No live
deployment, database mutation, credential or production approval is claimed.

## Release artifacts

The ZIP is root-level source, not a wrapper. The internal SHA256SUMS.txt covers
every packaged file except itself; a detached SHA-256 is supplied separately.
Generated dependency directories, build/test outputs and the stale TypeScript
incremental build cache are excluded.

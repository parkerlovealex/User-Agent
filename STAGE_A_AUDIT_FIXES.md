# Stage A audit corrections — 2.4.0 Stage B checkpoint

The owner reported the following TypeScript diagnostics against the Stage A archive. The corresponding source corrections are included in this checkpoint.

| Reported file / issue | Correction |
|---|---|
| `src/app/api/admin/smartlinks/[id]/state/route.ts` — arbitrary string not assignable to lifecycle action union | Added `isAction(value): value is Action`; validate the untrusted JSON value before branching and calling `setLinkState`. |
| `src/components/smartlink-interstitial.tsx` — four `RouteImpl` errors on redirect destinations | Import Next's `Route` type and cast the already-resolved/validated destination and fallback strings at the four redirect call sites. Runtime URL validation and redirect behavior are unchanged. |
| `src/lib/link-password.ts` — promisified `scrypt` overload expected three arguments, not four | Replaced `promisify(scrypt)` with a typed callback-to-Promise wrapper that passes the same password, salt, 64-byte key length and `{N:16384,r:8,p:1}` parameters. Hash format and verification behavior are unchanged. |
| `tests/lifecycle.spec.ts` — two DB result typing diagnostics | Added explicit row result types/casts for the lifecycle test SQL results and typed the duplicate response. The exact Stage A archive's file had 250 lines, so owner-reported line numbers 281 and 298 were not present in that archive; the relevant query-result sites in the supplied file were made explicit and the file passed the targeted strict check. |

## Verification scope

- The changed Stage A files passed a targeted strict TypeScript check using temporary compatibility declarations for framework packages unavailable in the runtime.
- The full project semantic typecheck against the actual Next.js/React/Neon/Playwright package declarations was not run because `npm ci` did not complete and the runtime Node version is below the project's declared engine floor.
- No application runtime behavior or the three-second notice implementation was intentionally changed by these type corrections.

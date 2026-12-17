# 2.5.0 Stage 1 — typed-route audit correction

## Owner audit finding

The Device Catalog page passed dynamically constructed string values to Next.js `Link` while `typedRoutes` is enabled. This caused `TS2322` route-type errors during the owner check/build.

## Correction

- Import `Route` from `next` as a type only.
- Centralize the dynamic model-code detail URL in `catalogRecordHref(modelCode): Route`.
- Type the search-preserving pagination URL helper as `Route`.
- Use those helpers for all dynamic `Link` destinations on the catalog list page.
- Add a six-assertion source regression check and include it in `npm run check`.

The export URLs remain ordinary `<a>` links because they initiate file downloads rather than client-side route navigation.

## Verification boundary

- `node scripts/check-catalog-routes.mjs`: PASS — six required route assertions passed, and the guard found no direct template-string `Link` destination.
- Full Next.js typecheck/build and Playwright suite were not executable in this authoring environment. The project requires Node `22.22.2+`; this runtime provides Node `22.16.0`. Dependency installation also could not complete because registry requests failed with `EAI_AGAIN` (DNS resolution failure). A global TypeScript attempt stopped before project compilation because the project's Node/React/Next type packages were not installed.
- This is a source correction, not an owner acceptance or a production-readiness claim.

## Scope decision

Stage 2 free-source auto-research and Stage 3 signal matching are not included in this artifact. They require a complete dependency install, typecheck/build, migration validation against PostgreSQL 16, and worker/matching tests before they can be responsibly delivered. No speculative data, fake source evidence, or placeholder research records were added.

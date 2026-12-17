# 3.0.0 Judge Lint Correction Report

## Baseline

- Input archive: `CPA-Smartlink-Device-Intelligence-3.0.0-JUDGE-CORRECTED.zip`
- Input SHA-256: `4eb78bc9114a5e6270fd63df332a29c1ca9fd0dda1608f50f7d97ea6ad414cef`
- Project version remains `3.0.0`.

## Reported lint failures

Both rule families were in `src/components/opening-notice.tsx`.

1. `@next/next/no-html-link-for-pages`: the normal visitor Cancel link and the no-JavaScript Cancel link used literal `href="/"` anchors. Both are internal navigation to the application home page, not API/download routes. In the corrected source, the normal Cancel link is at line 158 and the no-script Cancel link is at line 167. The component now imports `Link` from `next/link` and uses `<Link href="/">` in both places. The normal link retains its click handler (stops the countdown), class name, destination and text; `prefetch={false}` preserves the original no-prefetch behavior. The no-script link remains server-rendered as a real anchor when JavaScript is disabled.
2. `react/no-unescaped-entities`: two JSX text nodes contained the apostrophe in `host app's menu`. Both are now `host app&apos;s menu`; the rendered copy is unchanged.

No wording change was made.

## Whole-codebase audit

- 188 `.ts`/`.tsx`/`.mts`/`.cts`/`.jsx` source/test files parsed; 0 syntax diagnostics, including all 56 TSX/JSX files.
- 0 unescaped quote/apostrophe/greater-than/closing-brace characters in JSX text nodes.
- 0 raw literal internal-page anchors using a literal root-relative `href="/..."` (API endpoints excluded).
- Nineteen computed internal-route anchors remain native under the existing `typedRoutes: true` and `scripts/check-catalog-routes.mjs` policy. The route audit explicitly requires computed route strings to remain native; converting them would conflict with the existing typed-route guard or require unsafe route assertions. They are in the admin catalog, catalog research, devices, dashboard, records and smartlinks pages. API/download links, external HTTPS/mailto links, app/browser handoff links and fragment skip navigation are not internal page navigation and remain anchors.

## Verification

Passed:

- Catalog/navigation route policy: 28 assertions; 56 TSX files scanned.
- Design-token audit: 2 CSS files.
- Link-template seed audit: 52 templates, 65 nested fields, 52 SQL upsert rows.
- SQL bind audit: 167 source files, 126 parameterized templates.
- WCAG contrast audit: all configured pairs.
- Device-research safety audit.
- App-link tests: 13/13.
- Device-research/robots tests: 33/33, including TechAPI exact-match and disabled-by-default checks.
- TSX parser and JSX entity audits.

Not run successfully:

- Node is `v22.16.0`; project requires `>=22.22.2`.
- No `node_modules` in this environment. `npm run lint` -> `eslint: not found` (127); `npm run typecheck` and `npm run build` -> `next: not found` (127); `npm run test:unit` -> missing `@playwright/test/cli.js` (1).
- No new build PASS is claimed. The prior ZIP's judge BUILD PASS is preserved as prior evidence; this correction does not change build configuration or dependencies.

## Scope and non-regression

- Version remains 3.0.0.
- No dependency, package-lock, Next, ESLint or TypeScript configuration changed.
- No rule suppression, unsafe cast, `any`, `ts-ignore`, or feature/test removal.
- App/content detection, short-link safety, visitor choices/countdown, QR workflow, previous four judge fixes and TechAPI union/disabled-default behavior are unchanged.

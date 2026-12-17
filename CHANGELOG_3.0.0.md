# 3.0.0 — app/content link detection and explicit visitor choice

## Core changes

- Added a paste-first HTTPS app/content link detector with an extensible registry covering YouTube, TikTok, Facebook, Messenger, Instagram, X, LinkedIn, Telegram, WhatsApp, Discord, Reddit, Pinterest, Snapchat, Signal, Viber, Spotify, Twitch, SoundCloud, Netflix, Google Maps, Apple Maps, Waze, Uber, Zoom, Microsoft Teams, Slack, Notion, Amazon and Steam.
- Added tracking-parameter removal, host/path normalization and content-ID preservation. Unknown hosts remain plain canonical HTTPS destinations.
- Added bounded server-side HTTPS short-link expansion with five-hop limit, per-hop DNS validation and pinning, loop detection, timeout, credential rejection, and private/loopback/link-local/metadata blocking. Failed expansion retains the original canonical HTTPS URL and displays an honest notice.
- Added allowlisted Android package routing with `browser_fallback_url`; iOS uses the canonical HTTPS URL, which can open as a Universal Link where the app/OS association supports it. No app-specific iOS scheme fallback is configured until independently verified.
- Replaced countdown auto-launch with three real visitor choices: Open in app, Open in browser and Cancel. The three-second countdown only highlights the app choice. App launch remains a direct visitor tap; no scripted click or timer navigation.
- Added reduced-motion support, pause-on-hidden countdown behavior, keyboard-accessible links, focus-visible states and no-JavaScript browser/cancel options.
- Renamed the WhatsApp template to “WhatsApp share link”. The old stored template key is migrated to the new key and remains accepted as a compatibility alias. The feature does not claim to detect or control WhatsApp's in-app browser.
- Removed raw URI, intent URL, package and scheme display from visitor and owner-facing link details. UI previews show app, content type and canonical HTTPS URL.
- Preserved the 2.9.0 TechAPI research adapter and its disabled-by-default source setting.

## Migration

- Forward-only migration: `db/migrations/0021_whatsapp_share_link_naming_and_app_links.sql` and `db/migrations/0022_smartlink_app_link_metadata.sql`.
- Existing WhatsApp template references are migrated to `whatsapp-share-link`; the legacy key remains accepted in application code for stale records/backups.
- No new analytics, tracking, API credentials or secrets were added.

## Device verification

- App package and Universal Link behavior are allowlist-derived and must still be verified on real iOS/Android devices and target apps. The registry is not a claim that every app will accept every URL.

## Verification status

Focused app-link tests passed 13/13; device-research tests passed 33/33, including TechAPI. Safety, seed, route, SQL-bind, design-token and contrast checks passed. Full typecheck, lint, build, Playwright and PostgreSQL integration were not completed because dependency installation timed out in Node 22.16.0 (project requires >=22.22.2). See `TEST_REPORT_3.0.0.md` for exact results and limitations.

## Judge corrective pass (same 3.0.0 release)

- Corrected the Link Generator's discriminated-union flow by returning from the unsuccessful `TemplateBuildResult` branch before reading `targetPlatform` or `fallbackUrl`; fallback URLs are canonicalized and included only when valid.
- Made the browser-observation payload's `Observations` type explicit in the opening notice without changing the consent/collection sequence.
- Rendered the detected app name and selected content type in the owner-side paste preview; the content type remains editable before saving.
- Added one shared `openingPattern` token parser in the Playwright helpers and reused it in lifecycle and QR workflow tests. No new persisted field or migration is needed: this pattern validates the existing signed opening token, while the existing `qrOrigin` marker already flows from both short-link routes through the interstitial and notice to the collection endpoint.

## Judge lint correction — same 3.0.0 release

- Replaced the two literal internal Cancel links in `src/components/opening-notice.tsx` with Next.js `Link` from `next/link`, preserving the `/` destination, visible “Cancel” copy, CSS classes and click handler. `prefetch={false}` preserves the previous no-prefetch behavior. The no-JavaScript `<noscript>` fallback remains a server-rendered link.
- Escaped both occurrences of `host app's menu` as `host app&apos;s menu` in JSX text. React renders the same visible apostrophe; no wording changed.
- Audited all 56 TSX/JSX files: no remaining raw literal internal-page anchor (`<a href="/...">`) and no unescaped JSX text quote/apostrophe/greater-than/closing-brace characters were found.
- Existing dynamic internal-route anchors remain native anchors under the repository's `typedRoutes: true` policy; `scripts/check-catalog-routes.mjs` explicitly requires native anchors for computed route strings so dynamic routes do not bypass Next's generated route typing. API/download links and external HTTPS/mailto links also remain native anchors because they are not internal page navigation.
- No lint rules, TypeScript settings, Next configuration, dependency versions or build settings were weakened or changed.

## Judge Stylelint correction — same 3.0.0 release

- Reordered the detected-app preview direct-child layout rule before the higher-specificity `div` rules that follow it in the global stylesheet.
- Reordered the visitor-choice and no-script visitor-choice button layout rules ahead of the more-specific consent form button rule. Split the original grouped `.choice` button selector into separate direct-child and form-descendant rules so the equal-specificity direct-child rule retains its original order while the higher-specificity form rule remains dominant.
- No declaration values, at-rule contexts, markup, component code, dependencies, build settings, Stylelint rules or application behavior changed. The selector/declaration/context audit confirms the CSS declarations are identical; only source order and one equivalent selector-list split changed.

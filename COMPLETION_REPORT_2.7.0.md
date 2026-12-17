# Completion Report — CPA Smartlink 2.7.0

## Baseline and audit correction

Built from the owner-supplied `CPA-Smartlink-Device-Intelligence-2.6.1.zip`.
The stale Workflow 605 test expectation was updated to match the clean alias status (`Invalid short code.`). No removed homepage copy was restored.

## Delivered

### Homepage Link Generator

The new Link Generator appears above URL Shortener. It includes:
- Search and category filters.
- Auto/manual platform filter.
- Application/template selector and action field.
- Contextual fields for URLs, recipient, phone, username, place, coordinates, IDs and package.
- Exact read-only generated URI preview.
- Copy, Test link and Use generated link actions.
- A live enabled-template catalogue fetched from the server.

Initial enabled catalog: 16 documented templates. The UI clearly says device availability varies and labels templates as not device-tested. Candidate schemes and arbitrary app commands are not executable.

### Universal shortener and validation

- Existing HTTP/HTTPS destinations retain the existing public URL and abuse rules.
- Supported non-HTTP routes include `mailto:`, `tel:`, `sms:`, `geo:`, `tg:`, `spotify:`, `market:`, `itms-apps:`, Chrome for iOS and restricted Android `intent://` URLs.
- Android intents accept only HTTP/HTTPS nested URLs, a reviewed package allowlist, `android.intent.action.VIEW`, optional BROWSABLE category and an independently validated HTTPS browser fallback. Components, selectors, arbitrary extras, MIME types, launch flags, duplicate parameters and unapproved packages are rejected.
- Unknown/dangerous schemes (including javascript, data, file, content, blob, FTP, SSH, wallet/payment/authentication and remote-control routes) fail closed.
- URI payload limit: 4096 UTF-8 bytes. Control characters, malformed percent escapes, URL credentials and unsafe/private nested HTTP targets are rejected.
- External fallbacks must be public HTTPS URLs. If no custom fallback is supplied, the signed app landing uses the configured site origin as the fallback if launch fails.

### Automatic external opening after the three-second notice

- Public external destinations never pass through a generic HTTP redirect helper.
- The existing three-second notice/consent flow remains.
- The notice explicitly names the app/handler and shows the exact destination URI/intent before the countdown.
- If the visitor cancels or closes before the three-second countdown completes, the client leaves locally: no consent request, collection request, visitor cookie, device probes or click record are created. The notice counter is incremented only after countdown completion.
- Browser observations are read only after the countdown completes. The visitor cookie is issued only after the accepted consent response.
- After the notice and collection flow completes, external links land on `/open-app/[slug]` with a short-lived HMAC token bound to the link ID and revision.
- The noindex/no-referrer landing automatically attempts `window.location.assign()` to the allowlisted external URI/Android intent or HTTPS universal app link. Its HMAC token is single-use and replay-protected with the existing rate-limit bucket table. It also provides a retry action and an always-visible HTTPS website-fallback button if the browser blocks the launch or the app is unavailable.
- No launch is attempted before the countdown; no hidden iframe or app-installed inference is used. Automatic navigation is a best-effort browser action and may be blocked by platform/browser policy.
- Template enablement and policy version are rechecked during resolution and collection. Disabling an external template prevents old links from launching.
- QR payloads encode the HTTPS short URL, never the external URI.


### Database and admin

Forward-only migration: `0016_universal_link_destinations`.
Adds destination type/scheme/platform/template, external fallback and policy version fields, plus a separate revocable template/evidence table. Existing destinations remain unchanged and are backfilled as `web`. Migration is included but has NOT been run against production.
Admin Smartlinks now filters by search, destination type, scheme, platform, template ID, evidence and link status. It displays template evidence/publication state and supports editing an external HTTPS fallback.

## Verification performed

- TypeScript/TSX syntax parse: 180+ source files, zero parser diagnostics (final count recorded in TEST_REPORT_2.7.0.md).
- URI parser/builder smoke tests: accepted/blocked examples and deterministic Android Intent output passed.
- Strict typecheck passed for the URI modules; isolated typecheck passed for LinkGenerator, public shortener form, OpeningNotice and ExternalAppLauncher.
- Design-token audit: PASS.
- Contrast audit: PASS.
- Catalog typed-route audit: PASS.
- SQL bind-type audit: PASS.
- Device-research safety audit: PASS.
- Archive CRC and SHA256SUMS verification: performed at packaging. Signed app-launch landing tokens are single-use and replay-protected.

## Runtime verification limitation

A fresh full `npm run check`, Next.js production build and full Playwright suite could not be run in this execution environment. Dependency installation did not complete, and the available Node runtime is 22.16.0 while this project requires Node 22.22.2 or newer. The 2.6.1 owner audit reported check/build PASS and 216 passed / 8 failed; this release updates the stale Workflow 605 assertions, but does not claim a fresh 2.7.0 full-suite PASS.

## Known scope limits

- This initial release enables the 16 documented templates listed above. It does not import the full live IANA CSV or publish the long-tail app-scheme candidate directory as executable templates. Those remain research-only expansion work; unknown schemes fail closed.
- No real-device compatibility matrix has been completed. All enabled app templates are labelled documented/not device-tested; actual app availability and launch behavior must be verified on target devices before making stronger claims.
- The template allowlist is stored separately and enforced during create/resolve. Administrative filtering/evidence visibility is included; a dedicated candidate-review workflow is not part of this release.

## Deployment boundary

Source-only release. No production deployment, GitHub, Vercel, Neon or production database changes were made.


## Owner-rule update report

See [OWNER_RULE_UPDATE_2.7.0.md](OWNER_RULE_UPDATE_2.7.0.md) for the replacement auto-launch rule, no-collection cancellation behavior, test coverage and runtime verification boundary.

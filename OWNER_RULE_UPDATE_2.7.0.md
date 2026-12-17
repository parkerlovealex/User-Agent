# Owner Rule Update Report — CPA Smartlink 2.7.0

## Decision applied

The owner’s replacement rule supersedes the previous manual-action/no-auto-launch behavior:

1. The same three-second notice remains.
2. For an allowlisted app target, the notice names the app/handler and shows the exact destination URI, Android intent or HTTPS app link.
3. When the countdown completes, the signed landing automatically attempts to open the target.
4. The landing keeps a retry action and an HTTPS website-fallback button if the browser blocks the launch or the app is unavailable.
5. A visitor who cancels or closes before countdown completion causes no app launch and no application-level collection.

## Implementation

- `OpeningNotice` now defers browser-observation reads until the full countdown completes. Pre-countdown Cancel / Go back is local-only; closing the tab sends no request.
- The proxy no longer sets the visitor cookie on the initial notice response. The cookie is issued only after the accepted-consent response.
- `notice_openings` is incremented only after countdown completion (accepted full-browser flow or server-only fallback). A pre-countdown cancel/close does not increment it.
- The same notice is retained when collection is disabled for an app target; the countdown then navigates to the signed app landing without collecting observations or visit data.
- The notice resolves human-readable app names for native schemes, restricted Android browser intents and explicitly templated HTTPS app links.
- `/open-app/[slug]` automatically attempts `window.location.assign()` after the notice/collection flow. It retains retry and website fallback controls.
- Open-app HMAC tokens are single-use and replay-protected using the existing rate-limit bucket table. No new migration was needed.
- The allowlist, Android intent grammar, public HTTPS fallback validation, QR HTTPS behavior, three-second timing and existing homepage cleanup remain in place.

## Tests and verification

- Updated workflow tests assert no consent/collection request, browser probe, visitor cookie, click row or notice-counter increment for pre-countdown cancel/close.
- Updated lifecycle tests assert that usage caps count completed countdowns, not page loads/cancellations.
- Added browser coverage for app/destination disclosure, automatic launch attempt, retry/fallback, HTTPS app-template storage and single-use landing-token replay rejection.
- Added app-name resolution tests for email, Telegram and Android browser package intents.
- Local URI smoke: 16 allowlisted examples accepted; 17 disallowed examples rejected; app labels, Android fallback parsing and private nested-target/fallback rejection passed.
- TypeScript/TSX parser: 185 files, zero syntax diagnostics.
- Strict URI-module typecheck and isolated LinkGenerator/public-shortener/notice/auto-launcher typechecks passed.
- Design-token, contrast, typed-route, SQL bind and device-research safety checks passed; focused tests passed 27/27.
- The clean-homepage source scan found none of the previously removed copy.

## Runtime and deployment boundary

The complete project check, production build and Playwright/database suite were not run in this environment. Dependency installation did not complete, and the available Node runtime is v22.16.0 while the project requires v22.22.2 or newer. The updated browser/database tests are included but still require execution with the required runtime and configured test database.

Source-only package. No production database, GitHub, Vercel or deployment changes were made. Migration `0016_universal_link_destinations` remains included and unapplied.

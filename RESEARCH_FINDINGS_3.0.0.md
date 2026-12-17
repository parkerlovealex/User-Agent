# App-link research findings incorporated in 3.0.0

Source supplied: `report.md`, read in full. It is a 15-line index/summary dated 2026-12-17/18 and explicitly says the material is index-only and not device-tested. It points to `notes/table1.md`, `notes/table2.md` and `notes/sources.md`; those referenced files were not included in the upload, so no missing per-app claims are inferred.

## Applicable findings applied

- Publish and retain canonical HTTPS links as the default shareable destination.
- Android app opening is attempted only through an intent link with a static allowlisted package and `browser_fallback_url`, activated by the visitor's own tap.
- iOS uses the canonical HTTPS Universal Link first. No custom scheme is emitted unless it has a genuinely verified allowlist entry.
- App Links/Universal Links may be suppressed in some in-app webviews or redirect contexts. The notice keeps a browser choice and does not attempt undocumented forced-exit or escape hacks.
- No arbitrary user URL is sent to an app package. The app and package are selected from the code registry after host/path detection.
- The report notes conflicting or undocumented app-specific schemes and that the Signal official page was not retrieved. Accordingly, the implementation does not invent an iOS scheme fallback or claim device-level verification.

## Conservative interpretation

The report describes a scheme-anchor plus visibility/timer fallback as one possible iOS pattern. The owner order requires Universal Link first and a custom scheme only where genuinely verified. Because the supplied summary does not include per-app source evidence and flags scheme uncertainty, 3.0.0 uses HTTPS Universal Links only and leaves the iOS custom-scheme fallback allowlist empty. This is intentionally conservative; real-device and in-app-webview testing is still required before enabling any scheme fallback.

## No-auto-launch rule

The owner order supersedes the previous 2.7.0/2.9.0 automatic-launch behavior. The three-second timer is highlight-only. Both Android and iOS app routes require the visitor's explicit activation of the Open in app link.

## Explicit order-over-report conflicts and omissions

- The report mentions analytics as part of a possible architecture. The owner order explicitly says **no new tracking**, so no analytics event, identifier or telemetry was added.
- The report sketches an iOS custom-scheme anchor with a visibility/timer fallback. The owner order permits a scheme only when it is genuinely verified; the supplied summary says schemes are undocumented/conflicting and its referenced per-app evidence files were not supplied. Therefore 3.0.0 deliberately leaves the custom-scheme fallback registry empty and uses canonical HTTPS only.
- The report mentions signed slugs as an architecture idea. The owner order does not require a new signing mechanism, and the existing slug/security behavior is preserved rather than introducing a new signature format.
- The report's device QA recommendation remains outstanding. This environment did not run physical-device or in-app-webview tests; no device-level support claim is made.

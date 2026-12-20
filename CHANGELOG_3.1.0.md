# 3.1.0

- Added conversion goals with one-time per-goal postback secrets, SHA-256 secret hashes, HMAC-SHA256 request signatures, idempotency, attribution and rate limiting.
- Added conversion listing and CSV export.
- Added ordered per-link redirect rules, server-side destination validation, first-match resolution and a sample-profile simulator.
- Resolved the matched destination before rendering the visitor notice; the notice continues to display the real final destination domain.
- Preserved the three-second notice, automatic navigation, cancellation semantics, 52 app templates, homepage order, admin authentication/TOTP and 90-day retention.
- Acknowledges Linkrovia (MIT) as conceptual inspiration; no source code was copied.

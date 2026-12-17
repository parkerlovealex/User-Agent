# 3.0.1 — owner navigation correction

- Restore automatic navigation at the end of the three-second notice for all active,
  authorized supported link types, with no additional confirmation screen.
- Keep manual Open in app / Open in browser and Cancel visible during the countdown.
- Automatic navigation is independent of optional device/visit collection. Only
  the existing disclosed manual choice can request consent and receive a collection
  grant. Cancel and page exit before completion do not launch or collect.
- Canonical HTTPS navigation works for plain and recognized web links. Validated
  native URIs are attempted on compatible platforms; a validated browser fallback
  remains available if an external protocol is blocked. No unverified app route
  or new scheme is introduced.
- Preserve no-script static navigation, QR attribution consent rules, prior
  security/lifecycle checks, app detection, CSS judge corrections and catalog fixes.
- No new migrations, dependencies, credentials or deployment actions.

- Repair the pre-existing WhatsApp chat generator alias dispatch (phone/message form) and stale fresh-migration test expectation (22); retain the existing share-link detection/storage alias.

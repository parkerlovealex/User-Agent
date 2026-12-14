# Changelog — CPA Smartlink Device Intelligence 2.3.1

## Scope

2.3.1 is a narrowly scoped correction to the deployed 2.3.0 public shortener. It changes custom-alias validation only. The homepage, automatic slug generator, public link flow, consent engine, admin features, retention and device-intelligence behavior are unchanged.

## Changed

- Custom aliases now accept 4–7 ASCII letters or numbers (`[A-Za-z0-9]{4,7}`).
- Reserved routes remain unavailable, case-insensitive canonical uniqueness remains enforced, and the availability API continues to expose only validity and availability.
- The availability status remains above the custom-alias input with the existing empty, invalid, checking, available, unavailable and error states. The available state remains green with a check icon; invalid, unavailable and request-error states use the red error treatment and X icon.
- Helper, placeholder and API validation copy now says plainly “4–7 letters or numbers.”
- Added forward-only migration `0008_custom_alias_alphanumeric.sql`. It relaxes the custom-alias database CHECK only.
- Added validation, API/workflow, canonical uniqueness, fresh-install and populated-2.3.0-upgrade coverage.

## Explicitly unchanged

- Automatic slugs remain exactly four characters, crypto-random, and drawn from `34679CdfHjKmnPrUvWxY`, with at least one uppercase letter, lowercase letter and digit. The theoretical automatic pool remains 67,200.
- Migrations `0001–0007` remain byte-identical to the deployed 2.3.0 source.
- Reserved routes remain blocked by application validation.
- Canonical lowercase slug uniqueness and the database unique index are unchanged.
- Consent content and settings revision are unchanged; migration 0008 does not invalidate outstanding consent openings because it changes no consent or collection behavior.
- Consent-first collection, Decline zero-intelligence handling, Fingerprint v1 production duplicate decision, Fingerprint v2 shadow-only behavior, trust scoring and 90-day retention are unchanged.
- No paid services, BotID, prohibited collection signals or production operations are introduced.

## Verification

See `TEST_REPORT_2.3.1.md` for commands actually run and the exact NOT VERIFIED list.

# Security notes — CPA Smartlink Device Intelligence 2.3.1

2.3.1 changes only the accepted character set for user-selected custom public aliases. The accepted set is ASCII letters and digits, length 4–7. The server rejects punctuation, whitespace, underscores, invalid lengths and reserved routes. Case-insensitive uniqueness continues to be enforced by the generated canonical slug and database unique index.

Automatic aliases remain independently generated with cryptographic randomness from `34679CdfHjKmnPrUvWxY`, exactly four characters, with at least one uppercase letter, lowercase letter and digit. The custom alias validator is not used to relax automatic slug validation.

Availability responses remain boolean-only, rate-limited and private/no-store. Creation revalidates server-side and database uniqueness handles races. No destination/owner data is revealed by availability checks.

No consent, visitor intelligence, fingerprint, trust, retention, decline, rate-limit or deployment behavior changed. No paid services or external providers were added.

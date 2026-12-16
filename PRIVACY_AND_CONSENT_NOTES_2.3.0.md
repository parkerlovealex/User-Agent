# Privacy and consent notes — CPA Smartlink Device Intelligence 2.3.0

## Public homepage

The homepage displays the current request's full User-Agent and a public IP address only when the trusted Vercel forwarded-client-IP header is available. These values are rendered for the current visitor and are not written to Smartlink analytics, device records or application-created logs. The homepage does not fingerprint, probe browser capabilities, call the consent endpoint or create visit records. Responses are dynamic and private no-store.

## Public URL creation

Anonymous shortener creation stores the destination, slug, internal administrative name/number, source, status and timestamps. It does not create a visitor record or collect a visitor User-Agent or IP address. Availability checks reveal only validity and a boolean availability result. Rate-limit buckets use HMACed trusted IP values rather than raw IP addresses.

## Destination transparency

Before a visitor makes a choice, the interstitial displays the destination host and full URL. For administrator-created links whose configured decline fallback differs from the destination, the fallback host and URL are also shown. Social preview metadata is branded and does not import destination-page metadata.

## Consent choices

- **Accept:** after a valid affirmative choice, the existing 2.2.0 collection workflow may process the documented consented signals. Fingerprint v1 remains the production duplicate decision; v2 remains shadow-only. Trust scoring is explanatory and cannot block navigation or change the destination.
- **Decline:** only minimal link, time and decision accounting is stored. No IP, User-Agent, browser/device signals, fingerprint, trust score, Vercel metadata or external intelligence is stored. Public shortener links continue to their destination. Administrator-created links continue to their configured fallback.

The host infrastructure still necessarily processes connection metadata to serve HTTP requests; this is not application-level Smartlink analytics.

## Retention and transparency

The existing 90-day default retention is preserved, as are existing configured retention values and visit expiries. Abuse reports use the configured retention period and are deleted by the scheduled retention job. The privacy page and the consent notice saved with accepted visits are updated in this release.

For the complete field-by-field inventory, sources, purposes, exclusions, fingerprint rules and retention details, see `PRIVACY_AND_SIGNAL_CATALOG_2.3.0.md`. BotID is omitted because after-Accept-only client injection could not be guaranteed. No paid provider, accessibility-preference signal or rejected fingerprinting method is introduced.

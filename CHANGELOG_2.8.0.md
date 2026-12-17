# Changelog — 2.8.0

## Popular-app Link Generator and mobile layout

- Expanded the catalogue from 16 to 52 templates (36 additions) without duplicating the original Website, browser, email, phone, SMS, WhatsApp, Telegram, Maps, Spotify, YouTube, Play Store or App Store entries.
- Added Snapchat; Instagram profile/post/reel; Facebook profile/post; Messenger chat; TikTok profile/video; X profile/post; LinkedIn profile/company; Discord user/invite; Reddit profile/community/post; Pinterest profile/pin; Signal chat; Viber chat; Netflix title; Twitch channel; SoundCloud profile/track; Waze navigation; Uber destination; Zoom meeting; Microsoft Teams chat; Slack channel; Notion page; Amazon product; and Steam app/profile.
- Added embedded inline SVG brand marks for app templates. The app picker does not use emoji, hotlinked icon URLs, or generic letter placeholders.
- Changed the category filter to one horizontal-scroll row. With All selected, populated categories each render as their own horizontal-scroll row of app tiles; selecting a category or searching narrows those rows. App tiles no longer wrap into a multi-column grid.
- Removed the nonessential Generate-section tagline, format-reference paragraph and default explanatory status copy. Search, selected-app fields, link preview, Copy, Test and Use actions remain.
- Removed the empty availability-status placeholder from the URL Shortener when no custom code is entered and tightened the form spacing, reducing the gap between Destination URL and Custom short code.
- Preserved the three-second notice, app-name/destination disclosure, cancel-before-countdown behavior, and automatic launch attempt. Ordinary HTTPS app routes use the same HTTPS URL as the safe browser fallback. The WhatsApp click-to-chat handoff retains the original destination as its fallback; Viber's native URI uses `https://www.viber.com/` as its explicit fallback.
- Added forward-only migration `0018_add_popular_app_link_templates.sql` with 35 candidate rows and migration `0019_whatsapp_in_app_browser_link_template.sql` with one WhatsApp browser-handoff candidate. The 16 original rows remain in migration 0017.
- Updated the seed checker to reconcile 52 catalogue templates against 52 rows across migrations 0017–0019, including field contracts, source URLs, link status, brand icon names, enablement and migration ledger entries.
- Updated migration, browser acceptance and unit test expectations to 19 ledger entries and 52 enabled templates.

## Honest app-handoff status

- `fallback-only`: a public HTTPS route is available as a safe browser fallback; native app handoff has not been verified on a physical device.
- `not-verified`: the app-specific handoff route is not verified. Viber is the only new template using a custom URI and is explicitly marked not verified.
- `verified`: reserved for a future owner-approved physical-device test. No new template is marked verified in 2.8.0.
- Catalogue totals: 42 fallback-only, 10 not-verified, 0 verified.

## Migration and deployment

Run `npm run db:migrate` against the same database used by `DATABASE_URL` before serving 2.8.0. A fresh database should have 19 migration-ledger rows and 52 enabled/published templates. Do not deploy this audit archive without the required Node 22.22.2+ dependency-backed checks and staging migration test. No production database, GitHub, Vercel or live deployment operation was performed.

- Added a WhatsApp browser-handoff template using the official `https://wa.me/?text=` click-to-chat route. It pre-fills the HTTPS destination for the user to send to a contact; it does not claim to force arbitrary pages into WhatsApp's in-app browser. The original HTTPS destination is retained as the shortener fallback, and the template is marked fallback-only.

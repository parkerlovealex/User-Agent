# 2.8.1 Current App Icon Audit

**Audit date:** 2026-12-17  
**Baseline:** `CPA-Smartlink-Device-Intelligence-2.8.1-compact-app-drawer.zip`  
**Scope:** Every `BrandAppIconName` rendered by the Link Generator picker.

## Result

- 32 brand icon names audited.
- 32 switch cases remain present; no missing or extra brand icon cases.
- 27 icon compositions refreshed to match current publisher/store artwork checked on 2026-12-17.
- 5 icon compositions retained because the current listing/brand artwork still matches the existing glyph.
- All marks remain inline SVG. No remote image, external SVG URL, CSS background URL, or hotlinked asset was added.
- The 32×32 SVG viewBox and existing compact tile/icon-well sizing are retained; the vector marks stay sharp when rendered in the existing ~48px icon wells.
- Tile status labels remain absent. Template status is still shown only in the selected-template area.
- Search, category scrolling, selected form, and preview/action behavior were not modified.

**Asset provenance note:** Current official Google Play/App Store listing artwork and primary brand resources were used as visual references. The project uses locally authored inline SVG vector recreations sized for the picker; these are not the brands' original downloadable SVG files and are not represented as licensed/endorsed official source files. No third-party icon font or external asset dependency was added.

## Updated icons (27)

| App             | Current appearance applied                                                        | Previous picker appearance corrected                              |
| --------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Amazon          | Kraft parcel/box, blue tape, black smile                                          | Old lowercase “a”/smile wordmark                                  |
| Facebook        | Blue rounded-square field with white `f`                                          | Blue circle mark on transparent tile                              |
| Google Maps     | White rounded-square field, multicolor gradient pin with white center             | Older flat segmented pin without the current white app-icon field |
| Instagram       | Current vivid multistop gradient square and white camera glyph                    | Flat magenta/purple camera tile                                   |
| Messenger       | Blue chat bubble and white lightning mark                                         | Older blocky chat/bolt construction                               |
| Netflix         | Black app field with two-tone red `N` ribbon                                      | Single-tone red `N`                                               |
| Reddit          | Orange rounded-square field with white Snoo head/antenna                          | Standalone Snoo inside a conversation bubble                      |
| Signal          | Blue gradient app field, white outlined chat bubble and dashed outer ring         | Old circular-arrow/chat construction                              |
| Slack           | White app field and rounded four-color octothorpe/pill geometry                   | Hard-edged block construction without the current app-icon field  |
| Snapchat        | Snap Yellow field, white Ghost with black outline and subtle yellow burst details | Solid black Ghost silhouette on plain yellow                      |
| SoundCloud      | SoundCloud Orange field and seven-bar black cloudmark                             | Older cloud/wave drawing with fewer bars and reversed contrast    |
| Steam           | Dark app field with blue gradient and white Steam mark                            | Flat near-black circular field                                    |
| Microsoft Teams | White app field with current overlapping blue/purple people mark                  | Older `T` plus people symbol                                      |
| TikTok          | Black app field, white note with cyan and red offsets                             | Note mark without the current black app field/white foreground    |
| Twitch          | Black app field, neon purple gradient chat outline and white glyph                | Purple glyph on transparent field                                 |
| Uber            | Black app field with white `Uber` wordmark                                        | Old standalone `U` monogram                                       |
| Viber           | Purple gradient app field, white chat/phone mark and call arcs                    | Flat purple chat tile                                             |
| WhatsApp        | Green rounded-square field, white outlined chat ring and handset                  | Green circle and solid-bubble construction                        |
| Waze            | Cyan app field, white outlined Waze face, smile and wheels                        | Simplified cyan bubble face                                       |
| Spotify         | Black app field, green disc and black soundwaves                                  | Green disc on transparent field                                   |
| X               | Black app field with white X mark                                                 | Black X on transparent field                                      |
| Google Play     | White app field and multicolor Play triangle                                      | Standalone triangle on transparent field                          |
| Zoom            | Blue gradient app field and white `zoom` wordmark                                 | Camera glyph                                                      |
| Notion          | White field, black cube/box and serif `N`                                         | Flat `N` inside a simple outline                                  |
| YouTube         | White app field, red rounded rectangle and white play triangle                    | Red play mark on transparent field                                |
| Chrome          | White app field with current multicolor circular Chrome mark                      | Grey circular backing without the current white app-icon field    |
| Apple Maps      | Colorful map field with blue glass-style navigation arrow                         | Older flat road lines and location dot                            |

## Retained icons (5)

| App       | Why unchanged                                                                                                                                      |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| LinkedIn  | Current app tile remains the blue square with white `in` mark; the current Google Play listing (updated 2026-12-16) retains this treatment.        |
| Discord   | Current app tile remains Blurple with the white Clyde mark; the current Google Play listing (updated 2026-12-14) retains this treatment.           |
| Pinterest | Current app icon remains the red circular badge with white `P`; the current Google Play listing artwork matches the existing picker mark.          |
| Telegram  | Current app icon remains the blue circle with white paper-plane mark; the current Google Play listing artwork matches the existing picker mark.    |
| App Store | Current app mark remains the blue rounded square with the white stylized `A`; Apple’s App Store identity/marketing resources remain the reference. |

## Sources checked

The store listings below expose the publisher-provided current icon artwork and current update metadata. They were used as the app-icon reference rather than relying on stale third-party logo packs:

- Snapchat: https://play.google.com/store/apps/details?id=com.snapchat.android
- Instagram: https://play.google.com/store/apps/details?id=com.instagram.android
- Facebook: https://play.google.com/store/apps/details?id=com.facebook.katana
- Messenger: https://play.google.com/store/apps/details?id=com.facebook.orca
- TikTok: https://play.google.com/store/apps/details?id=com.zhiliaoapp.musically
- Signal: https://play.google.com/store/apps/details?id=org.thoughtcrime.securesms
- WhatsApp: https://play.google.com/store/apps/details?id=com.whatsapp
- Amazon: https://play.google.com/store/apps/details?id=com.amazon.mShop.android.shopping
- Google Maps: https://play.google.com/store/apps/details?id=com.google.android.apps.maps
- Netflix: https://play.google.com/store/apps/details?id=com.netflix.mediaclient
- Reddit: https://play.google.com/store/apps/details?id=com.reddit.frontpage
- Steam: https://play.google.com/store/apps/details?id=com.valvesoftware.android.steam.community
- Spotify: https://play.google.com/store/apps/details?id=com.spotify.music
- X: https://play.google.com/store/apps/details?id=com.twitter.android
- Uber: https://play.google.com/store/apps/details?id=com.ubercab
- Viber: https://play.google.com/store/apps/details?id=com.viber.voip
- Waze: https://play.google.com/store/apps/details?id=com.waze
- Twitch: https://play.google.com/store/apps/details?id=tv.twitch.android.app
- Zoom: https://play.google.com/store/apps/details?id=us.zoom.videomeetings
- Notion: https://play.google.com/store/apps/details?id=notion.id
- YouTube: https://play.google.com/store/apps/details?id=com.google.android.youtube
- Chrome: https://play.google.com/store/apps/details?id=com.android.chrome
- Google Play: https://play.google.com/store/apps/details?id=com.android.vending
- LinkedIn: https://play.google.com/store/apps/details?id=com.linkedin.android
- Discord: https://play.google.com/store/apps/details?id=com.discord
- Pinterest: https://play.google.com/store/apps/details?id=com.pinterest
- Telegram: https://play.google.com/store/apps/details?id=org.telegram.messenger
- Microsoft Teams (App Store): https://apps.apple.com/us/app/microsoft-teams/id1113153706
- Apple Maps (App Store): https://apps.apple.com/us/app/apple-maps/id915056765
- Apple Maps current icon snapshot (third-party capture; visual reference only): https://appicon.lumiora.ai/app/apple-maps-915056765
- App Store identity: https://developer.apple.com/app-store/marketing/guidelines/

Additional primary brand references used for mark shape/usage:

- LinkedIn brand guidelines: https://brand.linkedin.com/
- Discord brand assets: https://discord.com/branding
- Pinterest brand guidelines: https://business.pinterest.com/brand-guidelines/
- Telegram press/logo resources: https://telegram.org/press
- TikTok brand and design guidelines (updated 2026-12-07; official asset-only and permission rules): https://developers.tiktok.com/docs/en/getting-started-design-guidelines?enter_method=left_navigation
- Meta Instagram brand resources: https://www.meta.com/brand/resources/instagram/instagram-brand/
- Meta Messenger icon update: https://www.meta.com/brand/resources/facebook/messenger-icon/
- Snap brand guidelines: https://assets.ctfassets.net/dwtpq5hdcqjg/5vPcFXKyE0AFJQ1OvG5Ql5/eb2423503825ca597037fbca461da9c7/Snapchat_2025_Brand_PDF_6-3-25.pdf
- Signal brand assets: https://signal.org/brand/
- SoundCloud brand guidelines/media kit: https://soundcloud.com/company/media-kit/
- Reddit brand guidelines: https://redditinc.com/brand
- Netflix brand assets: https://brand.netflix.com/
- Apple icon design guidance: https://developer.apple.com/design/human-interface-guidelines/app-icons/

## Files and behavior

Only `src/components/brand-app-icon.tsx` changes application source. The app catalog, template seeds, categories, search logic, selection state, selected-item status, form fields, preview, Copy/Test/Use actions, 3-second opening notice, and all CSS/layout files remain unchanged from the 2.8.1 baseline.

## Brand-asset permission caveat

Some primary brand pages explicitly restrict use to their downloadable official assets or require permission. The inline SVGs in this project are local visual recreations for app identification, not the original official asset-pack files. In particular, Meta, Snap, Signal, TikTok, Discord, Pinterest, and LinkedIn publish brand-use restrictions; the current visual match does not itself grant permission or imply partnership/endorsement. For a public/commercial release, replace those local recreations with the official downloaded assets only after satisfying each brand's terms and permissions. TikTok's current developer guidelines explicitly require prior written permission and say not to redraw/recolor/modify its logos; Signal likewise says to use only its official logo and not modify it; Discord and LinkedIn also restrict brand-asset use to approved resources. App Store and Google Play artwork can differ by platform and region. This audit therefore verifies visual currency against current store/brand references, not legal authorization.

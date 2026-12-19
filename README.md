<div align="center">

<img src="public/favicon.svg" alt="Smartlink logo" width="96" height="96" />

# Smartlink

**Your User-Agent, public IP, app links and short URLs — one clean page, no account.**

[![Live](https://img.shields.io/badge/Live-youruseragent.vercel.app-0f766e)](https://youruseragent.vercel.app/)
[![Version](https://img.shields.io/badge/Version-3.0.1-111827)](#version)
[![Next.js](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6)](https://www.typescriptlang.org/)

**[Open Smartlink](https://youruseragent.vercel.app/)** · [Privacy](https://youruseragent.vercel.app/privacy) · [Link Tools](https://youruseragent.vercel.app/tools)

</div>

Smartlink shows the User-Agent and public IP your browser sends, generates direct app or web links for 52 popular apps, and shortens any public link — including app links — into a clean short URL. Paste a YouTube, Telegram, Snapchat or any supported app link and Smartlink detects the app and content automatically.

## Screenshots

| Phone | Desktop |
| --- | --- |
| <img src="screenshots/phone.png" alt="Smartlink on phone" width="320" /> | <img src="screenshots/desktop.png" alt="Smartlink on desktop" width="640" /> |

## Features

- **Your User-Agent and public IP** — shown instantly, one-tap copy, nothing stored from viewing the homepage
- **App link generator** — 52 app templates in compact icon rows: Browser, Email, Social, Messaging, Phone, Maps, Media, Productivity, Stores and more
- **Paste any app link** — auto-detects app and content type (video, profile, channel, post, chat) for 29 supported apps
- **URL shortener, no account** — 4-character auto codes or your own 4–7 letter/number code with live availability check
- **3-second opening notice** — every short link names its destination, counts down 3 seconds, then opens automatically; Cancel or close before it ends and nothing opens or is collected
- **Open in app or browser** — manual choices stay available during the countdown, with honest HTTPS fallback when an app is not installed
- **QR Studio, bulk import, link lifecycle** — QR codes, CSV/XLSX bulk creation, expiry, passwords and click limits
- **Device intelligence admin** — private console with records, trust scoring, a 30-field device catalog in 7 sections, and automatic free research to fill missing device data
- **Abuse protection** — rate limits, abuse reports, emergency disable, security center with TOTP and audit search

## How it works

1. Open [youruseragent.vercel.app](https://youruseragent.vercel.app/) — your User-Agent and IP are at the top.
2. Pick an app tile, or paste an app link into the shortener — Smartlink detects the app for you.
3. Copy your short link and share it anywhere.
4. Visitors see a 3-second notice naming the destination, then the app or website opens automatically. Cancel stops everything.

## Privacy and safety

- Homepage viewing stores nothing
- Link data is collected only when a link actually opens, as described in the [Privacy Policy](https://youruseragent.vercel.app/privacy)
- Cancel or close during the countdown — zero collection, by construction
- No canvas/audio fingerprinting, no GPS, no WebRTC probing, no cross-site tracking
- Destination domain is always shown before opening — no cloaking
- Records are retained for 90 days, then deleted

## Tech stack

- Next.js 16, React 19, TypeScript
- Neon PostgreSQL
- Vercel hosting and cron
- Lucide icons, Inter font
- Playwright test suite

## Setup

```bash
npm ci
npm run db:migrate
npm run dev
```

Environment variables are listed in `.env.example`. Set `NEXT_PUBLIC_SITE_URL` to your public origin — production uses `https://youruseragent.vercel.app`.

## Project structure

- `src/app` — pages, API routes, admin console
- `src/components` — homepage, link generator, shortener, opening notice
- `src/lib` — device intelligence, app-link detection, research adapters
- `db/migrations` — forward-only database migrations
- `tests` — Playwright and unit tests
- `screenshots` — README screenshots

## Data and credits

- Device research uses GSMArena, Wikidata, Wikipedia and [TechAPI](https://github.com/GetTechAPI/TechAPI) (CC-BY-SA 4.0), candidate-grade with source URL per field — never invented data
- App names and icons belong to their respective owners

## Version

Current version **3.0.1** — 3-second auto-open for every link type, paste-any-link app detection, honest WhatsApp share link naming. Release notes: `CHANGELOG_3.0.1.md`.

## Author

Built by [Sudipto Kumar](https://github.com/SudiptoKumar) — [Portfolio](https://sudiptokumar.vercel.app) · [X](https://x.com/SudiptoKarn)

# Product

<!-- impeccable:product-schema 1 -->

## Platform

web (landing page in `site/`, static HTML/CSS/JS on Cloudflare Pages). The product itself is an Electron desktop app for Windows.

## Users
Anyone who spends long stretches at a Windows PC and wants a calm focus ritual: students, people who code, read, or work remotely. Often at night, in their own room.

## Product Purpose
Toca Foco is a free Windows beta: a Pomodoro timer living inside a cozy isometric 3D room (pixel or smooth 3D rendering). The avatar walks around the room and sits at the computer when a focus session starts. Success for the site: a visitor understands that in seconds, tries the room, and downloads the installer or portable build.

## Positioning
The timer is a place, not a widget: a small room on your desktop that reacts to your focus (avatar sits to work, pets and plant grow with focused minutes, no punishment for breaks). Works fully offline without an account; optional live study rooms with friends.

## Operating Context
Runs on the desktop in window sizes 1x, 2x, 3x and Mini. Moods: night, rain, morning, sunset. Downloads come from GitHub Releases (devxande/toca-foco): `Toca-Foco-Setup.exe` and `Toca-Foco-Portable.exe` via `/releases/latest/download/`. Unsigned beta, so Windows SmartScreen may warn.

## Capabilities and Constraints
- Pomodoro (focus/break), dockable notepad, pets (cat, dog) and plant that evolve, rest days and vacation mode.
- 10 bundled CC0 lo-fi tracks, YouTube/Spotify embeds, ambient mixer (rain, fireplace, café).
- Optional account for live shared study rooms (Cloudflare Workers + D1 + Durable Objects), synced avatars, moderated chat, host-led Pomodoro.
- Windows 10/11 64-bit only; ~150 MB.
- Site is bilingual PT-BR (default) and EN.
- Community stats endpoint: `toca-foco-api.tocafoco.workers.dev/api/stats/community` (parsed by `site/app.js`, covered by tests).

## Brand Commitments
- Name "Toca Foco", icon `site/icon.png`. Art, scenes, screenshots and site copy are All Rights Reserved (see `ASSET-LICENSE.md`); keep copyright headers. Code is MIT.
- Voice: plain, warm Brazilian Portuguese; no hype, no AI-sounding marketing copy.

## Evidence on Hand
- Real app screenshots: `site/screenshots/` (night, night_hud, rainy, morning, sunset, mini).
- The real 3D room code (`src/scene3d.js`, three.js) that can run in the browser.
- Live community numbers (hours focused, students) from the API, when available.
- No testimonials, press, or user counts beyond the live API: do not invent any.

## Product Principles
1. Show the room, not claims about it.
2. Calm over gamified: progress without punishment.
3. Local first: works offline, no account required.
4. Honest beta: say what it is (free, Windows-only, unsigned) plainly.

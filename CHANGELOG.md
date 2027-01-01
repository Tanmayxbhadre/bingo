# Changelog

## Play-first interface (2027-01-01)

- Rebuilt the homepage with a compact illustrated intro, stronger play actions, visible rules below the controls, and responsive cards.
- Introduced a light match canvas with accessible game-state colors, a visible latest-call and marked-count HUD, and a recent-call strip on the board.
- Improved mobile room navigation, lobby player density, room capacity information, and actionable marking guidance.
- Retained the existing server-authoritative 1–25 manual-call/mark gameplay and five-line win condition. No new runtime dependencies.

## Game-night visual redesign (2026-12-31)

- Introduced a cohesive violet, warm ivory, gold and mint identity with original static Bingo artwork and a compact TryBingo wordmark.
- Refined phone and desktop home, private-room lobby, live board states, player list, chat, profile customizer and result screen.
- Fixed sidebar overflow near the desktop breakpoint and shortened the landscape room toolbar while keeping 44px minimum card taps.
- Kept server-authoritative gameplay, explicit focus and reduced-motion support; added a single earned-line stamp animation. Updated the PWA cache for the new theme.

## Mobile UX and playtest refinements (2026-12-25)

- Rebuilt mobile home, room, board, profile, chat and result screens with clear touch controls, lighter effects, and accessible focus/connection states.
- Prevented stale call acknowledgments and redundant duplicate-mark state broadcasts.
- Fixed an intentional Leave racing the route recovery effect, avoiding ghost rejoining and false room errors while preserving explicit joins and reconnects.
- Clarified rules and actual completed-line results; added a missed-mark reminder, private host Pause/Resume, and a spectator Watch view with live/final standings.
- Clarified that career stats are browser-local and include solo practice. Bumped the service-worker cache for the release.
- Validated 120 automated tests and controlled browser gameplay, including mobile layouts, host migration, late join, victory and rematch. Physical-device performance remains unverified.

## Mobile performance hotfix (2026-12-23)

- Isolated countdown and reaction rendering, reused unchanged room state, and deferred hidden gameplay panels.
- Added immediate pending-cell feedback without predicting server acceptance; simplified touch styles, removed perpetual mobile motion, bounded and cancelled victory confetti.
- Split home, gameplay and policy bundles; load room chunk while room request is in flight. Refresh stale lazy chunks once, defer service-worker registration and avoid blocking on cache writes.
- Reduced noisy per-mark chat payloads and redundant audio feedback. 112 automated tests (39 files).


## Gameplay reliability and mobile audit (2026-12-23)

- Fixed repeated turn timeouts, disconnect and host migration, solo bot lifecycle, pause/resume, rejected move handling, and rematch state.
- Added private resume keys, per-round identifiers, and integer validation.
- Improved phone header, board sizing, compact home profile, scrollable dialogs, keyboard focus and reduced-motion behavior.
- Network-first PWA navigation avoids stale-client deployments.
- Patched dependency advisories; Node 20+ required. Tests: 110 (38 files); CI targets Node 22 and 24.


All notable changes to **Bingo.io** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.4.0] - 2026-11-24

### Added
- **Arcade UI & Mobile Overhaul**: Tactile 3D beveled Bingo tiles, wax-seal dauber stamps, chunky 3D B-I-N-G-O toy blocks, single-row mobile HUD header, and live matchup scoreboard ribbon.
- **In-Game Reaction Dock**: Persistent `EmojiReactionTray` during gameplay on mobile and desktop.
- **Poki SDK v2 Integration**: Added official Poki SDK lifecycle hooks (`gameplayStart`, `gameplayStop`, commercial/rewarded break wrappers) and release guide.
- **Custom Domain (`trybingo.me`)**: Configured canonical URLs, Open Graph metadata, `robots.txt`, and `sitemap.xml` for `trybingo.me`.

### Fixed
- Resolved deep-link room routing asset base path and added `ErrorBoundary` diagnostics.
- Fixed missing `useEffect` import in `SkribblBingoCard.jsx`.

---

## [1.3.0] - 2026-11-13

### Added
- **Play vs AI Bot (Solo Mode)**: Single-player mode allowing instant gameplay against an intelligent AI bot (`BingoBot 🤖`) without waiting for other players.
- **AI Decision Engine**: Evaluates 12 line trajectories (5 rows, 5 columns, 2 diagonals) with human-like delays (1.2–2.2s calling, 400–1000ms marking).
- **Lobby Bot Support (`+ Add Bot 🤖`)**: Room hosts can populate empty player slots with AI bots.
- **Bot Player Badges**: Distinct visual `🤖 BOT` badges across player lists, leaderboards, and mobile sidebars.
- **Automated Bot Test Suite**: Added 4 unit tests covering bot initialization, number selection heuristics, reaction marking, and winning moves.

---

## [1.2.0] - 2026-11-10

### Added
- **Player Career Stats & Win Streaks**: Local persistence tracking total games played, wins, win streaks, career best streaks, and total lines completed.
- **Career Rank Progression**: Progressive badges from Rookie (🥉), Apprentice (🎖️), Bingo Scout (🎯), Bingo Star (⭐), Champion (🏆), to Grandmaster (👑).
- **Social Sharing & Open Graph**: 1200x630 rich preview cards, dynamic metadata tags, and 1-tap WhatsApp room sharing.
- **Legal Compliance Pages**: Integrated Privacy Policy (`/privacy`) and Terms of Service (`/terms`) routes.
- **SEO Optimization**: Added `robots.txt` and `sitemap.xml` for search crawler indexing.

---

## [1.1.0] - 2026-11-08

### Added
- **PWA & Mobile Ready**: Web App Manifest (`manifest.webmanifest`), home-screen installation icons, and theme configuration.
- **Haptic Feedback**: Vibration triggers on mobile devices when marking cells, calling numbers, or winning.
- **Web Game Portal Support**: Clean iframe/embed responsiveness for portals such as CrazyGames and itch.io.
- **Interactive Emoji Floating Reactions**: Real-time animated emoji reactions floating over the bingo board.

---

## [1.0.0] - 2026-11-07

### Added
- **Initial Release**: Real-time multiplayer 5x5 Bingo with skribbl.io inspired visual art direction.
- **Authoritative Server**: Node.js & Socket.io authoritative room engine preventing cheating and desync.
- **Private & Public Rooms**: Instant room codes with 45s turn timers and automated timeout handling.
- **Interactive Chat & Avatars**: In-room live chat and modular avatar customizer with vibrant color themes.


# 🎯 Bingo.io — Real-Time Multiplayer 5x5 Bingo Game

[![Live Demo](https://img.shields.io/badge/demo-trybingo.me-blue?style=for-the-badge&logo=render)](https://trybingo.me)
[![Tests](https://img.shields.io/badge/tests-110%20passed-brightgreen.svg?style=for-the-badge)]()
[![PWA Ready](https://img.shields.io/badge/PWA-installable-orange.svg?style=for-the-badge&logo=pwa)]()
[![License](https://img.shields.io/badge/license-MIT-purple.svg?style=for-the-badge)](./LICENSE)

**Bingo.io** is a full-stack, browser and mobile-friendly real-time multiplayer Bingo game inspired by the cheerful, playful aesthetic of *skribbl.io*. Friends can create custom rooms, share invite links, and play 5×5 classic Bingo together with real-time turn synchronization, mobile haptics, live chat, and instant 5-line win detection.

---

## 🎮 Live Game
👉 **Play now:** [https://trybingo.me](https://trybingo.me) (or [https://bingo-jo21.onrender.com](https://bingo-jo21.onrender.com))

---

## 🚀 Key Features

- **Play vs AI Bot (Solo Mode)**: Jump straight into solo matches anytime without waiting for other players. Features an intelligent heuristic AI decision engine evaluating 12 line trajectories with realistic human-like thinking delays (1.2–2.2s).
- **Lobby Bot Support (`+ Add Bot 🤖`)**: Hosts can populate empty room slots with intelligent AI bots on demand.
- **Player Stats & Career Win Streaks**: Local persistence tracking total games played, wins, win streaks, career best streaks, and total lines completed.
- **Career Rank Progression**: Progressive badges from Rookie (🥉), Apprentice (🎖️), Bingo Scout (🎯), Bingo Star (⭐), Champion (🏆), to Grandmaster (👑).
- **Authoritative Server Engine**: All cards (numbers 1–25), turn management, automatic verification, and line calculations are strictly validated by the server to prevent cheating or client-side tampering.
- **Turn-Based Multiplayer Interaction (Skribbl.io Style)**:
  - Both players share numbers 1–25 in independently scrambled 5×5 grids.
  - Players take turns picking a number from their card to call it.
  - When an opponent calls a number, the player clicks it on their card to stamp a red crayon `✕` with instant 0ms optimistic visual feedback.
- **Winning Condition (ANY 5 Lines)**: The first player to complete any 5 lines (rows, columns, or diagonals) wins BINGO! Intersecting cells contribute to multiple lines.
- **PWA (Progressive Web App)**: Service Worker asset caching, Web App Manifest, installable directly on Android, iPhone, and desktop browsers without going through app stores.
- **Mobile Haptic Feedback**: Physical vibration feedback when stamping numbers, receiving turn alerts, or winning.
- **Social Sharing & Rich Link Previews**: 1200x630 OpenGraph cards, dynamic room meta tags, and 1-tap WhatsApp invitation sharing.
- **Vibrant & Dynamic Background**: Smoothly panning diagonal comic polka-dot patterns, radiant ambient glow orbs, and floating 3D-illustrated glossy Bingo balls drifting across the viewport.
- **Tactile Mobile Arcade HUD**: Single-row mobile header, segmented tab switcher, 3D beveled tiles with zero-delay tap response, live matchup scoreboard, and an in-game emoji reaction dock.
- **Real-Time Multiplayer Lobby**:
  - 6-character room codes.
  - 1-click invite link copying.
  - Host migration if the host disconnects.
  - Reconnection grace period preserving player card and match progress.
  - Host controls: turn duration (30s, 45s, 60s), pause/resume, and "Play Again" rematch without leaving the room.
- **16 Custom Comic Avatars**: Full avatar customizer with chunky 3D buttons, comic colors, and an expressive doodler roster.
- **Live Room Chat & Floating Reactions**: Room messaging with username, avatar, timestamps, quick emoji reactions, and rate limiting.
- **Synthesized Web Audio API**: Zero-asset audio synthesizer with mute toggle, plus confetti explosion for winners.
- **Web Portal Ready**: Fully compatible with game portals like itch.io and CrazyGames.

---

## 🛠️ Technology Stack

### Frontend
- **React 18** (SPA with hooks and Context API)
- **Vite** (Next-generation lightning-fast build tool)
- **Tailwind CSS** (Custom playful color palette and animations)
- **React Router 6** (Seamless client-side routing)
- **Socket.IO Client** (Real-time WebSocket communication)
- **Lucide React** (Clean, playful UI iconography)
- **Canvas-Confetti** (Winner celebration effects)
- **Web Audio API** (Zero-asset audio synthesizer)

### Backend
- **Node.js** (v20+; Node 22 or 24 recommended)
- **Express.js** (HTTP REST and static file serving)
- **Socket.IO** (Real-time bidirectional event pipeline)

### Testing
- **Vitest** (Unit and integration tests for game engine and multiplayer rooms)

---

## 🏃 Local Development Setup

### Prerequisites
- Node.js (v20 or higher; Node 22 or 24 recommended)
- npm (v9 or higher)

### Installation
```bash
# Clone the repository
git clone https://github.com/Tanmayxbhadre/bingo.git
cd bingo

# Install all dependencies from the committed lockfile
npm ci

# Start development servers (Vite on :5173 and Express on :4000)
npm run dev
```

### Running Tests
```bash
# Run all Vitest test suites
npm test

# Run match simulation test
node server/test/simulateMatch.js
```

### Production Build
```bash
# Build the client for production
npm --workspace=client run build

# Start production server
npm --workspace=server start
```

---

## 📚 Documentation
- [Architecture & System Design](./ARCHITECTURE.md) — Authoritative server state machine & AI bot heuristics
- [WebSocket API Specification](./API_SPEC.md) — Socket.IO events, payloads, and broadcast specs
- [Changelog](./CHANGELOG.md) — Release notes and version history
- [Contributing Guide](./CONTRIBUTING.md) — How to contribute and submit PRs
- [Security Policy](./SECURITY.md) — Vulnerability reporting and SLAs

---

## 📜 License
This project is licensed under the [MIT License](./LICENSE).

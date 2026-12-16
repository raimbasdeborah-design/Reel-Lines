# Reel Lines

A fast-paced movie quote guessing game built for solo cinephiles, local party hosts, and online multiplayer rooms. Players identify iconic films from the 1990s through 2026 from famous quotes against a 60-second countdown timer, using progressive 3-tier hints, streak multipliers, and real-time competition.

## Features

- **Multiple Game Modes**
  - **Solo Mode**: Choose between 4-option multiple choice or fuzzy type-in guessing with title autocomplete.
  - **Party Host Mode**: Host local pass-and-play or living-room games with up to **5 competing teams** and host-controlled point awards.
  - **Real-Time Online Multiplayer**: Create public or private rooms (`?room=CODE` invite links) powered by WebSockets, supporting both **Free-For-All** and **Group Battles** (up to 5 teams).
- **329 Curated Quotes Across 189 Top Movies (1990–2026)**:
  - Features only famous blockbusters, award-winners, and iconic all-time classics from 1990 through 2026 across 8 genres: Action & Adventure, Sci-Fi & Fantasy, Comedy, Drama & Crime, Horror & Thriller, Animation & Family, Romance & Musical, and 2025–2026 Hits.
  - Multiple distinct quotes per movie with **non-repeating phrase tracking** across solo games and multiplayer rematches.
- **60-Second Timer & Scoring System**:
  - 60-second countdown per round across Easy, Medium, Hard, and Mixed difficulties.
  - Speed bonus, first-solver bonus (multiplayer), and consecutive streak multipliers (`1.25x`, `1.5x`, `2.0x`).
- **3-Tier Progressive Hints**: Reveal release year & genre, cast & director, or character & plot clue in exchange for points.
- **Global Leaderboard**: Filter top scores and genre champions across Solo, Free-For-All, and Group Battle modes.
- **Audio & Accessibility**: Built-in Web Audio API sound effects (with mute toggle) and browser text-to-speech quote narration.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Backend & Real-Time**: Node.js, Express, `ws` (WebSocket server)
- **Persistence**: Local file storage (`data/leaderboard.json`) for global leaderboards and browser `localStorage` for personal stats and seen-quote tracking

## Getting Started

### Prerequisites

- Node.js 22+ (or Node 20+ with `tsx`)
- npm

### Installation

```bash
git clone <your-repo-url>
cd <your-repo-folder>
npm install
```

### Development

Runs the Express server with Vite middleware and WebSocket server on port `3000`:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Production Build & Start

```bash
npm run build
npm start
```

### Type Checking

```bash
npm run lint
```

## Environment Variables

See `.env.example` for optional configuration variables when deploying:

- `APP_URL`: Public URL where the app is hosted.
- `GEMINI_API_KEY`: Optional key slot defined in `.env.example` (not required for core gameplay).

## Project Structure

```text
├── server.ts                  # Express server, REST API, and WebSocket multiplayer room engine
├── index.html                 # HTML entry point and metadata
├── package.json               # Dependencies and scripts
├── vite.config.ts             # Vite + Tailwind configuration
└── src/
    ├── App.tsx                # Main game state controller (Solo, Party, Multiplayer, Leaderboard)
    ├── data/
    │   ├── movieQuotes.ts     # 329-quote 1990–2026 movie archive & non-repeating deck selector
    │   ├── quotesClassicEra.ts # Iconic 1990–2021 blockbuster & Oscar-winning movie quotes
    │   └── quoteTypes.ts      # Shared genre, difficulty, and quote interfaces
    ├── types/
    │   ├── game.ts            # Scoring rules, timer constants, and round types
    │   └── multiplayer.ts     # Shared WebSocket room & leaderboard types
    ├── utils/
    │   ├── sound.ts           # Web Audio API sound effects
    │   └── storage.ts         # Local stats, settings, and seen-quote persistence
    └── components/
        ├── TitleScreen.tsx    # Mode, genre, difficulty, and team setup
        ├── GamePlay.tsx       # Active round board, timer ring, hints, and guessing UI
        ├── PauseModal.tsx     # Pause overlay
        ├── GameOverModal.tsx  # Final standings, round breakdown, and leaderboard submit
        ├── LeaderboardModal.tsx # Global & per-genre rankings
        └── MultiplayerView.tsx  # Online lobby, group selector, and live WebSocket arena
```

## Server Endpoints

- `GET /api/leaderboard` — Fetch leaderboard entries (filterable by `genre`, `mode`, and `limit`) plus genre champions.
- `POST /api/leaderboard` — Submit a completed game score.
- `GET /api/rooms` — List active public multiplayer lobbies.
- `WS /ws` — Real-time WebSocket endpoint for room creation, joining, team selection, hints, guesses, and round synchronization.

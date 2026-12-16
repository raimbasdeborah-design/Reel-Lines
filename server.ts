import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  MOVIE_QUOTES,
  isGuessCorrect,
  maskMovieTitle,
  getMultipleChoiceOptions,
  selectNonRepeatingDeck,
  ALL_GENRES,
} from './src/data/movieQuotes.ts';
import type { Genre, Difficulty, MovieQuote } from './src/data/movieQuotes.ts';
import {
  calculateRoundScore,
  getTimerDuration,
} from './src/types/game.ts';
import type { DifficultySetting, GuessStyle } from './src/types/game.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const LEADERBOARD_FILE = path.join(DATA_DIR, 'leaderboard.json');

// ==================== LEADERBOARD PERSISTENCE ====================

export interface LeaderboardEntry {
  id: string;
  playerName: string;
  groupName?: string;
  score: number;
  genre: Genre | 'All Genres';
  difficulty: DifficultySetting;
  mode: 'solo' | 'ffa' | 'groups';
  accuracy: number;
  bestStreak: number;
  roundsPlayed: number;
  createdAt: string;
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readLeaderboard(): LeaderboardEntry[] {
  try {
    ensureDataDir();
    if (!fs.existsSync(LEADERBOARD_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(LEADERBOARD_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLeaderboard(entries: LeaderboardEntry[]) {
  try {
    ensureDataDir();
    const sorted = [...entries]
      .sort((a, b) => b.score - a.score || b.accuracy - a.accuracy)
      .slice(0, 500);
    fs.writeFileSync(LEADERBOARD_FILE, JSON.stringify(sorted, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to write leaderboard:', err);
  }
}

function appendLeaderboardEntry(entry: Omit<LeaderboardEntry, 'id' | 'createdAt'>): {
  entry: LeaderboardEntry;
  rank: number;
} {
  const entries = readLeaderboard();
  const full: LeaderboardEntry = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };
  entries.push(full);
  const sorted = entries.sort((a, b) => b.score - a.score || b.accuracy - a.accuracy);
  writeLeaderboard(sorted);
  const rank = sorted.findIndex((e) => e.id === full.id) + 1;
  return { entry: full, rank };
}

// ==================== MULTIPLAYER ROOM STATE ====================

export type RoomCompetitionType = 'ffa' | 'groups';
export type RoomPhase = 'LOBBY' | 'PLAYING' | 'ROUND_SUMMARY' | 'GAME_OVER';

interface PlayerInRoom {
  id: string;
  name: string;
  groupName: string;
  score: number;
  streak: number;
  bestStreak: number;
  correctCount: number;
  connected: boolean;
  isHost: boolean;
  // Per-round state
  answeredCorrectly: boolean;
  lockedOut: boolean;
  attemptsUsed: number;
  hintsUsed: number;
  lastRoundPoints: number;
  lastGuessLabel?: string;
}

interface RoomSettings {
  competitionType: RoomCompetitionType;
  guessStyle: GuessStyle;
  genres: Genre[];
  difficulty: DifficultySetting;
  roundCount: 10 | 15 | 20;
  groups: string[];
  isPublic: boolean;
}

interface RoomState {
  code: string;
  hostId: string;
  phase: RoomPhase;
  settings: RoomSettings;
  players: Map<string, PlayerInRoom>;
  deck: MovieQuote[];
  usedQuoteIds: Set<string>;
  roundIndex: number;
  roundOptions: string[];
  roundStartedAt: number;
  roundEndsAt: number;
  maxTimeSec: number;
  firstSolverId: string | null;
  roundFeed: string[];
  timerHandle: ReturnType<typeof setTimeout> | null;
  cleanupHandle: ReturnType<typeof setTimeout> | null;
  createdAt: number;
}

const rooms = new Map<string, RoomState>();
const clientSockets = new Map<WebSocket, { roomCode: string | null; playerId: string | null }>();

const DEFAULT_GROUPS = ['Team Noir', 'Team Gold', 'Team Lumière', 'Team Crimson', 'Team Silver'];

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function buildDeck(
  genres: Genre[],
  difficulty: DifficultySetting,
  roundCount: number,
  usedQuoteIds: Set<string>
): { deck: MovieQuote[]; nextUsed: Set<string> } {
  const pool = MOVIE_QUOTES.filter((q) => {
    const genreOk = genres.length === 0 || genres.includes(q.genre);
    const diffOk = difficulty === 'mixed' || q.difficulty === difficulty;
    return genreOk && diffOk;
  });

  const { deck, nextSeenIds } = selectNonRepeatingDeck(pool, roundCount, usedQuoteIds);
  return { deck, nextUsed: new Set(nextSeenIds) };
}

function buildPlayerSnapshotForClient(room: RoomState, recipientId: string) {
  const currentQuote = room.deck[room.roundIndex];
  const recipient = room.players.get(recipientId);
  const hintsUsed = recipient?.hintsUsed ?? 0;

  const unlockedHints: {
    tier1?: { year: number; character: string };
    tier2?: { cast: string; director: string };
    tier3?: { clue: string; maskedTitle: string };
  } = {};

  if (currentQuote && room.phase === 'PLAYING') {
    if (hintsUsed >= 1) {
      unlockedHints.tier1 = { year: currentQuote.year, character: currentQuote.character };
    }
    if (hintsUsed >= 2) {
      unlockedHints.tier2 = { cast: currentQuote.cast, director: currentQuote.director };
    }
    if (hintsUsed >= 3) {
      unlockedHints.tier3 = {
        clue: currentQuote.clue,
        maskedTitle: maskMovieTitle(currentQuote.movie, currentQuote.id),
      };
    }
  }

  // Group aggregation
  const groupTotals: Record<string, { score: number; memberCount: number; correctThisRound: number }> = {};
  for (const g of room.settings.groups) {
    groupTotals[g] = { score: 0, memberCount: 0, correctThisRound: 0 };
  }
  const playersList = Array.from(room.players.values()).map((p) => {
    if (room.settings.competitionType === 'groups') {
      if (!groupTotals[p.groupName]) {
        groupTotals[p.groupName] = { score: 0, memberCount: 0, correctThisRound: 0 };
      }
      groupTotals[p.groupName].score += p.score;
      groupTotals[p.groupName].memberCount += 1;
      if (p.answeredCorrectly) {
        groupTotals[p.groupName].correctThisRound += 1;
      }
    }
    return {
      id: p.id,
      name: p.name,
      groupName: p.groupName,
      score: p.score,
      streak: p.streak,
      bestStreak: p.bestStreak,
      correctCount: p.correctCount,
      connected: p.connected,
      isHost: p.isHost,
      answeredCorrectly: p.answeredCorrectly,
      lockedOut: p.lockedOut,
      attemptsUsed: p.attemptsUsed,
      hintsUsed: p.hintsUsed,
      lastRoundPoints: p.lastRoundPoints,
    };
  });

  const groupStandings = Object.entries(groupTotals)
    .map(([name, info]) => ({ name, ...info }))
    .sort((a, b) => b.score - a.score);

  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    settings: room.settings,
    players: playersList.sort((a, b) => b.score - a.score),
    groupStandings,
    roundIndex: room.roundIndex,
    totalRounds: room.deck.length,
    roundEndsAt: room.roundEndsAt,
    maxTimeSec: room.maxTimeSec,
    firstSolverId: room.firstSolverId,
    roundFeed: room.roundFeed.slice(-6),
    currentPrompt: currentQuote
      ? {
          id: currentQuote.id,
          quote: currentQuote.quote,
          genre: currentQuote.genre,
          difficulty: currentQuote.difficulty,
          options: room.settings.guessStyle === 'choice' ? room.roundOptions : [],
          unlockedHints,
        }
      : null,
    reveal:
      currentQuote && (room.phase === 'ROUND_SUMMARY' || room.phase === 'GAME_OVER')
        ? {
            movie: currentQuote.movie,
            year: currentQuote.year,
            director: currentQuote.director,
            character: currentQuote.character,
            cast: currentQuote.cast,
          }
        : null,
  };
}

function broadcastRoom(room: RoomState) {
  for (const [ws, meta] of clientSockets.entries()) {
    if (meta.roomCode === room.code && meta.playerId && ws.readyState === WebSocket.OPEN) {
      const payload = buildPlayerSnapshotForClient(room, meta.playerId);
      ws.send(JSON.stringify({ type: 'room:state', payload }));
    }
  }
}

function sendToSocket(ws: WebSocket, type: string, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type, payload }));
  }
}

function startRound(room: RoomState) {
  if (room.timerHandle) {
    clearTimeout(room.timerHandle);
    room.timerHandle = null;
  }

  const quote = room.deck[room.roundIndex];
  if (!quote) {
    finishMatch(room);
    return;
  }

  room.phase = 'PLAYING';
  room.maxTimeSec = getTimerDuration(quote.difficulty, 'solo');
  room.roundStartedAt = Date.now();
  room.roundEndsAt = room.roundStartedAt + room.maxTimeSec * 1000;
  room.roundOptions = getMultipleChoiceOptions(quote);
  room.firstSolverId = null;
  room.roundFeed = [];

  for (const p of room.players.values()) {
    p.answeredCorrectly = false;
    p.lockedOut = false;
    p.attemptsUsed = 0;
    p.hintsUsed = 0;
    p.lastRoundPoints = 0;
    p.lastGuessLabel = undefined;
  }

  room.timerHandle = setTimeout(() => {
    endCurrentRound(room, true);
  }, room.maxTimeSec * 1000 + 150);

  broadcastRoom(room);
}

function endCurrentRound(room: RoomState, timedOut: boolean) {
  if (room.phase !== 'PLAYING') return;
  if (room.timerHandle) {
    clearTimeout(room.timerHandle);
    room.timerHandle = null;
  }

  for (const p of room.players.values()) {
    if (!p.answeredCorrectly) {
      p.streak = 0;
    }
  }

  room.phase = 'ROUND_SUMMARY';
  if (timedOut) {
    room.roundFeed.push('Time expired!');
  }
  broadcastRoom(room);
}

function finishMatch(room: RoomState) {
  if (room.timerHandle) {
    clearTimeout(room.timerHandle);
    room.timerHandle = null;
  }
  room.phase = 'GAME_OVER';

  // Record player scores to Global Leaderboard
  const genreLabel: Genre | 'All Genres' =
    room.settings.genres.length === 1 ? room.settings.genres[0] : 'All Genres';

  for (const p of room.players.values()) {
    if (p.score > 0) {
      appendLeaderboardEntry({
        playerName: p.name,
        groupName: room.settings.competitionType === 'groups' ? p.groupName : undefined,
        score: p.score,
        genre: genreLabel,
        difficulty: room.settings.difficulty,
        mode: room.settings.competitionType,
        accuracy:
          room.deck.length > 0 ? Math.round((p.correctCount / room.deck.length) * 100) : 0,
        bestStreak: p.bestStreak,
        roundsPlayed: room.deck.length,
      });
    }
  }

  broadcastRoom(room);
}

function checkAllPlayersDone(room: RoomState) {
  const activePlayers = Array.from(room.players.values()).filter((p) => p.connected);
  if (activePlayers.length === 0) return;
  const allFinished = activePlayers.every((p) => p.answeredCorrectly || p.lockedOut);
  if (allFinished) {
    endCurrentRound(room, false);
  }
}

function scheduleRoomCleanup(room: RoomState) {
  if (room.cleanupHandle) clearTimeout(room.cleanupHandle);
  const anyConnected = Array.from(room.players.values()).some((p) => p.connected);
  if (!anyConnected) {
    room.cleanupHandle = setTimeout(() => {
      const stillEmpty = !Array.from(room.players.values()).some((p) => p.connected);
      if (stillEmpty) {
        if (room.timerHandle) clearTimeout(room.timerHandle);
        rooms.delete(room.code);
      }
    }, 60_000);
  }
}

// ==================== EXPRESS + VITE + WS SERVER ====================

async function bootstrap() {
  const app = express();
  app.use(express.json());

  // Global Leaderboard API
  app.get('/api/leaderboard', (req, res) => {
    const genre = typeof req.query.genre === 'string' ? req.query.genre : 'All';
    const mode = typeof req.query.mode === 'string' ? req.query.mode : 'all';
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));

    const all = readLeaderboard();
    const filtered = all.filter((entry) => {
      const genreOk = genre === 'All' || entry.genre === genre;
      const modeOk = mode === 'all' || entry.mode === mode;
      return genreOk && modeOk;
    });

    // Compute per-genre champions
    const genreLeaders: Record<string, LeaderboardEntry | null> = {};
    for (const g of ALL_GENRES) {
      const top = all.find((e) => e.genre === g);
      genreLeaders[g] = top ?? null;
    }

    res.json({
      entries: filtered.slice(0, limit),
      totalEntries: all.length,
      genreLeaders,
    });
  });

  app.post('/api/leaderboard', (req, res) => {
    const body = req.body ?? {};
    const playerName =
      typeof body.playerName === 'string' ? body.playerName.trim().slice(0, 24) : '';
    const score = Number(body.score);
    const roundsPlayed = Number(body.roundsPlayed) || 10;
    const accuracy = Math.min(100, Math.max(0, Number(body.accuracy) || 0));
    const bestStreak = Math.min(100, Math.max(0, Number(body.bestStreak) || 0));
    const genre = typeof body.genre === 'string' ? body.genre : 'All Genres';
    const difficulty = typeof body.difficulty === 'string' ? body.difficulty : 'mixed';
    const mode = body.mode === 'ffa' || body.mode === 'groups' ? body.mode : 'solo';
    const groupName =
      typeof body.groupName === 'string' && body.groupName.trim()
        ? body.groupName.trim().slice(0, 24)
        : undefined;

    if (!playerName || !Number.isFinite(score) || score < 0 || score > roundsPlayed * 700) {
      res.status(400).json({ error: 'Invalid leaderboard submission.' });
      return;
    }

    const validGenre: Genre | 'All Genres' = ALL_GENRES.includes(genre as Genre)
      ? (genre as Genre)
      : 'All Genres';
    const validDiff: DifficultySetting =
      difficulty === 'easy' || difficulty === 'medium' || difficulty === 'hard'
        ? difficulty
        : 'mixed';

    const result = appendLeaderboardEntry({
      playerName,
      groupName,
      score: Math.round(score),
      genre: validGenre,
      difficulty: validDiff,
      mode,
      accuracy,
      bestStreak,
      roundsPlayed,
    });

    res.status(201).json(result);
  });

  // Active Public Rooms API
  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values())
      .filter((r) => r.settings.isPublic && r.phase === 'LOBBY')
      .map((r) => ({
        code: r.code,
        hostName: r.players.get(r.hostId)?.name ?? 'Host',
        playerCount: Array.from(r.players.values()).filter((p) => p.connected).length,
        competitionType: r.settings.competitionType,
        difficulty: r.settings.difficulty,
        genres: r.settings.genres,
        roundCount: r.settings.roundCount,
      }));
    res.json({ rooms: list });
  });

  // Vite or Static Frontend
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const urlPath = request.url?.split('?')[0];
    if (urlPath === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', (ws) => {
    clientSockets.set(ws, { roomCode: null, playerId: null });

    ws.on('message', (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString()) as { type: string; payload?: Record<string, unknown> };
        const payload = msg.payload ?? {};
        const meta = clientSockets.get(ws);
        if (!meta) return;

        if (msg.type === 'room:create') {
          const playerId = String(payload.playerId || '');
          const playerName = String(payload.playerName || 'Host').trim().slice(0, 20) || 'Host';
          if (!playerId) return;

          const settingsInput = (payload.settings ?? {}) as Partial<RoomSettings>;
          const groups =
            Array.isArray(settingsInput.groups) && settingsInput.groups.length >= 2
              ? settingsInput.groups.slice(0, 5).map((g, i) => String(g).trim().slice(0, 18) || `Team ${i + 1}`)
              : [...DEFAULT_GROUPS.slice(0, 2)];

          const settings: RoomSettings = {
            competitionType: settingsInput.competitionType === 'groups' ? 'groups' : 'ffa',
            guessStyle: settingsInput.guessStyle === 'type' ? 'type' : 'choice',
            genres: Array.isArray(settingsInput.genres)
              ? (settingsInput.genres.filter((g) => ALL_GENRES.includes(g as Genre)) as Genre[])
              : [],
            difficulty:
              settingsInput.difficulty === 'easy' ||
              settingsInput.difficulty === 'medium' ||
              settingsInput.difficulty === 'hard'
                ? settingsInput.difficulty
                : 'mixed',
            roundCount:
              settingsInput.roundCount === 15 || settingsInput.roundCount === 20
                ? settingsInput.roundCount
                : 10,
            groups,
            isPublic: settingsInput.isPublic !== false,
          };

          const code = generateRoomCode();
          const room: RoomState = {
            code,
            hostId: playerId,
            phase: 'LOBBY',
            settings,
            players: new Map(),
            deck: [],
            usedQuoteIds: new Set(),
            roundIndex: 0,
            roundOptions: [],
            roundStartedAt: 0,
            roundEndsAt: 0,
            maxTimeSec: 30,
            firstSolverId: null,
            roundFeed: [],
            timerHandle: null,
            cleanupHandle: null,
            createdAt: Date.now(),
          };

          room.players.set(playerId, {
            id: playerId,
            name: playerName,
            groupName: groups[0],
            score: 0,
            streak: 0,
            bestStreak: 0,
            correctCount: 0,
            connected: true,
            isHost: true,
            answeredCorrectly: false,
            lockedOut: false,
            attemptsUsed: 0,
            hintsUsed: 0,
            lastRoundPoints: 0,
          });

          rooms.set(code, room);
          meta.roomCode = code;
          meta.playerId = playerId;
          broadcastRoom(room);
          return;
        }

        if (msg.type === 'room:join') {
          const code = String(payload.code || '').trim().toUpperCase();
          const playerId = String(payload.playerId || '');
          const playerName = String(payload.playerName || 'Player').trim().slice(0, 20) || 'Player';
          const requestedGroup = typeof payload.groupName === 'string' ? payload.groupName : undefined;

          const room = rooms.get(code);
          if (!room) {
            sendToSocket(ws, 'room:error', { message: `Room "${code}" not found.` });
            return;
          }

          if (room.cleanupHandle) {
            clearTimeout(room.cleanupHandle);
            room.cleanupHandle = null;
          }

          const existing = room.players.get(playerId);
          if (existing) {
            existing.connected = true;
            existing.name = playerName;
            if (requestedGroup && room.settings.groups.includes(requestedGroup)) {
              existing.groupName = requestedGroup;
            }
          } else {
            // Assign player to smallest group by default
            const counts = room.settings.groups.map((g) => ({
              g,
              count: Array.from(room.players.values()).filter((p) => p.groupName === g).length,
            }));
            counts.sort((a, b) => a.count - b.count);
            const assignedGroup =
              requestedGroup && room.settings.groups.includes(requestedGroup)
                ? requestedGroup
                : counts[0]?.g ?? room.settings.groups[0];

            room.players.set(playerId, {
              id: playerId,
              name: playerName,
              groupName: assignedGroup,
              score: 0,
              streak: 0,
              bestStreak: 0,
              correctCount: 0,
              connected: true,
              isHost: room.hostId === playerId,
              answeredCorrectly: false,
              lockedOut: false,
              attemptsUsed: 0,
              hintsUsed: 0,
              lastRoundPoints: 0,
            });
          }

          meta.roomCode = code;
          meta.playerId = playerId;
          broadcastRoom(room);
          return;
        }

        if (!meta.roomCode || !meta.playerId) return;
        const room = rooms.get(meta.roomCode);
        if (!room) return;
        const player = room.players.get(meta.playerId);
        if (!player) return;

        if (msg.type === 'room:switch_group') {
          const groupName = String(payload.groupName || '');
          if (room.phase === 'LOBBY' && room.settings.groups.includes(groupName)) {
            player.groupName = groupName;
            broadcastRoom(room);
          }
          return;
        }

        if (msg.type === 'room:update_settings' && player.isHost && room.phase === 'LOBBY') {
          const s = (payload.settings ?? {}) as Partial<RoomSettings>;
          if (s.competitionType === 'ffa' || s.competitionType === 'groups') {
            room.settings.competitionType = s.competitionType;
          }
          if (s.guessStyle === 'choice' || s.guessStyle === 'type') {
            room.settings.guessStyle = s.guessStyle;
          }
          if (Array.isArray(s.genres)) {
            room.settings.genres = s.genres.filter((g) => ALL_GENRES.includes(g as Genre)) as Genre[];
          }
          if (s.difficulty === 'mixed' || s.difficulty === 'easy' || s.difficulty === 'medium' || s.difficulty === 'hard') {
            room.settings.difficulty = s.difficulty;
          }
          if (s.roundCount === 10 || s.roundCount === 15 || s.roundCount === 20) {
            room.settings.roundCount = s.roundCount;
          }
          if (Array.isArray(s.groups) && s.groups.length >= 2) {
            room.settings.groups = s.groups
              .slice(0, 5)
              .map((g, i) => String(g).trim().slice(0, 18) || `Team ${i + 1}`);
            // Re-validate player group assignments
            for (const p of room.players.values()) {
              if (!room.settings.groups.includes(p.groupName)) {
                p.groupName = room.settings.groups[0];
              }
            }
          }
          broadcastRoom(room);
          return;
        }

        if (msg.type === 'room:start' && player.isHost) {
          const { deck, nextUsed } = buildDeck(
            room.settings.genres,
            room.settings.difficulty,
            room.settings.roundCount,
            room.usedQuoteIds
          );
          if (deck.length === 0) {
            sendToSocket(ws, 'room:error', { message: 'No quotes match those filters.' });
            return;
          }
          room.deck = deck;
          room.usedQuoteIds = nextUsed;
          room.roundIndex = 0;
          for (const p of room.players.values()) {
            p.score = 0;
            p.streak = 0;
            p.bestStreak = 0;
            p.correctCount = 0;
            p.lastRoundPoints = 0;
          }
          startRound(room);
          return;
        }

        if (msg.type === 'round:hint' && room.phase === 'PLAYING') {
          if (!player.answeredCorrectly && !player.lockedOut && player.hintsUsed < 3) {
            player.hintsUsed += 1;
            broadcastRoom(room);
          }
          return;
        }

        if (msg.type === 'round:guess' && room.phase === 'PLAYING') {
          if (player.answeredCorrectly || player.lockedOut) return;
          const currentQuote = room.deck[room.roundIndex];
          if (!currentQuote) return;

          const guessText = String(payload.guess || '').trim();
          if (!guessText) return;

          const correct =
            room.settings.guessStyle === 'choice'
              ? guessText === currentQuote.movie
              : isGuessCorrect(guessText, currentQuote);

          if (correct) {
            const timeRemaining = Math.max(0, Math.round((room.roundEndsAt - Date.now()) / 1000));
            const nextStreak = player.streak + 1;
            const breakdown = calculateRoundScore({
              difficulty: currentQuote.difficulty,
              timeRemaining,
              maxTime: room.maxTimeSec,
              hintsUsed: player.hintsUsed,
              currentStreak: nextStreak,
            });
            const isFirst = room.firstSolverId === null;
            const firstBonus = isFirst ? 35 : 0;
            if (isFirst) room.firstSolverId = player.id;

            const totalAward = breakdown.total + firstBonus;
            player.answeredCorrectly = true;
            player.streak = nextStreak;
            player.bestStreak = Math.max(player.bestStreak, nextStreak);
            player.correctCount += 1;
            player.score += totalAward;
            player.lastRoundPoints = totalAward;

            room.roundFeed.push(
              room.settings.competitionType === 'groups'
                ? `${player.name} (${player.groupName}) nailed it! +${totalAward}`
                : `${player.name} nailed it! +${totalAward}`
            );

            sendToSocket(ws, 'round:feedback', {
              correct: true,
              pointsEarned: totalAward,
              firstBonus,
            });
            broadcastRoom(room);
            checkAllPlayersDone(room);
          } else {
            player.attemptsUsed += 1;
            if (room.settings.guessStyle === 'choice' || player.attemptsUsed >= 3) {
              player.lockedOut = true;
              player.streak = 0;
              sendToSocket(ws, 'round:feedback', {
                correct: false,
                lockedOut: true,
                attemptsLeft: 0,
              });
              broadcastRoom(room);
              checkAllPlayersDone(room);
            } else {
              sendToSocket(ws, 'round:feedback', {
                correct: false,
                lockedOut: false,
                attemptsLeft: 3 - player.attemptsUsed,
              });
            }
          }
          return;
        }

        if (msg.type === 'round:next' && player.isHost && room.phase === 'ROUND_SUMMARY') {
          if (room.roundIndex + 1 >= room.deck.length) {
            finishMatch(room);
          } else {
            room.roundIndex += 1;
            startRound(room);
          }
          return;
        }

        if (msg.type === 'room:leave') {
          player.connected = false;
          meta.roomCode = null;
          broadcastRoom(room);
          scheduleRoomCleanup(room);
          return;
        }
      } catch (err) {
        console.error('WebSocket message error:', err);
      }
    });

    ws.on('close', () => {
      const meta = clientSockets.get(ws);
      clientSockets.delete(ws);
      if (meta?.roomCode && meta.playerId) {
        const room = rooms.get(meta.roomCode);
        if (room) {
          const p = room.players.get(meta.playerId);
          if (p) {
            p.connected = false;
            // Transfer host if host disconnected in lobby
            if (p.isHost) {
              const nextHost = Array.from(room.players.values()).find((other) => other.connected);
              if (nextHost) {
                p.isHost = false;
                nextHost.isHost = true;
                room.hostId = nextHost.id;
              }
            }
            broadcastRoom(room);
            scheduleRoomCleanup(room);
          }
        }
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Reel Lines server listening on http://localhost:${PORT}`);
  });
}

bootstrap();

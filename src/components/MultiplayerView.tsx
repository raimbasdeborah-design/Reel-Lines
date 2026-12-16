import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Users,
  Copy,
  Check,
  Play,
  ArrowRight,
  LogOut,
  Volume2,
  VolumeX,
  Volume1,
  Lightbulb,
  Clock,
  Trophy,
  Plus,
  X,
  RefreshCw,
} from 'lucide-react';
import {
  ALL_GENRES,
  ALL_MOVIE_TITLES,
  type Genre,
} from '../data/movieQuotes';
import { HINT_PENALTIES, type DifficultySetting, type GuessStyle } from '../types/game';
import type {
  PublicRoomSummary,
  RoomCompetitionType,
  RoomSnapshot,
} from '../types/multiplayer';
import { sound } from '../utils/sound';

interface MultiplayerViewProps {
  initialRoomCode?: string;
  playerName: string;
  onChangePlayerName: (name: string) => void;
  muted: boolean;
  onToggleMute: () => void;
  onOpenLeaderboard: (genre?: string) => void;
  onExit: () => void;
}

function getOrCreateClientId(): string {
  const key = 'reellines_client_id';
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const created = `p_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
    sessionStorage.setItem(key, created);
    return created;
  } catch {
    return `p_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export const MultiplayerView: React.FC<MultiplayerViewProps> = ({
  initialRoomCode = '',
  playerName,
  onChangePlayerName,
  muted,
  onToggleMute,
  onOpenLeaderboard,
  onExit,
}) => {
  const clientId = useMemo(() => getOrCreateClientId(), []);
  const wsRef = useRef<WebSocket | null>(null);

  const [wsConnected, setWsConnected] = useState(false);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Join / Create controls
  const [joinCode, setJoinCode] = useState(initialRoomCode.toUpperCase());
  const [openRooms, setOpenRooms] = useState<PublicRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);

  // Host room creation settings
  const [competitionType, setCompetitionType] = useState<RoomCompetitionType>('groups');
  const [guessStyle, setGuessStyle] = useState<GuessStyle>('choice');
  const [genres, setGenres] = useState<Genre[]>([]);
  const [difficulty, setDifficulty] = useState<DifficultySetting>('mixed');
  const [roundCount, setRoundCount] = useState<10 | 15 | 20>(10);
  const [groups, setGroups] = useState<string[]>(['Team Noir', 'Team Gold']);
  const [copiedLink, setCopiedLink] = useState(false);

  // Active play controls
  const [timeLeft, setTimeLeft] = useState(0);
  const [typedGuess, setTypedGuess] = useState('');
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const lastTickSecRef = useRef<number>(-1);
  const lastPhaseRef = useRef<string | null>(null);

  const fetchOpenRooms = async () => {
    setLoadingRooms(true);
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = await res.json();
        setOpenRooms(Array.isArray(data.rooms) ? data.rooms : []);
      }
    } catch {
      // ignore
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    fetchOpenRooms();
  }, []);

  // Connect WebSocket
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsConnected(true);
      if (initialRoomCode.trim()) {
        ws.send(
          JSON.stringify({
            type: 'room:join',
            payload: {
              code: initialRoomCode.trim().toUpperCase(),
              playerId: clientId,
              playerName: playerName.trim() || 'Player',
            },
          })
        );
      }
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as { type: string; payload: unknown };
        if (msg.type === 'room:state') {
          const snap = msg.payload as RoomSnapshot;
          setRoom(snap);
          setErrorMsg(null);
        } else if (msg.type === 'room:error') {
          const err = msg.payload as { message?: string };
          setErrorMsg(err.message ?? 'Room error');
        } else if (msg.type === 'round:feedback') {
          const fb = msg.payload as {
            correct: boolean;
            pointsEarned?: number;
            firstBonus?: number;
            lockedOut?: boolean;
            attemptsLeft?: number;
          };
          if (fb.correct) {
            sound.playCorrect();
            setFeedbackMsg(
              fb.firstBonus
                ? `First to solve! +${fb.pointsEarned} pts (includes +${fb.firstBonus} speed bonus)`
                : `Correct! +${fb.pointsEarned} pts`
            );
          } else if (fb.lockedOut) {
            sound.playWrong();
            setFeedbackMsg('Out of attempts for this quote.');
          } else {
            sound.playWrong();
            setFeedbackMsg(`Not quite — ${fb.attemptsLeft} ${fb.attemptsLeft === 1 ? 'try' : 'tries'} left.`);
          }
        }
      } catch {
        // ignore parse issues
      }
    };

    ws.onclose = () => {
      setWsConnected(false);
    };

    return () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'room:leave', payload: {} }));
      }
      ws.close();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [clientId]);

  // Reset per-round input when round changes
  useEffect(() => {
    if (!room) return;
    setTypedGuess('');
    setSelectedChoice(null);
    setFeedbackMsg(null);
    lastTickSecRef.current = -1;

    if (room.phase === 'GAME_OVER' && lastPhaseRef.current !== 'GAME_OVER') {
      sound.playVictory();
    } else if (room.phase === 'PLAYING' && lastPhaseRef.current !== 'PLAYING') {
      sound.playStart();
    }
    lastPhaseRef.current = room.phase;
  }, [room?.roundIndex, room?.phase]);

  // Smooth synced countdown timer
  useEffect(() => {
    if (!room || room.phase !== 'PLAYING') {
      setTimeLeft(0);
      return;
    }
    const update = () => {
      const remaining = Math.max(0, Math.ceil((room.roundEndsAt - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining > 0 && remaining <= 5 && lastTickSecRef.current !== remaining) {
        lastTickSecRef.current = remaining;
        sound.playTick(true);
      }
    };
    update();
    const id = setInterval(update, 200);
    return () => clearInterval(id);
  }, [room?.phase, room?.roundEndsAt]);

  const sendMsg = (type: string, payload: Record<string, unknown> = {}) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type, payload }));
    }
  };

  const me = room?.players.find((p) => p.id === clientId);
  const isHost = room?.hostId === clientId;

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    sendMsg('room:create', {
      playerId: clientId,
      playerName: playerName.trim() || 'Host',
      settings: {
        competitionType,
        guessStyle,
        genres,
        difficulty,
        roundCount,
        groups,
        isPublic: true,
      },
    });
  };

  const handleJoinRoom = (codeToJoin: string) => {
    const clean = codeToJoin.trim().toUpperCase();
    if (!clean) return;
    setErrorMsg(null);
    sendMsg('room:join', {
      code: clean,
      playerId: clientId,
      playerName: playerName.trim() || 'Player',
    });
  };

  const handleCopyInvite = () => {
    if (!room) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleLeaveRoom = () => {
    sendMsg('room:leave', {});
    setRoom(null);
    fetchOpenRooms();
  };

  const handleReadAloud = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.96;
    window.speechSynthesis.speak(utter);
  };

  const autocompleteMatches = useMemo(() => {
    const q = typedGuess.trim().toLowerCase();
    if (q.length < 2) return [];
    return ALL_MOVIE_TITLES.filter((t) => t.toLowerCase().includes(q)).slice(0, 5);
  }, [typedGuess]);

  const toggleCreateGenre = (g: Genre) => {
    setGenres((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));
  };

  const addCreateGroup = () => {
    if (groups.length >= 5) return;
    const defaults = ['Team Noir', 'Team Gold', 'Team Lumière', 'Team Crimson', 'Team Silver'];
    setGroups((prev) => [...prev, defaults[prev.length] ?? `Team ${prev.length + 1}`]);
  };

  const removeCreateGroup = (idx: number) => {
    if (groups.length <= 2) return;
    setGroups((prev) => prev.filter((_, i) => i !== idx));
  };

  // ==================== VIEW 1: JOIN OR CREATE MULTIPLAYER ROOM ====================
  if (!room) {
    return (
      <div className="min-h-dvh w-full bg-[#0C0E13] text-[#F5F1E8] flex flex-col">
        <header className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#141720] px-3 py-1.5 text-xs font-medium text-[#C5BFA8] hover:text-[#FAF6EE] transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Title Screen</span>
            </button>
            <span className="font-display text-lg font-bold text-[#FAF6EE]">
              Online Multiplayer
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenLeaderboard('All')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#141720] px-3 py-1.5 text-xs font-medium text-[#E5A93C] hover:border-[#E5A93C]/40 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>Leaderboard</span>
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="rounded-lg border border-white/10 bg-[#141720] p-2 text-[#C5BFA8] hover:text-[#FAF6EE] cursor-pointer"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-[#E5A93C]" />}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Player Identity + Join Room + Active Rooms */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-xl border border-white/10 bg-[#141720] p-6 space-y-4">
              <div>
                <label htmlFor="mp-player-name" className="block text-xs font-medium text-[#B8B2A6] mb-1.5">
                  Your Display Name
                </label>
                <input
                  id="mp-player-name"
                  type="text"
                  maxLength={20}
                  value={playerName}
                  onChange={(e) => onChangePlayerName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full rounded-lg border border-white/12 bg-[#0C0E13] px-3.5 py-2.5 text-sm font-medium text-[#FAF6EE] placeholder-[#6E6A61] focus:border-[#E5A93C] focus:outline-none"
                />
              </div>

              <div className="pt-2 border-t border-white/10">
                <label htmlFor="mp-room-code" className="block text-xs font-medium text-[#B8B2A6] mb-1.5">
                  Join by Room Code
                </label>
                <div className="flex gap-2">
                  <input
                    id="mp-room-code"
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="e.g. REEL7"
                    className="flex-1 rounded-lg border border-white/12 bg-[#0C0E13] px-3.5 py-2.5 font-mono text-sm uppercase tracking-widest text-[#FAF6EE] placeholder-[#6E6A61] focus:border-[#E5A93C] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!wsConnected || !joinCode.trim()}
                    onClick={() => handleJoinRoom(joinCode)}
                    className="rounded-lg bg-[#E5A93C] px-5 py-2.5 text-xs font-bold text-[#0C0E13] hover:bg-[#F0B850] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Join Room
                  </button>
                </div>
                {errorMsg && (
                  <p className="mt-2 text-xs text-rose-400">{errorMsg}</p>
                )}
              </div>
            </div>

            {/* Open Public Lobbies */}
            <div className="rounded-xl border border-white/10 bg-[#141720] p-6">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-[#FAF6EE]">Open Lobbies</h2>
                <button
                  type="button"
                  onClick={fetchOpenRooms}
                  className="inline-flex items-center gap-1 text-xs text-[#A8A296] hover:text-[#FAF6EE] cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
              {openRooms.length === 0 ? (
                <p className="text-xs text-[#8C867A] py-4 text-center">
                  No open lobbies right now. Create a room on the right to invite friends.
                </p>
              ) : (
                <div className="divide-y divide-white/8">
                  {openRooms.map((r) => (
                    <div key={r.code} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#FAF6EE]">
                          <span className="font-mono text-[#E5A93C]">{r.code}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{r.hostName}&apos;s Room</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#9C968A] tabular-nums">
                          {r.competitionType === 'groups' ? 'Group Battle' : 'Free-For-All'} ·{' '}
                          {r.playerCount} {r.playerCount === 1 ? 'player' : 'players'} · {r.roundCount} quotes
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleJoinRoom(r.code)}
                        className="rounded-lg border border-[#E5A93C]/40 bg-[#E5A93C]/10 px-3 py-1.5 text-xs font-semibold text-[#E5A93C] hover:bg-[#E5A93C] hover:text-[#0C0E13] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Join
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Host New Room */}
          <form
            onSubmit={handleCreateRoom}
            className="lg:col-span-7 rounded-xl border border-white/10 bg-[#141720] p-6 sm:p-7 space-y-5"
          >
            <div>
              <h2 className="font-display text-2xl font-bold text-[#FAF6EE]">
                Create a Multiplayer Room
              </h2>
              <p className="mt-1 text-xs text-[#9C968A]">
                Compete individually in Free-For-All or form rival groups with friends in real time.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#B8B2A6] mb-2">
                  Competition Format
                </label>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0C0E13] p-1 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setCompetitionType('groups')}
                    className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      competitionType === 'groups'
                        ? 'bg-[#E5A93C] text-[#0C0E13]'
                        : 'text-[#B8B2A6] hover:text-[#FAF6EE]'
                    }`}
                  >
                    Group Battle
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompetitionType('ffa')}
                    className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      competitionType === 'ffa'
                        ? 'bg-[#E5A93C] text-[#0C0E13]'
                        : 'text-[#B8B2A6] hover:text-[#FAF6EE]'
                    }`}
                  >
                    Free-For-All
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#B8B2A6] mb-2">
                  Answer Style
                </label>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0C0E13] p-1 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setGuessStyle('choice')}
                    className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      guessStyle === 'choice'
                        ? 'bg-[#252A38] text-[#FAF6EE]'
                        : 'text-[#B8B2A6] hover:text-[#FAF6EE]'
                    }`}
                  >
                    4 Choices
                  </button>
                  <button
                    type="button"
                    onClick={() => setGuessStyle('type')}
                    className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      guessStyle === 'type'
                        ? 'bg-[#252A38] text-[#FAF6EE]'
                        : 'text-[#B8B2A6] hover:text-[#FAF6EE]'
                    }`}
                  >
                    Type Title
                  </button>
                </div>
              </div>
            </div>

            {competitionType === 'groups' && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-medium text-[#B8B2A6]">
                    Competing Groups ({groups.length}/5)
                  </label>
                  {groups.length < 5 && (
                    <button
                      type="button"
                      onClick={addCreateGroup}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#E5A93C] hover:text-[#F0BC5E] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Group</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {groups.map((g, idx) => (
                    <div key={idx} className="relative flex items-center">
                      <input
                        type="text"
                        maxLength={18}
                        value={g}
                        onChange={(e) =>
                          setGroups((prev) => prev.map((item, i) => (i === idx ? e.target.value : item)))
                        }
                        className="w-full rounded-lg border border-white/10 bg-[#0C0E13] px-3 py-2 pr-8 text-xs font-medium text-[#FAF6EE] focus:border-[#E5A93C] focus:outline-none"
                      />
                      {groups.length > 2 && (
                        <button
                          type="button"
                          onClick={() => removeCreateGroup(idx)}
                          className="absolute right-2 text-[#8C867A] hover:text-[#FAF6EE] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#B8B2A6] mb-2">Difficulty</label>
                <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#0C0E13] p-1 border border-white/10">
                  {(['mixed', 'easy', 'medium', 'hard'] as DifficultySetting[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setDifficulty(lvl)}
                      className={`rounded-md px-2 py-2 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                        difficulty === lvl ? 'bg-[#252A38] text-[#FAF6EE]' : 'text-[#B8B2A6] hover:text-[#FAF6EE]'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#B8B2A6] mb-2">Rounds</label>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0C0E13] p-1 border border-white/10">
                  {([10, 15, 20] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setRoundCount(cnt)}
                      className={`rounded-md px-2 py-2 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                        roundCount === cnt ? 'bg-[#252A38] text-[#FAF6EE]' : 'text-[#B8B2A6] hover:text-[#FAF6EE]'
                      }`}
                    >
                      {cnt} Quotes
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#B8B2A6] mb-2">Genres</label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setGenres([])}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    genres.length === 0
                      ? 'bg-[#E5A93C] text-[#0C0E13] font-semibold'
                      : 'border border-white/10 bg-[#0C0E13] text-[#C5BFA8] hover:text-[#FAF6EE]'
                  }`}
                >
                  All Genres
                </button>
                {ALL_GENRES.map((g) => {
                  const active = genres.includes(g);
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => toggleCreateGenre(g)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#E5A93C] text-[#0C0E13] font-semibold'
                          : 'border border-white/10 bg-[#0C0E13] text-[#C5BFA8] hover:text-[#FAF6EE]'
                      }`}
                    >
                      {g}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={!wsConnected}
                className="inline-flex items-center gap-2 rounded-lg bg-[#E5A93C] px-6 py-3 text-sm font-bold text-[#0C0E13] hover:bg-[#F0B850] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Users className="h-4 w-4" />
                <span>Create Room &amp; Get Code</span>
              </button>
            </div>
          </form>
        </main>
      </div>
    );
  }

  // ==================== VIEW 2: LOBBY ====================
  if (room.phase === 'LOBBY') {
    return (
      <div className="min-h-dvh w-full bg-[#0C0E13] text-[#F5F1E8] flex flex-col">
        <header className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleLeaveRoom}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#141720] px-3 py-1.5 text-xs font-medium text-[#C5BFA8] hover:text-[#FAF6EE] cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Leave Room</span>
            </button>
            <span className="text-xs text-[#9C968A]">
              Room <strong className="font-mono text-sm text-[#E5A93C] ml-1">{room.code}</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={handleCopyInvite}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5A93C]/40 bg-[#E5A93C]/10 px-3.5 py-2 text-xs font-semibold text-[#E5A93C] hover:bg-[#E5A93C]/20 transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedLink ? 'Invite Link Copied' : 'Copy Invite Link'}</span>
          </button>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 p-6 sm:p-8 flex flex-col justify-center gap-6">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-[#E5A93C]">
                {room.settings.competitionType === 'groups' ? 'Group Competition Lobby' : 'Free-For-All Lobby'}
              </div>
              <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-[#FAF6EE]">
                Room {room.code}
              </h1>
              <p className="mt-1 text-xs text-[#A8A296] tabular-nums">
                {room.settings.roundCount} Quotes · <span className="capitalize">{room.settings.difficulty}</span> ·{' '}
                {room.settings.genres.length === 0 ? 'All Genres' : room.settings.genres.join(', ')} ·{' '}
                {room.settings.guessStyle === 'choice' ? '4 Choices' : 'Type Title'}
              </p>
            </div>

            {isHost ? (
              <button
                type="button"
                onClick={() => sendMsg('room:start')}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#E5A93C] px-7 py-3 text-sm font-bold text-[#0C0E13] hover:bg-[#F0B850] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Start Match ({room.players.filter((p) => p.connected).length} Ready)</span>
              </button>
            ) : (
              <div className="text-xs font-medium text-[#B8B2A6]">
                Waiting for host to start the match...
              </div>
            )}
          </div>

          {room.settings.competitionType === 'groups' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {room.settings.groups.map((groupName) => {
                const members = room.players.filter((p) => p.groupName === groupName && p.connected);
                const isMyGroup = me?.groupName === groupName;
                return (
                  <div
                    key={groupName}
                    className={`rounded-xl border p-5 flex flex-col justify-between transition-colors ${
                      isMyGroup
                        ? 'border-[#E5A93C]/50 bg-[#181C27]'
                        : 'border-white/10 bg-[#141720]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                        <h3 className="font-semibold text-sm text-[#FAF6EE] truncate">{groupName}</h3>
                        <span className="font-mono text-xs text-[#9C968A] tabular-nums">
                          {members.length}
                        </span>
                      </div>
                      <ul className="mt-3 space-y-2 min-h-[72px]">
                        {members.length === 0 ? (
                          <li className="text-xs text-[#6E6A61]">No players yet</li>
                        ) : (
                          members.map((m) => (
                            <li key={m.id} className="flex items-center justify-between text-xs">
                              <span className="font-medium text-[#FAF6EE] truncate">
                                {m.name} {m.id === clientId && <span className="text-[#E5A93C]">(You)</span>}
                              </span>
                              {m.isHost && <span className="text-[11px] text-[#9C968A]">Host</span>}
                            </li>
                          ))
                        )}
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={isMyGroup}
                      onClick={() => sendMsg('room:switch_group', { groupName })}
                      className={`mt-4 w-full rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        isMyGroup
                          ? 'bg-[#E5A93C]/15 text-[#E5A93C] cursor-default'
                          : 'border border-white/12 bg-[#0C0E13] text-[#FAF6EE] hover:border-[#E5A93C]/50'
                      }`}
                    >
                      {isMyGroup ? 'Your Group' : 'Join Group'}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-[#141720] p-6">
              <h3 className="text-xs font-medium text-[#9C968A] mb-3">
                Connected Players ({room.players.filter((p) => p.connected).length})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {room.players
                  .filter((p) => p.connected)
                  .map((p) => (
                    <div
                      key={p.id}
                      className="rounded-lg border border-white/10 bg-[#0C0E13] px-3.5 py-2.5 flex items-center justify-between"
                    >
                      <span className="text-xs font-semibold text-[#FAF6EE] truncate">
                        {p.name} {p.id === clientId && <span className="text-[#E5A93C]">(You)</span>}
                      </span>
                      {p.isHost && <span className="text-[11px] text-[#9C968A]">Host</span>}
                    </div>
                  ))}
              </div>
            </div>
          )}
        </main>
      </div>
    );
  }

  // ==================== VIEW 3: GAME OVER ====================
  if (room.phase === 'GAME_OVER') {
    const winningGroup = room.groupStandings[0];
    const topPlayer = room.players[0];

    return (
      <div className="min-h-dvh w-full bg-[#0C0E13] text-[#F5F1E8] flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-3xl rounded-xl border border-white/10 bg-[#141720] p-6 sm:p-8 shadow-2xl animate-card-enter space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-white/10">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-[#E5A93C]">
                <Trophy className="h-4 w-4" />
                <span>Match Complete · Saved to Global Leaderboard</span>
              </div>
              <h2 className="mt-1 font-display text-3xl font-bold text-[#FAF6EE]">
                {room.settings.competitionType === 'groups'
                  ? `${winningGroup?.name ?? 'Winners'} Take the Cup`
                  : `${topPlayer?.name ?? 'Winner'} Wins`}
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              {isHost && (
                <button
                  type="button"
                  onClick={() => sendMsg('room:start')}
                  className="rounded-lg bg-[#E5A93C] px-5 py-2.5 text-xs font-bold text-[#0C0E13] hover:bg-[#F0B850] cursor-pointer whitespace-nowrap"
                >
                  Rematch
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenLeaderboard('All')}
                className="rounded-lg border border-white/12 bg-[#1B1F2B] px-4 py-2.5 text-xs font-semibold text-[#FAF6EE] hover:border-white/25 cursor-pointer whitespace-nowrap"
              >
                Global Leaderboard
              </button>
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="rounded-lg px-4 py-2.5 text-xs font-medium text-[#A8A296] hover:text-[#FAF6EE] cursor-pointer whitespace-nowrap"
              >
                Exit Room
              </button>
            </div>
          </div>

          {room.settings.competitionType === 'groups' && (
            <div>
              <h3 className="text-xs font-medium text-[#9C968A] mb-2.5">Group Standings</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 tabular-nums">
                {room.groupStandings.map((g, idx) => (
                  <div
                    key={g.name}
                    className={`rounded-lg border p-4 flex items-center justify-between ${
                      idx === 0 ? 'border-[#E5A93C]/50 bg-[#E5A93C]/8' : 'border-white/10 bg-[#0C0E13]'
                    }`}
                  >
                    <div>
                      <div className="text-xs text-[#9C968A]">#{idx + 1} Group</div>
                      <div className="font-semibold text-base text-[#FAF6EE]">{g.name}</div>
                    </div>
                    <div className="font-mono text-xl font-bold text-[#E5A93C]">
                      {g.score.toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <h3 className="text-xs font-medium text-[#9C968A] mb-2.5">Player MVP Standings</h3>
            <div className="divide-y divide-white/8 tabular-nums">
              {room.players.map((p, idx) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between text-sm">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-[#8C867A]">#{idx + 1}</span>
                    <div>
                      <span className="font-semibold text-[#FAF6EE]">
                        {p.name} {p.id === clientId && <span className="text-[#E5A93C]">(You)</span>}
                      </span>
                      {room.settings.competitionType === 'groups' && (
                        <span className="ml-2 text-xs text-[#9C968A]">{p.groupName}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <span className="text-[#9C968A]">{p.correctCount}/{room.totalRounds} solved</span>
                    <span className="font-mono text-sm font-semibold text-[#E5A93C]">
                      {p.score.toLocaleString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== VIEW 4: ACTIVE PLAYING & ROUND SUMMARY ====================
  const prompt = room.currentPrompt;
  const hintsUsed = me?.hintsUsed ?? 0;
  const isSolved = me?.answeredCorrectly ?? false;
  const isLocked = me?.lockedOut ?? false;
  const timerUrgent = timeLeft <= 5 && room.phase === 'PLAYING';

  return (
    <div className="min-h-dvh w-full bg-[#0C0E13] text-[#F5F1E8] flex flex-col">
      {/* Top Perimeter HUD */}
      <header className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10">
        <div className="flex items-center gap-3 text-xs tabular-nums">
          <span className="font-mono font-semibold text-[#E5A93C]">Room {room.code}</span>
          <span aria-hidden="true" className="text-white/20">·</span>
          <span className="font-medium text-[#FAF6EE]">
            Quote {room.roundIndex + 1} / {room.totalRounds}
          </span>
          {prompt && (
            <>
              <span aria-hidden="true" className="hidden sm:inline text-white/20">·</span>
              <span className="hidden sm:inline text-[#9C968A]">
                {prompt.genre} · <span className="capitalize">{prompt.difficulty}</span>
              </span>
            </>
          )}
        </div>

        {/* Countdown Timer */}
        <div
          className={`flex items-center gap-2 font-mono text-base font-bold tabular-nums ${
            timerUrgent ? 'text-rose-400' : 'text-[#FAF6EE]'
          }`}
        >
          <Clock className="h-4 w-4 text-[#E5A93C]" />
          <span>{room.phase === 'PLAYING' ? `${timeLeft}s` : 'Reveal'}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute' : 'Mute'}
            className="rounded-lg border border-white/10 bg-[#141720] p-2 text-[#C5BFA8] hover:text-[#FAF6EE] cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-[#E5A93C]" />}
          </button>
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="rounded-lg border border-white/10 bg-[#141720] px-3 py-1.5 text-xs font-medium text-[#C5BFA8] hover:text-[#FAF6EE] cursor-pointer whitespace-nowrap"
          >
            Leave
          </button>
        </div>
      </header>

      {/* Main Arena: Quote Center Stage + Live Standings Rail */}
      <main className="mx-auto w-full max-w-6xl flex-1 p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Center Quote Stage */}
        <section className="lg:col-span-8 space-y-5">
          {prompt && (
            <div className="rounded-xl border border-[#E5A93C]/25 bg-[#151923] p-6 sm:p-8 shadow-2xl animate-card-enter">
              <div className="flex items-center justify-between gap-3 mb-4">
                <span className="text-xs font-medium text-[#A8A296]">
                  {prompt.genre} · <span className="capitalize">{prompt.difficulty}</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleReadAloud(prompt.quote)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C5BFA8] hover:text-[#E5A93C] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Volume1 className="h-3.5 w-3.5" />
                  <span>Read Aloud</span>
                </button>
              </div>

              <blockquote
                className="font-display text-2xl sm:text-3xl font-medium italic leading-snug text-[#FAF6EE]"
                style={{ textWrap: 'balance' }}
              >
                &ldquo;{prompt.quote}&rdquo;
              </blockquote>

              {/* Personal Progressive Hints */}
              {room.phase === 'PLAYING' && (
                <div className="mt-6 pt-5 border-t border-white/10 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#9C968A]">
                      Personal Hints ({hintsUsed}/3)
                    </span>
                    {!isSolved && !isLocked && hintsUsed < 3 && (
                      <button
                        type="button"
                        onClick={() => {
                          sound.playHint();
                          sendMsg('round:hint');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5A93C]/35 bg-[#E5A93C]/10 px-3 py-1.5 text-xs font-semibold text-[#E5A93C] hover:bg-[#E5A93C]/20 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Lightbulb className="h-3.5 w-3.5" />
                        <span>
                          Reveal Hint {hintsUsed + 1} (−{HINT_PENALTIES[hintsUsed]} pts)
                        </span>
                      </button>
                    )}
                  </div>

                  {prompt.unlockedHints.tier1 && (
                    <div className="text-xs text-[#D6D0C4] animate-hint-reveal">
                      <span className="text-[#E5A93C] font-semibold mr-2">Hint 1:</span>
                      Released {prompt.unlockedHints.tier1.year} · Spoken by {prompt.unlockedHints.tier1.character}
                    </div>
                  )}
                  {prompt.unlockedHints.tier2 && (
                    <div className="text-xs text-[#D6D0C4] animate-hint-reveal">
                      <span className="text-[#E5A93C] font-semibold mr-2">Hint 2:</span>
                      Starring {prompt.unlockedHints.tier2.cast} · Dir. {prompt.unlockedHints.tier2.director}
                    </div>
                  )}
                  {prompt.unlockedHints.tier3 && (
                    <div className="text-xs text-[#D6D0C4] animate-hint-reveal space-y-1">
                      <div>
                        <span className="text-[#E5A93C] font-semibold mr-2">Hint 3:</span>
                        {prompt.unlockedHints.tier3.clue}
                      </div>
                      <div className="font-mono text-sm tracking-wider text-[#FAF6EE]">
                        {prompt.unlockedHints.tier3.maskedTitle}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Answer Controls or Round Reveal */}
          {room.phase === 'PLAYING' && prompt && (
            <div className="space-y-3">
              {isSolved || isLocked ? (
                <div
                  className={`rounded-xl border p-5 text-center ${
                    isSolved
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                      : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                  }`}
                >
                  <p className="text-sm font-semibold">
                    {feedbackMsg ?? (isSolved ? 'Solved! Waiting for other players...' : 'Locked out this round.')}
                  </p>
                </div>
              ) : room.settings.guessStyle === 'choice' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {prompt.options.map((opt, idx) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setSelectedChoice(opt);
                        sendMsg('round:guess', { guess: opt });
                      }}
                      className={`min-h-[52px] rounded-xl border px-4 py-3 text-left text-sm font-semibold transition-all cursor-pointer flex items-center gap-3 ${
                        selectedChoice === opt
                          ? 'border-[#E5A93C] bg-[#E5A93C]/15 text-[#FAF6EE]'
                          : 'border-white/12 bg-[#141720] text-[#FAF6EE] hover:border-[#E5A93C]/50 hover:bg-[#1A1F2C]'
                      }`}
                    >
                      <span className="font-mono text-xs text-[#E5A93C]">{idx + 1}.</span>
                      <span>{opt}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!typedGuess.trim()) return;
                    sendMsg('round:guess', { guess: typedGuess.trim() });
                    setTypedGuess('');
                  }}
                  className="relative"
                >
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={typedGuess}
                      onChange={(e) => setTypedGuess(e.target.value)}
                      placeholder="Type the movie title..."
                      autoFocus
                      className="flex-1 rounded-xl border border-white/15 bg-[#141720] px-4 py-3.5 text-sm font-medium text-[#FAF6EE] placeholder-[#6E6A61] focus:border-[#E5A93C] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-[#E5A93C] px-6 py-3.5 text-sm font-bold text-[#0C0E13] hover:bg-[#F0B850] cursor-pointer whitespace-nowrap"
                    >
                      Guess
                    </button>
                  </div>
                  {autocompleteMatches.length > 0 && (
                    <div className="mt-1.5 rounded-xl border border-white/12 bg-[#141720] divide-y divide-white/8 shadow-xl">
                      {autocompleteMatches.map((title) => (
                        <button
                          key={title}
                          type="button"
                          onClick={() => {
                            sendMsg('round:guess', { guess: title });
                            setTypedGuess('');
                          }}
                          className="w-full px-4 py-2.5 text-left text-xs font-medium text-[#FAF6EE] hover:bg-[#1E2331] cursor-pointer"
                        >
                          {title}
                        </button>
                      ))}
                    </div>
                  )}
                  {feedbackMsg && (
                    <p className="mt-2 text-xs text-rose-400">{feedbackMsg}</p>
                  )}
                </form>
              )}
            </div>
          )}

          {room.phase === 'ROUND_SUMMARY' && room.reveal && (
            <div className="rounded-xl border border-white/12 bg-[#141720] p-6 animate-score-pop flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-[#E5A93C]">Film Reveal</div>
                <h3 className="mt-1 font-display text-2xl font-bold text-[#FAF6EE]">
                  {room.reveal.movie} ({room.reveal.year})
                </h3>
                <p className="mt-1 text-xs text-[#C5BFA8]">
                  Spoken by {room.reveal.character} · Starring {room.reveal.cast} · Dir. {room.reveal.director}
                </p>
              </div>
              {isHost ? (
                <button
                  type="button"
                  onClick={() => sendMsg('round:next')}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#E5A93C] px-6 py-3 text-sm font-bold text-[#0C0E13] hover:bg-[#F0B850] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>
                    {room.roundIndex + 1 >= room.totalRounds ? 'Final Standings' : 'Next Quote'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <span className="text-xs text-[#9C968A]">Host advancing to next quote...</span>
              )}
            </div>
          )}
        </section>

        {/* Right Standings & Live Feed Rail */}
        <aside className="lg:col-span-4 space-y-4">
          {room.settings.competitionType === 'groups' && (
            <div className="rounded-xl border border-white/10 bg-[#141720] p-5">
              <h3 className="text-xs font-medium text-[#9C968A] mb-3">Group Standings</h3>
              <div className="space-y-2.5 tabular-nums">
                {room.groupStandings.map((g, idx) => (
                  <div key={g.name} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-xs text-[#8C867A]">#{idx + 1}</span>
                      <span className="font-semibold text-[#FAF6EE] truncate">{g.name}</span>
                    </div>
                    <span className="font-mono font-bold text-[#E5A93C]">
                      {g.score.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-white/10 bg-[#141720] p-5">
            <h3 className="text-xs font-medium text-[#9C968A] mb-3">Players</h3>
            <div className="divide-y divide-white/8 tabular-nums">
              {room.players.map((p) => (
                <div key={p.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#FAF6EE] truncate">
                      {p.name} {p.id === clientId && <span className="text-[#E5A93C]">(You)</span>}
                    </div>
                    <div className="text-[11px] text-[#8C867A]">
                      {room.settings.competitionType === 'groups' ? `${p.groupName} · ` : ''}
                      {p.answeredCorrectly ? (
                        <span className="text-emerald-400">Solved (+{p.lastRoundPoints})</span>
                      ) : p.lockedOut ? (
                        <span className="text-rose-400">Missed</span>
                      ) : (
                        <span>Playing</span>
                      )}
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#FAF6EE]">
                    {p.score.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {room.roundFeed.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-[#141720] p-4">
              <h3 className="text-[11px] font-medium text-[#8C867A] mb-2">Live Round Feed</h3>
              <ul className="space-y-1 text-xs text-[#C5BFA8]">
                {room.roundFeed.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </main>
    </div>
  );
};

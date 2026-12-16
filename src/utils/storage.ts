export interface PlayerStats {
  bestScore: number;
  bestStreak: number;
  gamesPlayed: number;
  totalCorrect: number;
  totalRounds: number;
}

const STATS_KEY = 'reellines_stats_v1';

const DEFAULT_STATS: PlayerStats = {
  bestScore: 0,
  bestStreak: 0,
  gamesPlayed: 0,
  totalCorrect: 0,
  totalRounds: 0,
};

export function loadStats(): PlayerStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw) as Partial<PlayerStats>;
    return {
      bestScore: Number(parsed.bestScore) || 0,
      bestStreak: Number(parsed.bestStreak) || 0,
      gamesPlayed: Number(parsed.gamesPlayed) || 0,
      totalCorrect: Number(parsed.totalCorrect) || 0,
      totalRounds: Number(parsed.totalRounds) || 0,
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function saveGameStats(
  score: number,
  bestRunStreak: number,
  correctCount: number,
  roundCount: number
): PlayerStats {
  const prev = loadStats();
  const next: PlayerStats = {
    bestScore: Math.max(prev.bestScore, score),
    bestStreak: Math.max(prev.bestStreak, bestRunStreak),
    gamesPlayed: prev.gamesPlayed + 1,
    totalCorrect: prev.totalCorrect + correctCount,
    totalRounds: prev.totalRounds + roundCount,
  };
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

const SEEN_QUOTES_KEY = 'reellines_seen_quotes_v2';

export function loadSeenQuoteIds(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_QUOTES_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function saveSeenQuoteIds(ids: string[]): void {
  try {
    localStorage.setItem(SEEN_QUOTES_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

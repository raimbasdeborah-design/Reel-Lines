import type { Difficulty, Genre, MovieQuote } from '../data/movieQuotes';

export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'ROUND_SUMMARY' | 'GAME_OVER';
export type GameMode = 'solo' | 'party';
export type GuessStyle = 'choice' | 'type';
export type DifficultySetting = Difficulty | 'mixed';

export interface GameConfig {
  mode: GameMode;
  guessStyle: GuessStyle;
  genres: Genre[]; // empty = All Genres
  difficulty: DifficultySetting;
  roundCount: 10 | 15 | 20;
  teamNames: string[];
}

export interface RoundRecord {
  quote: MovieQuote;
  correct: boolean;
  timedOut: boolean;
  skipped: boolean;
  guessText?: string;
  winningTeamIndex?: number;
  hintsUsed: number;
  timeRemaining: number;
  pointsEarned: number;
  basePoints: number;
  speedBonus: number;
  streakMultiplier: number;
  hintPenalty: number;
}

export const DIFFICULTY_TIMER: Record<Difficulty, number> = {
  easy: 60,
  medium: 60,
  hard: 60,
};

export const DIFFICULTY_BASE_POINTS: Record<Difficulty, number> = {
  easy: 100,
  medium: 150,
  hard: 220,
};

export const HINT_PENALTIES = [25, 45, 70] as const;

export function getTimerDuration(_difficulty: Difficulty, _mode: GameMode): number {
  return 60;
}

export function getStreakMultiplier(streak: number): number {
  if (streak >= 5) return 2.0;
  if (streak >= 3) return 1.5;
  if (streak >= 2) return 1.25;
  return 1.0;
}

export function calculateRoundScore(params: {
  difficulty: Difficulty;
  timeRemaining: number;
  maxTime: number;
  hintsUsed: number;
  currentStreak: number;
}): {
  total: number;
  basePoints: number;
  speedBonus: number;
  streakMultiplier: number;
  hintPenalty: number;
} {
  const basePoints = DIFFICULTY_BASE_POINTS[params.difficulty];
  const ratio = Math.max(0, Math.min(1, params.timeRemaining / Math.max(1, params.maxTime)));
  const speedBonus = Math.round(ratio * 80);

  let hintPenalty = 0;
  for (let i = 0; i < params.hintsUsed; i++) {
    hintPenalty += HINT_PENALTIES[i] ?? 50;
  }

  const streakMultiplier = getStreakMultiplier(params.currentStreak);
  const raw = Math.max(25, basePoints + speedBonus - hintPenalty);
  const total = Math.round(raw * streakMultiplier);

  return {
    total,
    basePoints,
    speedBonus,
    streakMultiplier,
    hintPenalty,
  };
}

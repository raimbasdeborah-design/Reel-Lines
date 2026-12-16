import type { Difficulty, Genre } from '../data/movieQuotes';
import type { DifficultySetting, GuessStyle } from './game';

export type RoomCompetitionType = 'ffa' | 'groups';
export type RoomPhase = 'LOBBY' | 'PLAYING' | 'ROUND_SUMMARY' | 'GAME_OVER';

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

export interface PublicRoomSummary {
  code: string;
  hostName: string;
  playerCount: number;
  competitionType: RoomCompetitionType;
  difficulty: DifficultySetting;
  genres: Genre[];
  roundCount: number;
}

export interface RoomPlayerSnapshot {
  id: string;
  name: string;
  groupName: string;
  score: number;
  streak: number;
  bestStreak: number;
  correctCount: number;
  connected: boolean;
  isHost: boolean;
  answeredCorrectly: boolean;
  lockedOut: boolean;
  attemptsUsed: number;
  hintsUsed: number;
  lastRoundPoints: number;
}

export interface GroupStanding {
  name: string;
  score: number;
  memberCount: number;
  correctThisRound: number;
}

export interface RoomSnapshot {
  code: string;
  hostId: string;
  phase: RoomPhase;
  settings: {
    competitionType: RoomCompetitionType;
    guessStyle: GuessStyle;
    genres: Genre[];
    difficulty: DifficultySetting;
    roundCount: 10 | 15 | 20;
    groups: string[];
    isPublic: boolean;
  };
  players: RoomPlayerSnapshot[];
  groupStandings: GroupStanding[];
  roundIndex: number;
  totalRounds: number;
  roundEndsAt: number;
  maxTimeSec: number;
  firstSolverId: string | null;
  roundFeed: string[];
  currentPrompt: {
    id: string;
    quote: string;
    genre: Genre;
    difficulty: Difficulty;
    options: string[];
    unlockedHints: {
      tier1?: { year: number; character: string };
      tier2?: { cast: string; director: string };
      tier3?: { clue: string; maskedTitle: string };
    };
  } | null;
  reveal: {
    movie: string;
    year: number;
    director: string;
    character: string;
    cast: string;
  } | null;
}

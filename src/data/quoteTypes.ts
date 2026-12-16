export type Genre =
  | 'Action & Adventure'
  | 'Sci-Fi & Fantasy'
  | 'Comedy'
  | 'Drama & Crime'
  | 'Horror & Thriller'
  | 'Animation & Family'
  | 'Romance & Musical'
  | '2025–2026 Hits';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface MovieQuote {
  id: string;
  quote: string;
  movie: string;
  acceptedAnswers?: string[];
  year: number;
  genre: Genre;
  difficulty: Difficulty;
  character: string;
  cast: string;
  director: string;
  clue: string;
}

export const ALL_GENRES: Genre[] = [
  'Action & Adventure',
  'Sci-Fi & Fantasy',
  'Comedy',
  'Drama & Crime',
  'Horror & Thriller',
  'Animation & Family',
  'Romance & Musical',
  '2025–2026 Hits',
];

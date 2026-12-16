import React, { useMemo, useState } from 'react';
import { Play, Users, User, Volume2, VolumeX, Plus, X, Trophy, Globe } from 'lucide-react';
import {
  ALL_GENRES,
  MOVIE_QUOTES,
  type Genre,
} from '../data/movieQuotes';
import type {
  DifficultySetting,
  GameConfig,
  GameMode,
  GuessStyle,
} from '../types/game';
import type { PlayerStats } from '../utils/storage';

interface TitleScreenProps {
  config: GameConfig;
  stats: PlayerStats;
  muted: boolean;
  onToggleMute: () => void;
  onOpenLeaderboard: () => void;
  onOpenMultiplayer: () => void;
  onStart: (config: GameConfig) => void;
}

const BACKDROP_URL = '/src/assets/images/cinema_screening_backdrop_1797415512199.jpg';

export const TitleScreen: React.FC<TitleScreenProps> = ({
  config,
  stats,
  muted,
  onToggleMute,
  onOpenLeaderboard,
  onOpenMultiplayer,
  onStart,
}) => {
  const [mode, setMode] = useState<GameMode>(config.mode);
  const [guessStyle, setGuessStyle] = useState<GuessStyle>(config.guessStyle);
  const [selectedGenres, setSelectedGenres] = useState<Genre[]>(config.genres);
  const [difficulty, setDifficulty] = useState<DifficultySetting>(config.difficulty);
  const [roundCount, setRoundCount] = useState<10 | 15 | 20>(config.roundCount);
  const [teamNames, setTeamNames] = useState<string[]>(
    config.teamNames.length >= 2 ? config.teamNames : ['Team Noir', 'Team Gold']
  );
  const [imgError, setImgError] = useState(false);

  const matchingQuoteCount = useMemo(() => {
    return MOVIE_QUOTES.filter((q) => {
      const genreOk = selectedGenres.length === 0 || selectedGenres.includes(q.genre);
      const diffOk = difficulty === 'mixed' || q.difficulty === difficulty;
      return genreOk && diffOk;
    }).length;
  }, [selectedGenres, difficulty]);

  const toggleGenre = (g: Genre) => {
    setSelectedGenres((prev) =>
      prev.includes(g) ? prev.filter((item) => item !== g) : [...prev, g]
    );
  };

  const handleTeamNameChange = (idx: number, value: string) => {
    setTeamNames((prev) => prev.map((t, i) => (i === idx ? value : t)));
  };

  const addTeam = () => {
    if (teamNames.length >= 5) return;
    const defaults = ['Team Noir', 'Team Gold', 'Team Lumière', 'Team Crimson', 'Team Silver'];
    setTeamNames((prev) => [...prev, defaults[prev.length] ?? `Team ${prev.length + 1}`]);
  };

  const removeTeam = (idx: number) => {
    if (teamNames.length <= 2) return;
    setTeamNames((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleStart = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (matchingQuoteCount === 0) return;
    const cleanedTeams = teamNames.map((t, idx) => t.trim() || `Team ${idx + 1}`);
    onStart({
      mode,
      guessStyle,
      genres: selectedGenres,
      difficulty,
      roundCount,
      teamNames: cleanedTeams,
    });
  };

  return (
    <div className="relative min-h-dvh w-full overflow-y-auto overflow-x-hidden bg-[#0C0E13] text-[#F5F1E8] flex flex-col justify-between">
      {/* Full-viewport atmospheric backdrop */}
      <div className="pointer-events-none fixed inset-0 z-0">
        {!imgError ? (
          <img
            src={BACKDROP_URL}
            alt="Cinema screening room with warm projector beam"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover object-center opacity-55"
          />
        ) : (
          <div className="h-full w-full bg-[radial-gradient(ellipse_at_top_right,_rgba(229,169,60,0.16),_transparent_55%)]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#0C0E13]/95 via-[#0C0E13]/82 to-[#0C0E13]/72" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0C0E13] via-transparent to-[#0C0E13]/65" />
      </div>

      {/* Top corner utility controls (unobtrusive perimeter) */}
      <div className="relative z-10 flex items-center justify-end gap-2.5 px-6 pt-5 sm:px-10">
        <button
          type="button"
          onClick={onOpenLeaderboard}
          className="inline-flex items-center gap-2 rounded-lg border border-[#E5A93C]/35 bg-[#141720]/85 px-3.5 py-2 text-xs font-semibold text-[#E5A93C] hover:bg-[#E5A93C]/15 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93C] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Trophy className="h-4 w-4" />
          <span>Global Leaderboard</span>
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
          className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#141720]/80 px-3 py-2 text-xs font-medium text-[#D6D0C4] hover:border-white/25 hover:text-[#FAF6EE] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93C] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-[#E5A93C]" />}
          <span>{muted ? 'Sound Off' : 'Sound On'}</span>
        </button>
      </div>

      {/* Main Split Stage */}
      <main className="relative z-10 mx-auto w-full max-w-6xl px-6 py-6 sm:px-10 flex-1 flex items-center">
        <div className="grid w-full grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
          {/* Left Hero Lockup over calm negative space */}
          <section className="lg:col-span-5 flex flex-col items-start">
            <div className="mb-5 flex items-center gap-3.5">
              <svg
                viewBox="0 0 48 48"
                className="h-11 w-11 shrink-0 text-[#E5A93C]"
                fill="none"
                aria-hidden="true"
              >
                <circle cx="24" cy="24" r="21" stroke="currentColor" strokeWidth="2.2" />
                <circle cx="24" cy="24" r="6" stroke="currentColor" strokeWidth="2" />
                <circle cx="24" cy="11" r="3.2" fill="currentColor" />
                <circle cx="35.3" cy="17.5" r="3.2" fill="currentColor" />
                <circle cx="35.3" cy="30.5" r="3.2" fill="currentColor" />
                <circle cx="24" cy="37" r="3.2" fill="currentColor" />
                <circle cx="12.7" cy="30.5" r="3.2" fill="currentColor" />
                <circle cx="12.7" cy="17.5" r="3.2" fill="currentColor" />
              </svg>
              <span className="text-xs font-medium tracking-widest text-[#C5BFA8] uppercase">
                Movie Quote Trivia
              </span>
            </div>

            <h1
              className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-[#FAF6EE] leading-[1.04]"
              style={{ textWrap: 'balance' }}
            >
              Reel Lines
            </h1>

            <p className="mt-4 max-w-md text-base leading-relaxed text-[#CFC9BC]">
              Read the quote, race the countdown, and name the film. Play solo against the clock or host a live group showdown with multi-tier clues.
            </p>

            {/* Unboxed Personal Stats Metadata */}
            <div className="mt-8 pt-6 border-t border-white/10 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#A8A296] tabular-nums">
              <span>
                Best Score <strong className="font-mono text-sm text-[#FAF6EE] ml-1">{stats.bestScore.toLocaleString()}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Best Streak <strong className="font-mono text-sm text-[#FAF6EE] ml-1">{stats.bestStreak}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Archive <strong className="font-mono text-sm text-[#E5A93C] ml-1">{MOVIE_QUOTES.length}</strong> Quotes
              </span>
            </div>

            <div className="mt-6">
              <button
                type="button"
                onClick={onOpenMultiplayer}
                className="inline-flex items-center gap-2.5 rounded-lg border border-white/15 bg-[#141720]/85 px-5 py-3 text-sm font-semibold text-[#FAF6EE] hover:border-[#E5A93C]/50 hover:bg-[#1B202D] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Globe className="h-4 w-4 text-[#E5A93C]" />
                <span>Online Multiplayer &amp; Groups</span>
              </button>
            </div>
          </section>

          {/* Right Configuration Card */}
          <section className="lg:col-span-7">
            <form
              onSubmit={handleStart}
              className="rounded-xl border border-white/10 bg-[#141720]/90 p-6 sm:p-7 shadow-2xl space-y-5"
            >
              {/* Mode & Answer Style Row */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#B8B2A6] mb-2">
                    Play Mode
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#0C0E13] p-1 border border-white/10">
                    <button
                      type="button"
                      onClick={() => setMode('solo')}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        mode === 'solo'
                          ? 'bg-[#E5A93C] text-[#0C0E13]'
                          : 'text-[#B8B2A6] hover:text-[#FAF6EE]'
                      }`}
                    >
                      <User className="h-3.5 w-3.5" />
                      <span>Solo Play</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('party')}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        mode === 'party'
                          ? 'bg-[#E5A93C] text-[#0C0E13]'
                          : 'text-[#B8B2A6] hover:text-[#FAF6EE]'
                      }`}
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>Party Host</span>
                    </button>
                  </div>
                </div>

                {mode === 'solo' ? (
                  <div>
                    <label className="block text-xs font-medium text-[#B8B2A6] mb-2">
                      Guess Input
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#0C0E13] p-1 border border-white/10">
                      <button
                        type="button"
                        onClick={() => setGuessStyle('choice')}
                        className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          guessStyle === 'choice'
                            ? 'bg-[#252A38] text-[#FAF6EE] border border-white/15'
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
                            ? 'bg-[#252A38] text-[#FAF6EE] border border-white/15'
                            : 'text-[#B8B2A6] hover:text-[#FAF6EE]'
                        }`}
                      >
                        Type Title
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-[#B8B2A6] mb-2">
                      Host Controls
                    </label>
                    <p className="text-xs leading-relaxed text-[#9C968A] py-1.5">
                      One reader reads quotes aloud &amp; awards points to players or teams.
                    </p>
                  </div>
                )}
              </div>

              {/* Party Team Setup */}
              {mode === 'party' && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-medium text-[#B8B2A6]">
                      Players / Teams ({teamNames.length}/5)
                    </label>
                    {teamNames.length < 5 && (
                      <button
                        type="button"
                        onClick={addTeam}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#E5A93C] hover:text-[#F0BC5E] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Team</span>
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {teamNames.map((name, idx) => (
                      <div key={idx} className="relative flex items-center">
                        <input
                          type="text"
                          value={name}
                          maxLength={18}
                          onChange={(e) => handleTeamNameChange(idx, e.target.value)}
                          placeholder={`Team ${idx + 1}`}
                          className="w-full rounded-lg border border-white/10 bg-[#0C0E13] px-3 py-2 pr-8 text-xs font-medium text-[#FAF6EE] placeholder-[#6E6A61] focus:border-[#E5A93C] focus:outline-none"
                        />
                        {teamNames.length > 2 && (
                          <button
                            type="button"
                            onClick={() => removeTeam(idx)}
                            aria-label={`Remove ${name}`}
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

              {/* Difficulty & Rounds Row */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#B8B2A6] mb-2">
                    Difficulty &amp; Timer
                  </label>
                  <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#0C0E13] p-1 border border-white/10">
                    {(['mixed', 'easy', 'medium', 'hard'] as DifficultySetting[]).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setDifficulty(lvl)}
                        className={`rounded-md px-2 py-2 text-xs font-semibold capitalize transition-colors whitespace-nowrap cursor-pointer ${
                          difficulty === lvl
                            ? 'bg-[#252A38] text-[#FAF6EE] border border-white/15'
                            : 'text-[#B8B2A6] hover:text-[#FAF6EE]'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#B8B2A6] mb-2">
                    Session Length
                  </label>
                  <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0C0E13] p-1 border border-white/10">
                    {([10, 15, 20] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setRoundCount(cnt)}
                        className={`rounded-md px-2 py-2 text-xs font-semibold tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                          roundCount === cnt
                            ? 'bg-[#252A38] text-[#FAF6EE] border border-white/15'
                            : 'text-[#B8B2A6] hover:text-[#FAF6EE]'
                        }`}
                      >
                        {cnt} Quotes
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Genre Filter Buttons */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-medium text-[#B8B2A6]">
                    Genres
                  </label>
                  <span className="text-xs text-[#9C968A] tabular-nums">
                    {matchingQuoteCount} quotes available
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedGenres([])}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      selectedGenres.length === 0
                        ? 'bg-[#E5A93C] text-[#0C0E13] font-semibold'
                        : 'border border-white/10 bg-[#0C0E13] text-[#C5BFA8] hover:border-white/25 hover:text-[#FAF6EE]'
                    }`}
                  >
                    All Genres
                  </button>
                  {ALL_GENRES.map((genre) => {
                    const active = selectedGenres.includes(genre);
                    return (
                      <button
                        key={genre}
                        type="button"
                        onClick={() => toggleGenre(genre)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#E5A93C] text-[#0C0E13] font-semibold'
                            : 'border border-white/10 bg-[#0C0E13] text-[#C5BFA8] hover:border-white/25 hover:text-[#FAF6EE]'
                        }`}
                      >
                        {genre}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Start CTA */}
              <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <span className="text-xs text-[#A8A296]">
                  {matchingQuoteCount < roundCount && matchingQuoteCount > 0
                    ? `Playing all ${matchingQuoteCount} matching quotes`
                    : matchingQuoteCount === 0
                    ? 'No quotes match this filter combination'
                    : '1 Minute Timer (60s) · 3 Hint Tiers'}
                </span>
                <button
                  type="submit"
                  disabled={matchingQuoteCount === 0}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#E5A93C] px-7 py-3 text-sm font-bold text-[#0C0E13] hover:bg-[#F0B850] active:scale-[0.985] disabled:opacity-40 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FAF6EE]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Start Game</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      </main>

      {/* Single Flat Control-Hint Line */}
      <footer className="relative z-10 px-6 pb-5 pt-2 text-center text-xs text-[#8C867A]">
        Enter Start · Space Reveal Hint · 1–4 Quick Choice · Esc Pause
      </footer>
    </div>
  );
};

import React, { useState } from 'react';
import { Trophy, RotateCcw, Home, Check, X as XIcon, Send } from 'lucide-react';
import type { Genre } from '../data/movieQuotes';
import type { DifficultySetting, GameMode, RoundRecord } from '../types/game';
import type { PlayerStats } from '../utils/storage';

interface GameOverModalProps {
  mode: GameMode;
  score: number;
  genres: Genre[];
  difficulty: DifficultySetting;
  teamNames: string[];
  teamScores: number[];
  bestRunStreak: number;
  records: RoundRecord[];
  stats: PlayerStats;
  isNewBest: boolean;
  playerName: string;
  onChangePlayerName: (name: string) => void;
  onOpenLeaderboard: (genre?: string) => void;
  onPlayAgain: () => void;
  onMainMenu: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  mode,
  score,
  genres,
  difficulty,
  teamNames,
  teamScores,
  bestRunStreak,
  records,
  stats,
  isNewBest,
  playerName,
  onChangePlayerName,
  onOpenLeaderboard,
  onPlayAgain,
  onMainMenu,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [submittedRank, setSubmittedRank] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const correctCount = records.filter((r) => r.correct).length;
  const accuracy = records.length > 0 ? Math.round((correctCount / records.length) * 100) : 0;

  const rankedTeams = teamNames
    .map((name, index) => ({ name, score: teamScores[index] ?? 0 }))
    .sort((a, b) => b.score - a.score);

  const topTeamScore = rankedTeams[0]?.score ?? 0;
  const winners = rankedTeams.filter((t) => t.score === topTeamScore);

  const genreLabel = genres.length === 1 ? genres[0] : 'All Genres';

  const handleSubmitLeaderboard = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = playerName.trim();
    if (!cleanName || submittedRank !== null || submitting) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerName: cleanName,
          score,
          genre: genreLabel,
          difficulty,
          mode: 'solo',
          accuracy,
          bestStreak: bestRunStreak,
          roundsPlayed: records.length,
        }),
      });
      if (!res.ok) throw new Error('Submission failed');
      const data = await res.json();
      setSubmittedRank(data.rank ?? 1);
    } catch {
      setSubmitError('Could not save score to global leaderboard.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-[#0C0E13] text-[#F5F1E8] flex items-center justify-center p-4 sm:p-8 overflow-y-auto">
      <div className="w-full max-w-3xl rounded-xl border border-white/10 bg-[#141720] p-6 sm:p-8 shadow-2xl animate-card-enter">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#E5A93C]">
              <Trophy className="h-4 w-4" />
              <span>{mode === 'party' ? 'Party Final Standings' : 'Final Credits'}</span>
              {mode === 'solo' && isNewBest && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>New Personal Best</span>
                </>
              )}
            </div>
            <h2 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold text-[#FAF6EE]">
              {mode === 'party'
                ? winners.length > 1
                  ? `Tie: ${winners.map((w) => w.name).join(' & ')}`
                  : `${winners[0]?.name} Wins`
                : `${score.toLocaleString()} Points`}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onPlayAgain}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#E5A93C] px-5 py-2.5 text-sm font-bold text-[#0C0E13] hover:bg-[#F0B850] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Play Again</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenLeaderboard(genres.length === 1 ? genres[0] : 'All')}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/12 bg-[#1B1F2B] px-4 py-2.5 text-sm font-semibold text-[#E5A93C] hover:border-[#E5A93C]/40 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trophy className="h-4 w-4" />
              <span>Leaderboard</span>
            </button>
            <button
              type="button"
              onClick={onMainMenu}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/12 bg-[#1B1F2B] px-4 py-2.5 text-sm font-semibold text-[#FAF6EE] hover:border-white/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Home className="h-4 w-4" />
              <span>Main Menu</span>
            </button>
          </div>
        </div>

        {/* Summary Metrics (Unboxed clean grid) */}
        {mode === 'solo' ? (
          <div className="space-y-4 py-5 border-b border-white/10">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 tabular-nums">
              <div>
                <div className="text-xs text-[#9C968A]">Accuracy</div>
                <div className="mt-1 font-mono text-xl font-semibold text-[#FAF6EE]">
                  {accuracy}% <span className="text-xs text-[#8C867A]">({correctCount}/{records.length})</span>
                </div>
              </div>
              <div>
                <div className="text-xs text-[#9C968A]">Best Run Streak</div>
                <div className="mt-1 font-mono text-xl font-semibold text-[#FAF6EE]">{bestRunStreak}</div>
              </div>
              <div>
                <div className="text-xs text-[#9C968A]">All-Time Best</div>
                <div className="mt-1 font-mono text-xl font-semibold text-[#E5A93C]">
                  {stats.bestScore.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#9C968A]">Games Played</div>
                <div className="mt-1 font-mono text-xl font-semibold text-[#FAF6EE]">{stats.gamesPlayed}</div>
              </div>
            </div>

            {score > 0 && (
              <div className="pt-3 border-t border-white/8">
                {submittedRank !== null ? (
                  <div className="flex items-center justify-between gap-3 text-xs text-emerald-400 font-semibold">
                    <span>
                      Score saved to Global Leaderboard ({genreLabel}) — Ranked #{submittedRank} overall!
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenLeaderboard(genres.length === 1 ? genres[0] : 'All')}
                      className="text-[#E5A93C] underline cursor-pointer"
                    >
                      View Standings
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitLeaderboard} className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <span className="text-xs text-[#B8B2A6] shrink-0">
                      Post to Global Leaderboard ({genreLabel}):
                    </span>
                    <div className="flex flex-1 gap-2">
                      <input
                        type="text"
                        maxLength={24}
                        value={playerName}
                        onChange={(e) => onChangePlayerName(e.target.value)}
                        placeholder="Enter your name"
                        className="flex-1 rounded-lg border border-white/12 bg-[#0C0E13] px-3 py-1.5 text-xs font-medium text-[#FAF6EE] placeholder-[#6E6A61] focus:border-[#E5A93C] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!playerName.trim() || submitting}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#E5A93C] px-4 py-1.5 text-xs font-bold text-[#0C0E13] hover:bg-[#F0B850] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>{submitting ? 'Saving...' : 'Submit Score'}</span>
                      </button>
                    </div>
                  </form>
                )}
                {submitError && <p className="mt-1.5 text-xs text-rose-400">{submitError}</p>}
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 py-5 border-b border-white/10 tabular-nums">
            {rankedTeams.map((team, idx) => (
              <div key={team.name}>
                <div className="text-xs text-[#9C968A]">#{idx + 1} Place</div>
                <div className="mt-1 font-semibold text-base text-[#FAF6EE] truncate">{team.name}</div>
                <div className="font-mono text-lg font-semibold text-[#E5A93C]">
                  {team.score.toLocaleString()} pts
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Round-by-Round Recap */}
        <div className="mt-5">
          <h3 className="text-xs font-medium text-[#A8A296] mb-3">
            Round Breakdown ({records.length} Quotes)
          </h3>
          <div className="max-h-72 overflow-y-auto pr-1 divide-y divide-white/8">
            {records.map((rec, idx) => (
              <div key={`${rec.quote.id}-${idx}`} className="py-3 flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs text-[#8C867A] tabular-nums">
                    <span className="font-mono">#{String(idx + 1).padStart(2, '0')}</span>
                    <span aria-hidden="true">·</span>
                    <span>{rec.quote.genre}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{rec.quote.difficulty}</span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-[#FAF6EE] line-clamp-2">
                    &ldquo;{rec.quote.quote}&rdquo;
                  </p>
                  <p className="mt-0.5 text-xs text-[#C5BFA8]">
                    {rec.quote.movie} ({rec.quote.year}) — {rec.quote.character}
                  </p>
                </div>

                <div className="shrink-0 text-right tabular-nums">
                  {rec.correct ? (
                    <div className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                      <Check className="h-3.5 w-3.5" />
                      <span>+{rec.pointsEarned}</span>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1 text-xs font-medium text-rose-400">
                      <XIcon className="h-3.5 w-3.5" />
                      <span>{rec.timedOut ? 'Time Up' : 'Missed'}</span>
                    </div>
                  )}
                  {rec.winningTeamIndex !== undefined && (
                    <div className="mt-0.5 text-[11px] text-[#A8A296]">
                      {teamNames[rec.winningTeamIndex]}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

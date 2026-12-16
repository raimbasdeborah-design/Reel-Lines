import React, { useEffect, useState, useCallback } from 'react';
import { Trophy, X, RefreshCw, Users, User, Layers } from 'lucide-react';
import { ALL_GENRES } from '../data/movieQuotes';
import type { LeaderboardEntry } from '../types/multiplayer';

interface LeaderboardModalProps {
  initialGenre?: string;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  initialGenre = 'All',
  onClose,
}) => {
  const [genreFilter, setGenreFilter] = useState<string>(initialGenre);
  const [modeFilter, setModeFilter] = useState<'all' | 'solo' | 'ffa' | 'groups'>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [genreLeaders, setGenreLeaders] = useState<Record<string, LeaderboardEntry | null>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLeaderboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        genre: genreFilter,
        mode: modeFilter,
        limit: '50',
      });
      const res = await fetch(`/api/leaderboard?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load leaderboard');
      const data = await res.json();
      setEntries(Array.isArray(data.entries) ? data.entries : []);
      setGenreLeaders(data.genreLeaders ?? {});
    } catch {
      setError('Could not load global leaderboard.');
    } finally {
      setLoading(false);
    }
  }, [genreFilter, modeFilter]);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const formatMode = (m: LeaderboardEntry['mode']) => {
    if (m === 'groups') return 'Groups';
    if (m === 'ffa') return 'Online FFA';
    return 'Solo';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="leaderboard-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090B10]/90 p-4 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-5xl rounded-xl border border-white/10 bg-[#141720] p-5 sm:p-7 shadow-2xl animate-card-enter max-h-[90dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10 shrink-0">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#E5A93C]">
              <Trophy className="h-4 w-4" />
              <span>Global Standings</span>
            </div>
            <h2 id="leaderboard-heading" className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#FAF6EE]">
              Hall of Fame Leaderboard
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={fetchLeaderboard}
              aria-label="Refresh leaderboard"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0C0E13] px-3 py-2 text-xs font-medium text-[#C5BFA8] hover:text-[#FAF6EE] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close leaderboard"
              className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#0C0E13] p-2 text-[#C5BFA8] hover:text-[#FAF6EE] transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Genre Champion Strip */}
        <div className="py-4 border-b border-white/10 shrink-0">
          <div className="text-xs font-medium text-[#9C968A] mb-2">
            Top Record by Movie Genre
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {ALL_GENRES.map((g) => {
              const leader = genreLeaders[g];
              const isSelected = genreFilter === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGenreFilter(isSelected ? 'All' : g)}
                  className={`text-left rounded-lg border px-3 py-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#E5A93C] bg-[#E5A93C]/12'
                      : 'border-white/8 bg-[#0C0E13]/80 hover:border-white/20'
                  }`}
                >
                  <div className="text-[11px] text-[#9C968A] truncate">{g}</div>
                  {leader ? (
                    <div className="mt-0.5 flex items-baseline justify-between gap-2 tabular-nums">
                      <span className="text-xs font-semibold text-[#FAF6EE] truncate">
                        {leader.playerName}
                      </span>
                      <span className="font-mono text-xs font-semibold text-[#E5A93C] shrink-0">
                        {leader.score.toLocaleString()}
                      </span>
                    </div>
                  ) : (
                    <div className="mt-0.5 text-xs text-[#6B665D]">No record yet</div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Filter Controls */}
        <div className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-white/10 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setGenreFilter('All')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                genreFilter === 'All'
                  ? 'bg-[#E5A93C] text-[#0C0E13] font-semibold'
                  : 'bg-[#0C0E13] text-[#C5BFA8] hover:text-[#FAF6EE]'
              }`}
            >
              All Genres
            </button>
            {ALL_GENRES.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenreFilter(g)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  genreFilter === g
                    ? 'bg-[#E5A93C] text-[#0C0E13] font-semibold'
                    : 'bg-[#0C0E13] text-[#C5BFA8] hover:text-[#FAF6EE]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#0C0E13] p-1 border border-white/10 shrink-0 self-start sm:self-auto">
            {(
              [
                { id: 'all', label: 'All', icon: Layers },
                { id: 'solo', label: 'Solo', icon: User },
                { id: 'ffa', label: 'Online', icon: Users },
                { id: 'groups', label: 'Groups', icon: Users },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setModeFilter(item.id)}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    modeFilter === item.id
                      ? 'bg-[#252A38] text-[#FAF6EE]'
                      : 'text-[#9C968A] hover:text-[#FAF6EE]'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Table Body */}
        <div className="flex-1 overflow-y-auto mt-2 min-h-[220px]">
          {loading ? (
            <div className="py-16 text-center text-sm text-[#9C968A]">
              Loading global standings...
            </div>
          ) : error ? (
            <div className="py-16 text-center text-sm text-rose-400">{error}</div>
          ) : entries.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm font-medium text-[#FAF6EE]">
                No scores recorded for this filter yet.
              </p>
              <p className="mt-1 text-xs text-[#9C968A]">
                Finish a Solo, Online, or Group match to claim the #1 spot on the marquee.
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[11px] font-medium text-[#8C867A]">
                  <th className="py-2.5 pr-3">Rank</th>
                  <th className="py-2.5 pr-3">Player</th>
                  <th className="py-2.5 pr-3 hidden sm:table-cell">Genre</th>
                  <th className="py-2.5 pr-3 hidden md:table-cell">Mode</th>
                  <th className="py-2.5 pr-3 text-right">Accuracy</th>
                  <th className="py-2.5 pr-3 text-right">Streak</th>
                  <th className="py-2.5 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6 text-sm tabular-nums">
                {entries.map((entry, idx) => (
                  <tr key={entry.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-3 font-mono text-xs text-[#A8A296]">
                      #{idx + 1}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-[#FAF6EE]">{entry.playerName}</div>
                      {entry.groupName && (
                        <div className="text-xs text-[#E5A93C]">{entry.groupName}</div>
                      )}
                    </td>
                    <td className="py-3 pr-3 text-xs text-[#C5BFA8] hidden sm:table-cell">
                      {entry.genre}
                    </td>
                    <td className="py-3 pr-3 text-xs text-[#9C968A] hidden md:table-cell">
                      {formatMode(entry.mode)} · <span className="capitalize">{entry.difficulty}</span>
                    </td>
                    <td className="py-3 pr-3 text-right font-mono text-xs text-[#C5BFA8]">
                      {entry.accuracy}%
                    </td>
                    <td className="py-3 pr-3 text-right font-mono text-xs text-[#C5BFA8]">
                      {entry.bestStreak}
                    </td>
                    <td className="py-3 text-right font-mono font-semibold text-[#E5A93C]">
                      {entry.score.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

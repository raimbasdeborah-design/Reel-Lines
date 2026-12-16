import React from 'react';
import { Play, RotateCcw, Home, Pause } from 'lucide-react';

interface PauseModalProps {
  roundIndex: number;
  totalRounds: number;
  score: number;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  roundIndex,
  totalRounds,
  score,
  onResume,
  onRestart,
  onQuit,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090B10]/95 p-6"
    >
      <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#141720] p-7 text-center shadow-2xl animate-card-enter">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[#E5A93C]/30 bg-[#E5A93C]/10 text-[#E5A93C]">
          <Pause className="h-5 w-5" />
        </div>
        <h2 id="pause-title" className="font-display text-2xl font-bold text-[#FAF6EE]">
          Screening Paused
        </h2>
        <p className="mt-2 text-sm text-[#A8A296] tabular-nums">
          Round {roundIndex + 1} of {totalRounds} · Current Score {score.toLocaleString()}
        </p>
        <p className="mt-1 text-xs text-[#7D786E]">
          The quote is hidden while the countdown timer is paused.
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#E5A93C] px-5 py-3 text-sm font-bold text-[#0C0E13] hover:bg-[#F0B850] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Resume Game</span>
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/12 bg-[#1B1F2B] px-5 py-2.5 text-sm font-semibold text-[#FAF6EE] hover:border-white/25 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Restart Session</span>
          </button>
          <button
            type="button"
            onClick={onQuit}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium text-[#A8A296] hover:text-[#FAF6EE] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Home className="h-4 w-4" />
            <span>Back to Title</span>
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  Clock,
  Lightbulb,
  Pause,
  Volume2,
  VolumeX,
  Volume1,
  Eye,
  EyeOff,
  Check,
  X as XIcon,
  ArrowRight,
  SkipForward,
} from 'lucide-react';
import {
  ALL_MOVIE_TITLES,
  getMultipleChoiceOptions,
  isGuessCorrect,
  maskMovieTitle,
  type MovieQuote,
} from '../data/movieQuotes';
import {
  HINT_PENALTIES,
  calculateRoundScore,
  getTimerDuration,
  type GameConfig,
  type GameState,
  type RoundRecord,
} from '../types/game';
import { sound } from '../utils/sound';

interface GamePlayProps {
  config: GameConfig;
  deck: MovieQuote[];
  gameState: GameState;
  roundIndex: number;
  score: number;
  teamScores: number[];
  streak: number;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRoundComplete: (record: RoundRecord) => void;
  onNextRound: () => void;
}

export const GamePlay: React.FC<GamePlayProps> = ({
  config,
  deck,
  gameState,
  roundIndex,
  score,
  teamScores,
  streak,
  muted,
  onToggleMute,
  onPause,
  onRoundComplete,
  onNextRound,
}) => {
  const quote = deck[roundIndex];
  const maxTime = useMemo(
    () => (quote ? getTimerDuration(quote.difficulty, config.mode) : 30),
    [quote, config.mode]
  );

  const [timeLeft, setTimeLeft] = useState(maxTime);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [typedGuess, setTypedGuess] = useState('');
  const [attemptsLeft, setAttemptsLeft] = useState(3);
  const [shakeFeedback, setShakeFeedback] = useState<string | null>(null);
  const [peekAnswer, setPeekAnswer] = useState(false);
  const [lastRecord, setLastRecord] = useState<RoundRecord | null>(null);
  const [chosenOption, setChosenOption] = useState<string | null>(null);

  const options = useMemo(
    () => (quote && config.mode === 'solo' && config.guessStyle === 'choice' ? getMultipleChoiceOptions(quote) : []),
    [quote, config.mode, config.guessStyle]
  );

  const timeLeftRef = useRef(timeLeft);
  timeLeftRef.current = timeLeft;

  // Reset per-round local UI state
  useEffect(() => {
    setTimeLeft(maxTime);
    setHintsUsed(0);
    setTypedGuess('');
    setAttemptsLeft(3);
    setShakeFeedback(null);
    setPeekAnswer(false);
    setLastRecord(null);
    setChosenOption(null);
  }, [roundIndex, maxTime]);

  const concludeRound = useCallback(
    (params: {
      correct: boolean;
      timedOut: boolean;
      skipped: boolean;
      guessText?: string;
      winningTeamIndex?: number;
    }) => {
      if (!quote || lastRecord) return;

      if (params.correct) {
        sound.playCorrect();
      } else {
        sound.playWrong();
      }

      const nextStreak = params.correct ? streak + 1 : 0;
      const breakdown = params.correct
        ? calculateRoundScore({
            difficulty: quote.difficulty,
            timeRemaining: timeLeftRef.current,
            maxTime,
            hintsUsed,
            currentStreak: nextStreak,
          })
        : {
            total: 0,
            basePoints: 0,
            speedBonus: 0,
            streakMultiplier: 1,
            hintPenalty: 0,
          };

      const record: RoundRecord = {
        quote,
        correct: params.correct,
        timedOut: params.timedOut,
        skipped: params.skipped,
        guessText: params.guessText,
        winningTeamIndex: params.winningTeamIndex,
        hintsUsed,
        timeRemaining: timeLeftRef.current,
        pointsEarned: breakdown.total,
        basePoints: breakdown.basePoints,
        speedBonus: breakdown.speedBonus,
        streakMultiplier: breakdown.streakMultiplier,
        hintPenalty: breakdown.hintPenalty,
      };

      setLastRecord(record);
      onRoundComplete(record);
    },
    [quote, lastRecord, streak, maxTime, hintsUsed, onRoundComplete]
  );

  // Countdown timer loop (only runs during PLAYING)
  useEffect(() => {
    if (gameState !== 'PLAYING' || !quote) return;
    const id = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          setTimeout(() => {
            concludeRound({ correct: false, timedOut: true, skipped: false });
          }, 0);
          return 0;
        }
        const next = prev - 1;
        if (next <= 5) {
          sound.playTick(true);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [gameState, quote, concludeRound]);

  const handleRevealHint = useCallback(() => {
    if (gameState !== 'PLAYING' || hintsUsed >= 3) return;
    sound.playHint();
    setHintsUsed((h) => Math.min(3, h + 1));
  }, [gameState, hintsUsed]);

  const handleChoiceSelect = useCallback(
    (opt: string) => {
      if (gameState !== 'PLAYING' || !quote) return;
      setChosenOption(opt);
      concludeRound({
        correct: opt === quote.movie,
        timedOut: false,
        skipped: false,
        guessText: opt,
      });
    },
    [gameState, quote, concludeRound]
  );

  const handleTypedSubmit = useCallback(
    (guessValue: string) => {
      if (gameState !== 'PLAYING' || !quote) return;
      const trimmed = guessValue.trim();
      if (!trimmed) return;

      if (isGuessCorrect(trimmed, quote)) {
        concludeRound({
          correct: true,
          timedOut: false,
          skipped: false,
          guessText: trimmed,
        });
      } else {
        const remaining = attemptsLeft - 1;
        sound.playWrong();
        if (remaining <= 0) {
          concludeRound({
            correct: false,
            timedOut: false,
            skipped: false,
            guessText: trimmed,
          });
        } else {
          setAttemptsLeft(remaining);
          setShakeFeedback(`Not "${trimmed}" — ${remaining} ${remaining === 1 ? 'try' : 'tries'} left`);
          setTypedGuess('');
        }
      }
    },
    [gameState, quote, attemptsLeft, concludeRound]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (gameState === 'PLAYING') {
          onPause();
        }
        return;
      }

      const targetTag = (e.target as HTMLElement)?.tagName;
      const isTyping = targetTag === 'INPUT' || targetTag === 'TEXTAREA';

      if (gameState === 'ROUND_SUMMARY') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onNextRound();
        }
        return;
      }

      if (gameState === 'PLAYING' && !isTyping) {
        if (e.key === ' ') {
          e.preventDefault();
          handleRevealHint();
          return;
        }
        if (config.mode === 'solo' && config.guessStyle === 'choice') {
          const idx = ['1', '2', '3', '4'].indexOf(e.key);
          if (idx !== -1 && options[idx]) {
            e.preventDefault();
            handleChoiceSelect(options[idx]);
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, config.mode, config.guessStyle, options, onPause, onNextRound, handleRevealHint, handleChoiceSelect]);

  const handleReadAloud = () => {
    if (!quote || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(quote.quote);
    utter.rate = 0.96;
    window.speechSynthesis.speak(utter);
  };

  const autocompleteMatches = useMemo(() => {
    const q = typedGuess.trim().toLowerCase();
    if (q.length < 2) return [];
    return ALL_MOVIE_TITLES.filter((t) => t.toLowerCase().includes(q)).slice(0, 5);
  }, [typedGuess]);

  if (!quote) return null;

  const timerRatio = Math.max(0, Math.min(1, timeLeft / maxTime));
  const timerUrgent = timeLeft <= 5 && gameState === 'PLAYING';
  const maskedTitle = maskMovieTitle(quote.movie, quote.id);

  return (
    <div className="min-h-dvh w-full bg-[#0C0E13] text-[#F5F1E8] flex flex-col justify-between">
      {/* Unobtrusive Top Perimeter HUD */}
      <header className="pointer-events-none flex items-center justify-between gap-4 px-5 py-4 sm:px-8 border-b border-white/10">
        <div className="pointer-events-auto flex items-center gap-3 text-xs tabular-nums">
          <span className="font-display text-base font-bold text-[#FAF6EE]">Reel Lines</span>
          <span aria-hidden="true" className="text-white/20">·</span>
          <span className="font-mono font-semibold text-[#E5A93C]">
            {String(roundIndex + 1).padStart(2, '0')} / {String(deck.length).padStart(2, '0')}
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-white/20">·</span>
          <span className="hidden sm:inline text-[#9C968A]">
            {quote.genre} · <span className="capitalize">{quote.difficulty}</span>
          </span>
        </div>

        {/* Center Countdown Timer */}
        <div className="pointer-events-auto flex items-center gap-2.5">
          <div className="relative h-8 w-8 flex items-center justify-center">
            <svg viewBox="0 0 36 36" className="h-8 w-8 -rotate-90" aria-hidden="true">
              <circle
                cx="18"
                cy="18"
                r="15"
                fill="none"
                stroke="rgba(255,255,255,0.1)"
                strokeWidth="3"
              />
              <circle
                cx="18"
                cy="18"
                r="15"
                fill="none"
                stroke={timerUrgent ? '#FB7185' : '#E5A93C'}
                strokeWidth="3"
                strokeDasharray={94.2}
                strokeDashoffset={94.2 * (1 - timerRatio)}
                strokeLinecap="round"
                className="transition-[stroke-dashoffset] duration-300 ease-linear"
              />
            </svg>
            <Clock className={`absolute h-3.5 w-3.5 ${timerUrgent ? 'text-rose-400' : 'text-[#E5A93C]'}`} />
          </div>
          <span
            className={`font-mono text-lg font-bold tabular-nums ${
              timerUrgent ? 'text-rose-400' : 'text-[#FAF6EE]'
            }`}
          >
            {timeLeft}s
          </span>
        </div>

        {/* Right Score & Controls */}
        <div className="pointer-events-auto flex items-center gap-3">
          {config.mode === 'solo' ? (
            <div className="flex items-center gap-3 text-xs tabular-nums">
              <span>
                Score <strong className="font-mono text-sm text-[#E5A93C] ml-1">{score.toLocaleString()}</strong>
              </span>
              {streak >= 2 && (
                <>
                  <span aria-hidden="true" className="text-white/20">·</span>
                  <span className="font-mono font-semibold text-emerald-400">{streak} Streak</span>
                </>
              )}
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-3 text-xs tabular-nums">
              {config.teamNames.map((t, i) => (
                <span key={t} className="text-[#C5BFA8]">
                  {t}: <strong className="font-mono text-[#E5A93C]">{teamScores[i] ?? 0}</strong>
                </span>
              ))}
            </div>
          )}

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
            onClick={onPause}
            aria-label="Pause game"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#141720] px-3 py-1.5 text-xs font-medium text-[#C5BFA8] hover:text-[#FAF6EE] cursor-pointer whitespace-nowrap"
          >
            <Pause className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Pause</span>
          </button>
        </div>
      </header>

      {/* Center Playfield (85%+ unobstructed) */}
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-6 sm:px-8 flex flex-col justify-center gap-5">
        {/* Quote Stage Card */}
        <section
          key={quote.id}
          className="rounded-xl border border-[#E5A93C]/25 bg-[#151923] p-6 sm:p-9 shadow-2xl animate-card-enter"
        >
          <div className="flex items-center justify-between gap-3 mb-5">
            <span className="text-xs font-medium text-[#A8A296]">
              {config.mode === 'party' ? 'Read Aloud to Players' : `${quote.genre} · ${quote.difficulty}`}
            </span>
            <div className="flex items-center gap-3">
              {config.mode === 'party' && gameState === 'PLAYING' && (
                <button
                  type="button"
                  onClick={() => setPeekAnswer((p) => !p)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C5BFA8] hover:text-[#E5A93C] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {peekAnswer ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  <span>{peekAnswer ? `Answer: ${quote.movie}` : 'Peek Answer'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleReadAloud}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C5BFA8] hover:text-[#E5A93C] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Volume1 className="h-3.5 w-3.5" />
                <span>Read Aloud</span>
              </button>
            </div>
          </div>

          <blockquote
            className="font-display text-2xl sm:text-4xl font-medium italic leading-snug text-[#FAF6EE]"
            style={{ textWrap: 'balance' }}
          >
            &ldquo;{quote.quote}&rdquo;
          </blockquote>

          {/* 3-Tier Progressive Hint Strip */}
          {gameState === 'PLAYING' && (
            <div className="mt-7 pt-5 border-t border-white/10 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#9C968A] tabular-nums">
                  Hints Used {hintsUsed}/3
                </span>
                {hintsUsed < 3 && (
                  <button
                    type="button"
                    onClick={handleRevealHint}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5A93C]/35 bg-[#E5A93C]/10 px-3.5 py-1.5 text-xs font-semibold text-[#E5A93C] hover:bg-[#E5A93C]/20 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    <span>
                      Reveal Hint {hintsUsed + 1} (−{HINT_PENALTIES[hintsUsed]} pts)
                    </span>
                  </button>
                )}
              </div>

              {hintsUsed >= 1 && (
                <div className="text-xs sm:text-sm text-[#D6D0C4] animate-hint-reveal">
                  <span className="font-semibold text-[#E5A93C] mr-2">Hint 1:</span>
                  Released {quote.year} · Spoken by {quote.character}
                </div>
              )}
              {hintsUsed >= 2 && (
                <div className="text-xs sm:text-sm text-[#D6D0C4] animate-hint-reveal">
                  <span className="font-semibold text-[#E5A93C] mr-2">Hint 2:</span>
                  Starring {quote.cast} · Dir. {quote.director}
                </div>
              )}
              {hintsUsed >= 3 && (
                <div className="text-xs sm:text-sm text-[#D6D0C4] animate-hint-reveal space-y-1.5">
                  <div>
                    <span className="font-semibold text-[#E5A93C] mr-2">Hint 3:</span>
                    {quote.clue}
                  </div>
                  <div className="font-mono text-sm tracking-wider text-[#FAF6EE]">
                    {maskedTitle}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Answer Deck OR Round Summary */}
        {gameState === 'PLAYING' ? (
          config.mode === 'solo' ? (
            config.guessStyle === 'choice' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {options.map((opt, idx) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleChoiceSelect(opt)}
                    className="min-h-[54px] rounded-xl border border-white/12 bg-[#141720] px-4 py-3 text-left text-sm font-semibold text-[#FAF6EE] hover:border-[#E5A93C]/60 hover:bg-[#1B202D] active:scale-[0.99] transition-all cursor-pointer flex items-center gap-3"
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
                  handleTypedSubmit(typedGuess);
                }}
                className="space-y-2"
              >
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={typedGuess}
                    onChange={(e) => {
                      setTypedGuess(e.target.value);
                      if (shakeFeedback) setShakeFeedback(null);
                    }}
                    placeholder="Type the movie title..."
                    autoFocus
                    className="flex-1 rounded-xl border border-white/15 bg-[#141720] px-4 py-3.5 text-sm font-medium text-[#FAF6EE] placeholder-[#6E6A61] focus:border-[#E5A93C] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-[#E5A93C] px-6 py-3.5 text-sm font-bold text-[#0C0E13] hover:bg-[#F0B850] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Guess
                  </button>
                  <button
                    type="button"
                    onClick={() => concludeRound({ correct: false, timedOut: false, skipped: true })}
                    aria-label="Skip quote"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#141720] px-4 py-3.5 text-xs font-semibold text-[#A8A296] hover:text-[#FAF6EE] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    <span>Skip</span>
                  </button>
                </div>

                {autocompleteMatches.length > 0 && (
                  <div className="rounded-xl border border-white/12 bg-[#141720] divide-y divide-white/8 shadow-xl">
                    {autocompleteMatches.map((title) => (
                      <button
                        key={title}
                        type="button"
                        onClick={() => handleTypedSubmit(title)}
                        className="w-full px-4 py-2.5 text-left text-xs font-medium text-[#FAF6EE] hover:bg-[#1E2331] cursor-pointer"
                      >
                        {title}
                      </button>
                    ))}
                  </div>
                )}

                {shakeFeedback && (
                  <p className="text-xs font-medium text-rose-400">{shakeFeedback}</p>
                )}
              </form>
            )
          ) : (
            /* Party Host Award Controls */
            <div className="rounded-xl border border-white/10 bg-[#141720] p-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-[#A8A296]">
                <span>Award point to the team or player who guessed right:</span>
                <button
                  type="button"
                  onClick={() => concludeRound({ correct: false, timedOut: false, skipped: true })}
                  className="text-xs font-medium text-[#9C968A] hover:text-[#FAF6EE] cursor-pointer"
                >
                  No One Got It
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {config.teamNames.map((team, idx) => (
                  <button
                    key={team}
                    type="button"
                    onClick={() =>
                      concludeRound({
                        correct: true,
                        timedOut: false,
                        skipped: false,
                        winningTeamIndex: idx,
                      })
                    }
                    className="min-h-[48px] rounded-lg border border-[#E5A93C]/35 bg-[#0C0E13] px-3 py-2.5 text-xs font-semibold text-[#FAF6EE] hover:bg-[#E5A93C] hover:text-[#0C0E13] transition-colors cursor-pointer truncate"
                  >
                    + {team}
                  </button>
                ))}
              </div>
            </div>
          )
        ) : (
          /* Round Summary Reveal */
          lastRecord && (
            <div className="rounded-xl border border-white/12 bg-[#141720] p-6 animate-score-pop space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <div
                    className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                      lastRecord.correct ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {lastRecord.correct ? (
                      <>
                        <Check className="h-4 w-4" />
                        <span>
                          {lastRecord.winningTeamIndex !== undefined
                            ? `${config.teamNames[lastRecord.winningTeamIndex]} Scored · +${lastRecord.pointsEarned} pts`
                            : `Correct · +${lastRecord.pointsEarned} pts`}
                        </span>
                      </>
                    ) : (
                      <>
                        <XIcon className="h-4 w-4" />
                        <span>
                          {lastRecord.timedOut
                            ? 'Time Expired'
                            : lastRecord.skipped
                            ? 'Skipped'
                            : chosenOption
                            ? `Missed (Guessed "${chosenOption}")`
                            : 'Missed'}
                        </span>
                      </>
                    )}
                  </div>

                  <h3 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-[#FAF6EE]">
                    {quote.movie} <span className="text-[#A8A296] font-normal">({quote.year})</span>
                  </h3>
                  <p className="mt-1 text-xs text-[#C5BFA8]">
                    Spoken by {quote.character} · Starring {quote.cast} · Dir. {quote.director}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onNextRound}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#E5A93C] px-6 py-3 text-sm font-bold text-[#0C0E13] hover:bg-[#F0B850] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>{roundIndex + 1 >= deck.length ? 'Final Credits' : 'Next Quote'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {lastRecord.correct && (
                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-3 text-xs text-[#9C968A] tabular-nums">
                  <span>Base +{lastRecord.basePoints}</span>
                  <span aria-hidden="true">·</span>
                  <span>Speed +{lastRecord.speedBonus}</span>
                  {lastRecord.hintPenalty > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-rose-400">Hints −{lastRecord.hintPenalty}</span>
                    </>
                  )}
                  {lastRecord.streakMultiplier > 1 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-400">Streak ×{lastRecord.streakMultiplier}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          )
        )}
      </main>

      {/* Single Flat Control-Hint Footer */}
      <footer className="px-6 pb-4 pt-2 text-center text-xs text-[#7D786E]">
        {config.mode === 'solo' && config.guessStyle === 'choice'
          ? '1–4 Quick Guess · Space Reveal Hint · Enter Next · Esc Pause'
          : 'Enter Submit / Next · Space Reveal Hint · Esc Pause'}
      </footer>
    </div>
  );
};

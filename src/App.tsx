import { useCallback, useEffect, useState } from 'react';
import {
  MOVIE_QUOTES,
  selectNonRepeatingDeck,
  type MovieQuote,
} from './data/movieQuotes';
import type { GameConfig, GameState, RoundRecord } from './types/game';
import {
  loadSeenQuoteIds,
  loadStats,
  saveGameStats,
  saveSeenQuoteIds,
  type PlayerStats,
} from './utils/storage';
import { sound } from './utils/sound';
import { TitleScreen } from './components/TitleScreen';
import { GamePlay } from './components/GamePlay';
import { PauseModal } from './components/PauseModal';
import { GameOverModal } from './components/GameOverModal';
import { MultiplayerView } from './components/MultiplayerView';
import { LeaderboardModal } from './components/LeaderboardModal';

const PLAYER_NAME_KEY = 'reellines_player_name_v1';

const DEFAULT_CONFIG: GameConfig = {
  mode: 'solo',
  guessStyle: 'choice',
  genres: [],
  difficulty: 'mixed',
  roundCount: 10,
  teamNames: ['Team Noir', 'Team Gold'],
};

function buildShuffledDeck(config: GameConfig): MovieQuote[] {
  const pool = MOVIE_QUOTES.filter((q) => {
    const genreOk = config.genres.length === 0 || config.genres.includes(q.genre);
    const diffOk = config.difficulty === 'mixed' || q.difficulty === config.difficulty;
    return genreOk && diffOk;
  });

  const seenIds = loadSeenQuoteIds();
  const { deck, nextSeenIds } = selectNonRepeatingDeck(pool, config.roundCount, seenIds);
  saveSeenQuoteIds(nextSeenIds);
  return deck;
}

export default function App() {
  const [config, setConfig] = useState<GameConfig>(DEFAULT_CONFIG);
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [deck, setDeck] = useState<MovieQuote[]>([]);
  const [roundIndex, setRoundIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [teamScores, setTeamScores] = useState<number[]>([0, 0]);
  const [streak, setStreak] = useState(0);
  const [bestRunStreak, setBestRunStreak] = useState(0);
  const [records, setRecords] = useState<RoundRecord[]>([]);
  const [stats, setStats] = useState<PlayerStats>(() => loadStats());
  const [isNewBest, setIsNewBest] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted());

  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem(PLAYER_NAME_KEY) || '';
    } catch {
      return '';
    }
  });

  // Online Multiplayer & Leaderboard overlay state
  const [inMultiplayer, setInMultiplayer] = useState<boolean>(false);
  const [initialRoomCode, setInitialRoomCode] = useState<string>('');
  const [leaderboardGenre, setLeaderboardGenre] = useState<string | null>(null);

  // Check ?room=CODE invite links on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam && roomParam.trim()) {
      setInitialRoomCode(roomParam.trim().toUpperCase());
      setInMultiplayer(true);
    }
  }, []);

  const handleChangePlayerName = useCallback((name: string) => {
    setPlayerName(name);
    try {
      localStorage.setItem(PLAYER_NAME_KEY, name);
    } catch {
      // ignore
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    sound.setMuted(next);
    setMuted(next);
  }, [muted]);

  const startSession = useCallback((nextConfig: GameConfig) => {
    const nextDeck = buildShuffledDeck(nextConfig);
    if (nextDeck.length === 0) return;

    sound.playStart();
    setConfig(nextConfig);
    setDeck(nextDeck);
    setRoundIndex(0);
    setScore(0);
    setTeamScores(nextConfig.teamNames.map(() => 0));
    setStreak(0);
    setBestRunStreak(0);
    setRecords([]);
    setIsNewBest(false);
    setGameState('PLAYING');
  }, []);

  const handleRoundComplete = useCallback(
    (record: RoundRecord) => {
      setRecords((prev) => [...prev, record]);
      if (record.correct) {
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        setBestRunStreak((prev) => Math.max(prev, nextStreak));
        setScore((prev) => prev + record.pointsEarned);
        if (record.winningTeamIndex !== undefined) {
          setTeamScores((prev) =>
            prev.map((s, idx) => (idx === record.winningTeamIndex ? s + record.pointsEarned : s))
          );
        }
      } else {
        setStreak(0);
      }
      setGameState('ROUND_SUMMARY');
    },
    [streak]
  );

  const handleNextRound = useCallback(() => {
    if (roundIndex + 1 >= deck.length) {
      sound.playVictory();
      if (config.mode === 'solo') {
        const prevBest = stats.bestScore;
        const correctCount = records.filter((r) => r.correct).length;
        const nextStats = saveGameStats(score, bestRunStreak, correctCount, records.length);
        setStats(nextStats);
        setIsNewBest(score > prevBest && score > 0);
      }
      setGameState('GAME_OVER');
    } else {
      setRoundIndex((prev) => prev + 1);
      setGameState('PLAYING');
    }
  }, [roundIndex, deck.length, config.mode, stats.bestScore, records, score, bestRunStreak]);

  // Resume from Pause on Esc
  useEffect(() => {
    if (gameState !== 'PAUSED') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setGameState('PLAYING');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gameState]);

  const handleExitMultiplayer = useCallback(() => {
    setInMultiplayer(false);
    setInitialRoomCode('');
    if (window.location.search.includes('room=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  return (
    <>
      {inMultiplayer ? (
        <MultiplayerView
          initialRoomCode={initialRoomCode}
          playerName={playerName}
          onChangePlayerName={handleChangePlayerName}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenLeaderboard={(g) => setLeaderboardGenre(g ?? 'All')}
          onExit={handleExitMultiplayer}
        />
      ) : gameState === 'TITLE_MENU' ? (
        <TitleScreen
          config={config}
          stats={stats}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenLeaderboard={() => setLeaderboardGenre('All')}
          onOpenMultiplayer={() => setInMultiplayer(true)}
          onStart={startSession}
        />
      ) : gameState === 'GAME_OVER' ? (
        <GameOverModal
          mode={config.mode}
          score={score}
          genres={config.genres}
          difficulty={config.difficulty}
          teamNames={config.teamNames}
          teamScores={teamScores}
          bestRunStreak={bestRunStreak}
          records={records}
          stats={stats}
          isNewBest={isNewBest}
          playerName={playerName}
          onChangePlayerName={handleChangePlayerName}
          onOpenLeaderboard={(g) => setLeaderboardGenre(g ?? 'All')}
          onPlayAgain={() => startSession(config)}
          onMainMenu={() => setGameState('TITLE_MENU')}
        />
      ) : (
        <>
          <GamePlay
            config={config}
            deck={deck}
            gameState={gameState}
            roundIndex={roundIndex}
            score={score}
            teamScores={teamScores}
            streak={streak}
            muted={muted}
            onToggleMute={handleToggleMute}
            onPause={() => setGameState('PAUSED')}
            onRoundComplete={handleRoundComplete}
            onNextRound={handleNextRound}
          />
          {gameState === 'PAUSED' && (
            <PauseModal
              roundIndex={roundIndex}
              totalRounds={deck.length}
              score={score}
              onResume={() => setGameState('PLAYING')}
              onRestart={() => startSession(config)}
              onQuit={() => setGameState('TITLE_MENU')}
            />
          )}
        </>
      )}

      {leaderboardGenre !== null && (
        <LeaderboardModal
          initialGenre={leaderboardGenre}
          onClose={() => setLeaderboardGenre(null)}
        />
      )}
    </>
  );
}

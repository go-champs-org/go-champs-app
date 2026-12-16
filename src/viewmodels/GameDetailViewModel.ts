import { useEffect, useMemo, useState } from 'react';
import { AppError } from '../core/errors/AppError';
import { container } from '../di/container';
import { BASKETBALL_5X5, pollsLiveBoxScore, rankRows, withLiveStats } from '../domain/usecases/shared/boxScore';
import { isLiveGame, livePeriodLabel, LiveScore, showsScore } from '../domain/usecases/shared/liveScore';
import { readPlaneClockLabel } from '../domain/usecases/shared/readPlane';
import { gameDetails } from '../domain/usecases/shared/gameDetails';
import { gameLeaders } from '../domain/usecases/shared/gameLeaders';
import { gameOverviewSection, isWalkover } from '../domain/usecases/shared/gameOverviewSection';
import { teamComparison } from '../domain/usecases/shared/teamComparison';
import { LivePlayRow } from '../domain/usecases/shared/livePlays';
import { GameBoxScore, GameOverview } from '../models/GameDetail';
import { useLiveGame } from './LiveScoreViewModel';
import { useLoadRequest } from './useLoadRequest';

export type GamePlayByPlay =
  | { kind: 'live'; rows: LivePlayRow[] | null }
  | { kind: 'finished'; webUrl: string };

const messageFromError = (error: unknown, fallback: string) =>
  error instanceof AppError ? error.message : fallback;

export const useGameDetailViewModel = (gameId: string, apiBaseUrl?: string) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [overview, setOverview] = useState<GameOverview | null>(null);

  const { request, refreshing, refreshError, retry, refresh, settleRefresh } = useLoadRequest(
    `${gameId}|${apiBaseUrl ?? ''}`
  );

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      if (!request.refresh) {
        setLoading(true);
        setError(null);
      }
      try {
        const next = await container.getGameOverview.execute(gameId, apiBaseUrl);
        if (!mounted) return;
        setOverview(next);
        if (request.refresh) settleRefresh(false);
      } catch (requestError) {
        if (!mounted) return;
        // A failed refresh keeps the game on screen.
        if (request.refresh) {
          settleRefresh(true);
          return;
        }
        setOverview(null);
        setError(messageFromError(requestError, 'Não foi possível carregar o detalhe do jogo.'));
      } finally {
        if (mounted) setLoading(false);
      }
    };
    void load();
    return () => { mounted = false; };
  }, [apiBaseUrl, gameId, request, settleRefresh]);

  const game = overview?.game ?? null;
  // One poll feeds the score, the period and the box score, like the public
  // site's live game store.
  const recordingPlatform = overview?.recordingPlatform ?? 'scoreboard';
  const live = useLiveGame(gameId, isLiveGame(game?.live_state), apiBaseUrl, {
    recordingPlatform,
    sportSlug: overview?.sportSlug,
    regulationPeriods: overview?.regulationPeriods,
    // The game screen alone holds the live socket.
    transport: 'live',
  });

  const boxScore = useMemo((): GameBoxScore | null => {
    const saved = overview?.boxScore;
    if (!overview || !saved) return null;
    const liveBoxScore = pollsLiveBoxScore(overview.game.live_state, overview.liveSiteUpdate) ? live?.boxScore : null;
    return {
      ...saved,
      // The Read Plane names its own columns (5x5 folds the three foul types
      // into one); the scoreboard fills the saved ones.
      columns: liveBoxScore?.columns ?? saved.columns,
      home: liveBoxScore
        ? withLiveStats(saved.home, liveBoxScore.home, saved.ranking)
        : { ...saved.home, rows: rankRows(saved.home.rows, saved.ranking) },
      away: liveBoxScore
        ? withLiveStats(saved.away, liveBoxScore.away, saved.ranking)
        : { ...saved.away, rows: rankRows(saved.away.rows, saved.ranking) },
    };
  }, [overview, live?.boxScore]);

  // The scoreboard knows a game ended before the API does.
  const isLive = isLiveGame(game?.live_state) && !live?.ended;
  // A game still to be played carries 0 x 0 as a default, not a result.
  const score: LiveScore | null = game && showsScore(game)
    ? live?.score ?? { homeScore: game.home_score, awayScore: game.away_score }
    : null;
  // Only basketball 5x5 has periods the header can name. The Read Plane's
  // clock also stands on its own, which a 3x3 game with one period needs.
  const scoreboardPeriod = overview?.sportSlug === BASKETBALL_5X5
    ? livePeriodLabel(live?.period ?? null, live?.timeLeft ?? null)
    : null;
  const readPlanePeriod = live ? readPlaneClockLabel(live, overview?.sportSlug) : null;
  const periodLabel = isLive ? (recordingPlatform === 'play' ? readPlanePeriod : scoreboardPeriod) : null;

  // The score by period and the highlights: a finished game's, or a live Play
  // game's off the Read Plane.
  const livePeriods = live?.periodScores ?? null;
  const overviewSection = useMemo(
    () =>
      overview
        ? gameOverviewSection({
            sportSlug: overview.sportSlug,
            game: overview.game,
            isLive,
            boxScore,
            regulationPeriods: overview.regulationPeriods,
            livePeriodScores: livePeriods,
          })
        : null,
    [overview, isLive, boxScore, livePeriods]
  );

  const walkover = game ? isWalkover(game) : false;

  // How the teams compare, from the box score's totals, live ones included.
  const comparison = useMemo(
    () => (overview && boxScore && !walkover ? teamComparison(overview.sportSlug, boxScore.home.totals, boxScore.away.totals) : null),
    [overview, boxScore, walkover]
  );

  // Who led each team, from the same rows as the box score.
  const leaders = useMemo(
    () => (overview && boxScore && !walkover ? gameLeaders(overview.sportSlug, boxScore.home.rows, boxScore.away.rows) : null),
    [overview, boxScore, walkover]
  );

  // The game info and the officials: every game has them, scheduled ones too.
  const details = useMemo(() => (game ? gameDetails(game) : null), [game]);

  // A game with a box score splits into a summary and a statistics tab, a
  // live one from its first statistics. One still to be played, or a
  // walkover, shows its summary on its own under the score card, as the
  // public game page does.
  const hasTabs = Boolean(boxScore) && !walkover;

  const livePlays = live?.plays ?? null;
  // The "Jogadas" tab, for a game the Play client records (GC-488): live, the
  // play-by-play the Read Plane's socket pushes, null while it is polled; once
  // over, a link to the public game page, which reads the sealed one.
  const playByPlay = useMemo((): GamePlayByPlay | null => {
    if (!hasTabs || recordingPlatform !== 'play' || !game) return null;
    if (isLive) return { kind: 'live', rows: livePlays };
    return showsScore(game) && game.web_url ? { kind: 'finished', webUrl: game.web_url } : null;
  }, [hasTabs, recordingPlatform, game, isLive, livePlays]);

  return {
    loading,
    error,
    game,
    boxScore,
    overviewSection,
    leaders,
    comparison,
    details,
    hasTabs,
    playByPlay,
    regulationPeriods: overview?.regulationPeriods ?? 4,
    isLive,
    score,
    periodLabel,
    retry,
    refreshing,
    refreshError,
    refresh,
  };
};

import { GameBoxScore, GameDetail } from '../../../models/GameDetail';
import { gameHighlights, GameHighlight, HIGHLIGHT_SPORTS } from './gameHighlights';
import { periodScoreTable, PeriodScoreTable } from './periodScores';

// What the game screen opens with under the score for a finished game: the
// score by period and the standout athletes. Same rule as the public game
// page (go-champs-web GameOverview): both or neither.

export type GameOverviewSection = {
  periodTable: PeriodScoreTable;
  highlights: GameHighlight[];
};

const WALKOVERS = ['home_team_walkover', 'away_team_walkover'];

// A walkover is awarded, not played: nobody led or compared anything.
export const isWalkover = (game: Pick<GameDetail, 'result_type'>): boolean => WALKOVERS.includes(game.result_type || '');

type Sources = {
  sportSlug: string;
  game: Pick<GameDetail, 'result_type' | 'period_scores'>;
  isLive: boolean;
  boxScore: GameBoxScore | null;
  regulationPeriods: number;
};

// They tell how a game went and who decided it, so a game still in play has
// neither, nor does a walkover, which nobody played. One without the other
// shows neither either, as on the web.
export const gameOverviewSection = ({ sportSlug, game, isLive, boxScore, regulationPeriods }: Sources): GameOverviewSection | null => {
  if (!HIGHLIGHT_SPORTS.includes(sportSlug) || isLive || isWalkover(game)) return null;

  const periodTable = periodScoreTable(game.period_scores, regulationPeriods);
  const highlights = boxScore ? gameHighlights(sportSlug, boxScore.home.rows, boxScore.away.rows) : [];

  return periodTable && highlights.length > 0 ? { periodTable, highlights } : null;
};

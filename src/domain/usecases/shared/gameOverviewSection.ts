import { GameBoxScore, GameDetail } from '../../../models/GameDetail';
import { gameHighlights, GameHighlight, HIGHLIGHT_SPORTS } from './gameHighlights';
import { PeriodScoreEntry, periodScoreTable, PeriodScoreTable } from './periodScores';

// What the game screen's summary opens with: the score by period and the
// standout athletes. Same rule as the public game page (go-champs-web
// GameOverview): both or neither. A finished game's score by period is the
// go-champs-api's; a live Play game's is the Read Plane's (GC-487).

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
  // A live game's score by period, which only the Read Plane serves: absent
  // for a game the scoreboard records, null while the Read Plane serves none.
  livePeriodScores?: PeriodScoreEntry[] | null;
};

// They tell how a game went and who led it; a walkover, which nobody played,
// has neither. A live game has them only while the Read Plane serves its
// score by period; its highlights read the live box score. One without the
// other shows neither, as on the web.
export const gameOverviewSection = ({
  sportSlug,
  game,
  isLive,
  boxScore,
  regulationPeriods,
  livePeriodScores,
}: Sources): GameOverviewSection | null => {
  if (!HIGHLIGHT_SPORTS.includes(sportSlug) || isWalkover(game)) return null;

  const periodTable = periodScoreTable(isLive ? livePeriodScores : game.period_scores, regulationPeriods);
  const highlights = boxScore ? gameHighlights(sportSlug, boxScore.home.rows, boxScore.away.rows) : [];

  return periodTable && highlights.length > 0 ? { periodTable, highlights } : null;
};

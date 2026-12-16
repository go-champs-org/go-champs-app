// One period's score: the go-champs-api's (GameDetail's PeriodScore), or a
// live game's, where a period not started yet has none (null on both sides).
export type PeriodScoreEntry = {
  period: number;
  home: number | null;
  away: number | null;
};

// The score by period as a table: one column per period played, the
// tournament's regulation periods first and every period after them an
// overtime, then the total. Same table as the public game page (go-champs-web
// apps/public/src/games/periodScores.ts).

// The go-champs-api's own default: four quarters.
export const DEFAULT_REGULATION_PERIODS = 4;

export type PeriodScoreSide = {
  // Null for a live game's period not started yet, drawn as a dash.
  scores: (number | null)[];
  total: number;
};

export type PeriodScoreTable = {
  // One header per period, then the total's: "1º", "2º", …, "P1", "T".
  headers: string[];
  home: PeriodScoreSide;
  away: PeriodScoreSide;
};

export const regulationPeriodsOf = (periods: number | null | undefined): number =>
  periods && periods > 0 ? periods : DEFAULT_REGULATION_PERIODS;

const periodHeader = (period: number, regulationPeriods: number): string =>
  period > regulationPeriods ? `P${period - regulationPeriods}` : `${period}º`;

const side = (scores: (number | null)[]): PeriodScoreSide => ({
  scores,
  total: scores.reduce<number>((sum, score) => sum + (score ?? 0), 0),
});

// Null when the game has no score by period: the screen then shows no table.
export const periodScoreTable = (
  periodScores: PeriodScoreEntry[] | null | undefined,
  regulationPeriods: number
): PeriodScoreTable | null => {
  if (!periodScores || periodScores.length === 0) return null;
  const sorted = [...periodScores].sort((a, b) => a.period - b.period);

  return {
    headers: [...sorted.map(({ period }) => periodHeader(period, regulationPeriods)), 'T'],
    home: side(sorted.map(({ home }) => home)),
    away: side(sorted.map(({ away }) => away)),
  };
};

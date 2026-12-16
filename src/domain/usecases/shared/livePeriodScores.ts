import { ReadPlaneGameResponse, ReadPlanePeriodScore } from '../../../models/ReadPlaneGame';
import { PeriodScoreEntry } from './periodScores';

// The score by period of a game still in play, as the Read Plane serves it
// (GC-487, Read contract "Score by period"): folded with the fold the sealed
// bundle is written from, so the live table is the one the game will seal and
// the one the go-champs-api keeps once it is over. The poll and the socket
// both carry it. Same reading as go-champs-web
// apps/public/src/games/livePeriodScores.ts.
//
// The Read Plane lists the periods a play happened in; a live game shows
// every regulation period from the start. A period the clock has reached with
// nothing scored yet is 0; one it has not reached is not started (null, a
// dash). An overtime shows once the game reaches it.

const scoresOf = ({ home, away }: ReadPlanePeriodScore) => ({ home: Number(home) || 0, away: Number(away) || 0 });

// The period the clock has reached: not the one it rests in before its first
// start (before tip-off, or once the table moved it on).
const clockPeriod = (response: ReadPlaneGameResponse): number => {
  const clock = response.clock;
  if (!clock) return 0;
  return clock.state === 'period_not_started' ? clock.period - 1 : clock.period;
};

const periodScore = (period: number, served: Map<number, ReadPlanePeriodScore>, reached: number): PeriodScoreEntry => {
  const score = served.get(period);
  if (score) return { period, ...scoresOf(score) };
  return period <= reached ? { period, home: 0, away: 0 } : { period, home: null, away: null };
};

// Null when the game cannot be split by period, or from a Read Plane that
// serves no score by period: the summary then shows no table.
export const livePeriodScores = (response: ReadPlaneGameResponse, regulationPeriods: number): PeriodScoreEntry[] | null => {
  const served = response.period_scores;
  if (!served) return null;
  const reached = Math.max(clockPeriod(response), ...served.map(({ period }) => period));
  const byPeriod = new Map(served.map((score) => [score.period, score]));
  const last = Math.max(regulationPeriods, reached);
  return Array.from({ length: last }, (_unused, index) => periodScore(index + 1, byPeriod, reached));
};

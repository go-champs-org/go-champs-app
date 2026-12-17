import { readPlaneGame } from '../../../../test/fixtures/readPlaneFixtures';
import { livePeriodScores } from '../livePeriodScores';

const game = (periodScores: unknown, clock: object | null = { period: 2, remaining_ms: 300000, running: true, state: 'live' }) =>
  readPlaneGame({ period_scores: periodScores as never, clock: clock as never });

describe('livePeriodScores', () => {
  it('shows every regulation period: a reached one scored or 0, one not reached a dash', () => {
    expect(livePeriodScores(game([{ period: 1, home: '12', away: '9' }]), 4)).toEqual([
      { period: 1, home: 12, away: 9 },
      { period: 2, home: 0, away: 0 },
      { period: 3, home: null, away: null },
      { period: 4, home: null, away: null },
    ]);
  });

  it('does not count the period the clock rests in before its first start', () => {
    const table = livePeriodScores(game([], { period: 1, remaining_ms: 600000, running: false, state: 'period_not_started' }), 4);
    expect(table?.map(({ home }) => home)).toEqual([null, null, null, null]);
    const next = livePeriodScores(
      game([{ period: 1, home: '20', away: '18' }], { period: 2, remaining_ms: 600000, running: false, state: 'period_not_started' }),
      4
    );
    expect(next?.slice(0, 2)).toEqual([
      { period: 1, home: 20, away: 18 },
      { period: 2, home: null, away: null },
    ]);
  });

  it('adds an overtime once the game reaches it, and reads a period scored in past the clock', () => {
    expect(livePeriodScores(game([], { period: 5, remaining_ms: 1000, running: true, state: 'live' }), 4)).toHaveLength(5);
    expect(livePeriodScores(game([{ period: 3, home: '2', away: '0' }], null), 4)?.slice(0, 3).map(({ home }) => home)).toEqual([0, 0, 2]);
  });

  it('reads nothing from a Read Plane that serves no score by period', () => {
    expect(livePeriodScores(game(null), 4)).toBeNull();
    expect(livePeriodScores(game(undefined), 4)).toBeNull();
  });
});

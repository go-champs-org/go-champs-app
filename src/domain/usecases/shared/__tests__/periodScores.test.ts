import { periodScoreTable, regulationPeriodsOf } from '../periodScores';

describe('periodScoreTable', () => {
  it('lays out each period, then the total', () => {
    const table = periodScoreTable(
      [
        { period: 1, home: 20, away: 18 },
        { period: 2, home: 17, away: 22 },
        { period: 3, home: 19, away: 12 },
        { period: 4, home: 13, away: 13 },
      ],
      4
    );

    expect(table).toEqual({
      headers: ['1º', '2º', '3º', '4º', 'T'],
      home: { scores: [20, 17, 19, 13], total: 69 },
      away: { scores: [18, 22, 12, 13], total: 65 },
    });
  });

  it('names every period after the regulation ones an overtime', () => {
    const table = periodScoreTable(
      [
        { period: 1, home: 10, away: 10 },
        { period: 2, home: 10, away: 10 },
        { period: 3, home: 5, away: 3 },
        { period: 4, home: 4, away: 4 },
      ],
      2
    );

    expect(table?.headers).toEqual(['1º', '2º', 'P1', 'P2', 'T']);
  });

  it('orders the periods however the API sends them', () => {
    const table = periodScoreTable(
      [
        { period: 2, home: 7, away: 1 },
        { period: 1, home: 3, away: 5 },
      ],
      4
    );

    expect(table?.home.scores).toEqual([3, 7]);
    expect(table?.away.scores).toEqual([5, 1]);
  });

  it('has no table for a game without a score by period', () => {
    expect(periodScoreTable(null, 4)).toBeNull();
    expect(periodScoreTable(undefined, 4)).toBeNull();
    expect(periodScoreTable([], 4)).toBeNull();
  });
});

describe('regulationPeriodsOf', () => {
  it('reads the tournament setting, four quarters when it has none', () => {
    expect(regulationPeriodsOf(2)).toBe(2);
    expect(regulationPeriodsOf(null)).toBe(4);
    expect(regulationPeriodsOf(undefined)).toBe(4);
    expect(regulationPeriodsOf(0)).toBe(4);
  });
});

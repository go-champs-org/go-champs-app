import { teamComparison } from '../teamComparison';

describe('teamComparison', () => {
  it('compares the nine statistics in order, with each side share of the bar', () => {
    const rows = teamComparison('basketball_5x5', { points: '72', rebounds: '30', fouls_personal: '15' }, { points: '68.0', rebounds: '10' });
    expect(rows?.map((row) => row.stat)).toEqual([
      'points',
      'rebounds_offensive',
      'rebounds_defensive',
      'rebounds',
      'assists',
      'steals',
      'blocks',
      'turnovers',
      'fouls_personal',
    ]);
    expect(rows?.[0]).toEqual({ stat: 'points', label: 'Pontos', home: 72, away: 68, homeShare: 51.42857142857142 });
    expect(rows?.[3]).toMatchObject({ home: 30, away: 10, homeShare: 75 });
    expect(rows?.[1]).toMatchObject({ home: 0, away: 0, homeShare: 50 });
  });

  it('adds the bench points when a side recorded them', () => {
    const rows = teamComparison('basketball_5x5', { points: '10', bench_points: '4' }, { points: '8' });
    expect(rows?.[rows.length - 1]).toMatchObject({ stat: 'bench_points', label: 'Pontos do banco', home: 4, away: 0 });
  });

  it('reads the fouls the Read Plane counts as one statistic', () => {
    const rows = teamComparison('basketball_5x5', { points: '2', fouls: '3' }, { points: '0', fouls: '1' });
    expect(rows?.find((row) => row.stat === 'fouls_personal')).toMatchObject({ home: 3, away: 1 });
  });

  it('has nothing to compare before anything is recorded, or outside basketball 5x5', () => {
    expect(teamComparison('basketball_5x5', {}, { points: '0' })).toBeNull();
    expect(teamComparison('basketball_3x3', { points: '21' }, { points: '17' })).toBeNull();
  });
});

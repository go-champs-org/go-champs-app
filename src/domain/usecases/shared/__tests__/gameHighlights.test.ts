import { BoxScoreRow } from '../../../../models/GameDetail';
import { GameHighlight, gameHighlights, highlightValue } from '../gameHighlights';

const player = (playerId: string, stats: Record<string, string>): BoxScoreRow => ({ playerId, name: playerId, stats });

const summary = (home: BoxScoreRow[], away: BoxScoreRow[]) =>
  gameHighlights('basketball_5x5', home, away).map(({ stat, player: { playerId }, team, value }) => ({
    stat,
    player: playerId,
    team,
    value,
  }));

describe('gameHighlights', () => {
  it('names the top scorer, rebounder and passer across both teams', () => {
    const home = [
      player('ana', { points: '24', rebounds: '3', assists: '2' }),
      player('bia', { points: '12', rebounds: '11', assists: '1' }),
    ];
    const away = [player('cris', { points: '18', rebounds: '4', assists: '9' })];

    expect(summary(home, away)).toEqual([
      { stat: 'points', player: 'ana', team: 'home', value: 24 },
      { stat: 'rebounds', player: 'bia', team: 'home', value: 11 },
      { stat: 'assists', player: 'cris', team: 'away', value: 9 },
    ]);
  });

  it('lets one athlete lead more than one statistic', () => {
    const home = [player('ana', { points: '30', rebounds: '12', assists: '10' })];

    expect(summary(home, []).map(({ player: id }) => id)).toEqual(['ana', 'ana', 'ana']);
  });

  it('shows the scorer, efficiency and plus-minus when nobody recorded a rebound or an assist', () => {
    const home = [
      player('ana', { points: '9', efficiency: '7', plus_minus: '-3' }),
      player('bia', { points: '6', efficiency: '8', plus_minus: '2' }),
    ];
    const away = [player('cris', { points: '8', efficiency: '5', plus_minus: '4' })];

    expect(summary(home, away)).toEqual([
      { stat: 'points', player: 'ana', team: 'home', value: 9 },
      { stat: 'efficiency', player: 'bia', team: 'home', value: 8 },
      { stat: 'plus_minus', player: 'cris', team: 'away', value: 4 },
    ]);
  });

  it('keeps the counting highlights when only one of rebounds or assists was recorded', () => {
    expect(summary([player('ana', { points: '10', rebounds: '5' })], []).map(({ stat }) => stat)).toEqual([
      'points',
      'rebounds',
    ]);
  });

  it('leaves out a signed statistic the box score does not carry', () => {
    expect(summary([player('ana', { points: '9', efficiency: '7' })], []).map(({ stat }) => stat)).toEqual([
      'points',
      'efficiency',
    ]);
  });

  it('breaks a tie by efficiency, then keeps the box score order, home side first', () => {
    const home = [player('ana', { points: '20', efficiency: '10' }), player('bia', { points: '20', efficiency: '18' })];
    const away = [player('cris', { points: '20', efficiency: '18' })];

    expect(summary(home, away)[0].player).toBe('bia');
  });

  it('shows a 3x3 game the top scorer, two-pointers and plus-minus', () => {
    const home = [
      player('ana', { points: '9', two_point_made: '2', plus_minus: '-1' }),
      player('bia', { points: '6', two_point_made: '3', plus_minus: '4' }),
    ];

    expect(gameHighlights('basketball_3x3', home, []).map(({ stat, player: { playerId } }) => [stat, playerId])).toEqual([
      ['points', 'ana'],
      ['two_point_made', 'bia'],
      ['plus_minus', 'bia'],
    ]);
  });

  it('has none for a sport without highlights', () => {
    expect(gameHighlights('volleyball', [player('ana', { points: '9' })], [])).toEqual([]);
  });

  it('has nothing to show for a game with nothing recorded', () => {
    expect(gameHighlights('basketball_5x5', [player('ana', { points: '0' })], [])).toEqual([]);
  });
});

describe('highlightValue', () => {
  const highlight = (stat: GameHighlight['stat'], value: number): GameHighlight => ({
    stat,
    value,
    player: player('ana', {}),
    team: 'home',
  });

  it('signs a positive plus-minus', () => {
    expect(highlightValue(highlight('plus_minus', 7))).toBe('+7');
    expect(highlightValue(highlight('plus_minus', -2))).toBe('-2');
    expect(highlightValue(highlight('points', 7))).toBe('7');
  });
});

import { gameLeaders } from '../gameLeaders';

const row = (playerId: string, stats: Record<string, string>) => ({ playerId, name: playerId, stats });

describe('gameLeaders', () => {
  it('names the best athlete of each team in points, rebounds and assists', () => {
    const leaders = gameLeaders(
      'basketball_5x5',
      [row('a1', { points: '20.0', rebounds: '3', assists: '7' }), row('a2', { points: '9', rebounds: '11' })],
      [row('b1', { points: '15', rebounds: '4' })]
    );
    expect(leaders?.map(({ stat, home, away }) => [stat, home.value, home.players.map((p) => p.playerId), away.value])).toEqual([
      ['points', 20, ['a1'], 15],
      ['rebounds', 11, ['a2'], 4],
      ['assists', 7, ['a1'], null],
    ]);
  });

  it('lists every athlete tied on the best value', () => {
    const leaders = gameLeaders('basketball_5x5', [row('a1', { points: '8' }), row('a2', { points: '8' })], []);
    expect(leaders?.[0].home.players.map((p) => p.playerId)).toEqual(['a1', 'a2']);
  });

  it('has no leaders before anything is recorded, or outside basketball 5x5', () => {
    expect(gameLeaders('basketball_5x5', [row('a1', { points: '0' })], [])).toBeNull();
    expect(gameLeaders('basketball_3x3', [row('a1', { points: '8' })], [])).toBeNull();
  });
});

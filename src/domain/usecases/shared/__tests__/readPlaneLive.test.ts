import { readPlaneGame, readPlanePlay } from '../../../../test/fixtures/readPlaneFixtures';
import { applyLiveMessage, LIVE_GAP } from '../readPlaneLive';

const play = (id: string, overrides = {}) => readPlanePlay({ operation_id: id, ...overrides });

const snapshot = (seq: number, plays = [play('a'), play('b')], overrides = {}) =>
  JSON.stringify({ type: 'snapshot', ...readPlaneGame({ last_applied_stream_seq: seq }), recorder_presence: 'connected', plays, ...overrides });

const state = (seq: number, base: number, delta: { upsert?: unknown[]; remove?: string[] }, overrides = {}) =>
  JSON.stringify({
    type: 'state',
    ...readPlaneGame({ last_applied_stream_seq: seq }),
    recorder_presence: 'connected',
    plays_delta: { base_seq: base, upsert: delta.upsert ?? [], remove: delta.remove ?? [] },
    ...overrides,
  });

const ids = (game: ReturnType<typeof applyLiveMessage>) =>
  game && game !== LIVE_GAP ? game.plays?.map((entry) => entry.operation_id) : game;

describe('applyLiveMessage', () => {
  it('reads a snapshot as the whole game, without its message fields', () => {
    const game = applyLiveMessage(null, snapshot(10));
    expect(ids(game)).toEqual(['a', 'b']);
    expect(game).not.toHaveProperty('type');
    expect(game).not.toHaveProperty('recorder_presence');
    expect(game).toMatchObject({ last_applied_stream_seq: 10, game_status: 'recording' });
  });

  it('replaces what it holds with a snapshot, however far behind', () => {
    const before = applyLiveMessage(null, snapshot(10));
    expect(ids(applyLiveMessage(before as never, snapshot(50, [play('z')])))).toEqual(['z']);
  });

  it('removes, replaces in place and appends, in that order', () => {
    const before = applyLiveMessage(null, snapshot(10, [play('a'), play('b'), play('c')]));
    const after = applyLiveMessage(
      before as never,
      state(11, 10, { remove: ['a'], upsert: [play('b', { points: '3' }), play('d')] })
    );
    expect(ids(after)).toEqual(['b', 'c', 'd']);
    expect(after !== LIVE_GAP && after?.plays?.[0].points).toBe('3');
    expect(after).toMatchObject({ last_applied_stream_seq: 11 });
    expect(after).not.toHaveProperty('plays_delta');
  });

  it('calls a state that does not follow the last applied a gap', () => {
    const before = applyLiveMessage(null, snapshot(10));
    expect(applyLiveMessage(before as never, state(13, 12, {}))).toBe(LIVE_GAP);
  });

  it('calls a state with nothing to apply it to a gap: a poll carries no plays', () => {
    expect(applyLiveMessage(readPlaneGame({ last_applied_stream_seq: 10 }), state(11, 10, {}))).toBe(LIVE_GAP);
    expect(applyLiveMessage(null, state(11, 10, {}))).toBe(LIVE_GAP);
  });

  it.each(['pong', 'not json {', JSON.stringify({ type: 'other' }), 'null'])('ignores %s', (raw) => {
    expect(applyLiveMessage(null, raw)).toBeNull();
  });
});

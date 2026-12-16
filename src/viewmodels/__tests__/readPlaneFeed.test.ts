import { AppState, AppStateStatus } from 'react-native';
import { container } from '../../di/container';
import { API_CONFIG } from '../../core/config/apiConfig';
import { readPlaneGame, readPlanePlay } from '../../test/fixtures/readPlaneFixtures';
import { resetReadPlaneFeeds, subscribeReadPlaneGame } from '../readPlaneFeed';

jest.mock('../../di/container', () => ({ container: { getReadPlaneGame: { execute: jest.fn() } } }));

const execute = container.getReadPlaneGame.execute as jest.Mock;
const BASE = 'https://play-read.go-champs.com';

const updated = (overrides = {}, etag: string | null = '"1-1"') => ({ status: 'updated', game: readPlaneGame(overrides), etag });
const unchanged = { status: 'unchanged' };

// Let pending promises settle, then move the clock on.
const settle = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};
const advance = async (ms: number) => {
  jest.advanceTimersByTime(ms);
  await settle();
};

let appStateHandlers: ((state: AppStateStatus) => void)[] = [];
const setAppState = async (state: AppStateStatus) => {
  Object.defineProperty(AppState, 'currentState', { value: state, configurable: true });
  appStateHandlers.forEach((handler) => handler(state));
  await settle();
};

describe('readPlaneFeed', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    execute.mockReset();
    appStateHandlers = [];
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      appStateHandlers.push(handler as (state: AppStateStatus) => void);
      return { remove: () => { appStateHandlers = appStateHandlers.filter((entry) => entry !== handler); } };
    });
  });

  afterEach(() => {
    resetReadPlaneFeeds();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('polls a game every five seconds, never faster', async () => {
    execute.mockResolvedValue(updated());
    const listener = jest.fn();
    subscribeReadPlaneGame(BASE, 'game-1', listener);
    await settle();
    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith(BASE, 'game-1', null);
    await advance(4999);
    expect(execute).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('shares one poll between every subscriber of the same game', async () => {
    execute.mockResolvedValue(updated({ last_applied_stream_seq: 2 }));
    const card = jest.fn();
    const otherCard = jest.fn();
    subscribeReadPlaneGame(BASE, 'game-1', card);
    subscribeReadPlaneGame(BASE, 'game-1', otherCard);
    await settle();
    await advance(5000);
    expect(execute).toHaveBeenCalledTimes(2);
    expect(card).toHaveBeenCalledTimes(2);
    expect(otherCard).toHaveBeenCalledTimes(2);
  });

  it('asks with the last ETag and leaves every subscriber alone on a 304', async () => {
    execute.mockResolvedValueOnce(updated({}, '"1-7"')).mockResolvedValueOnce(unchanged);
    const listener = jest.fn();
    subscribeReadPlaneGame(BASE, 'game-1', listener);
    await settle();
    await advance(5000);
    expect(execute).toHaveBeenLastCalledWith(BASE, 'game-1', '"1-7"');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('keeps what it has when a poll fails, and tries again on the next one', async () => {
    execute.mockResolvedValueOnce(updated()).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(updated({ game_status: 'recording' }));
    const listener = jest.fn();
    subscribeReadPlaneGame(BASE, 'game-1', listener);
    await settle();
    await advance(5000);
    expect(listener).toHaveBeenCalledTimes(1);
    await advance(5000);
    expect(execute).toHaveBeenCalledTimes(3);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('keeps polling a game under review and stops once it is finished', async () => {
    execute
      .mockResolvedValueOnce(updated({ game_status: 'under_review' }))
      .mockResolvedValueOnce(updated({ game_status: 'finished' }));
    const listener = jest.fn();
    subscribeReadPlaneGame(BASE, 'game-1', listener);
    await settle();
    await advance(5000);
    await advance(20000);
    expect(execute).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ game_status: 'finished' }), null);
  });

  it('pauses in the background and fetches at once on coming back', async () => {
    execute.mockResolvedValue(updated());
    subscribeReadPlaneGame(BASE, 'game-1', jest.fn());
    await settle();
    await setAppState('background');
    await advance(30000);
    expect(execute).toHaveBeenCalledTimes(1);
    await setAppState('active');
    expect(execute).toHaveBeenCalledTimes(2);
    await advance(5000);
    expect(execute).toHaveBeenCalledTimes(3);
  });

  it('never sends a second request while one is out', async () => {
    let answer: (value: unknown) => void = () => undefined;
    execute.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; })).mockResolvedValue(updated());
    subscribeReadPlaneGame(BASE, 'game-1', jest.fn());
    await settle();
    await setAppState('background');
    await setAppState('active');
    expect(execute).toHaveBeenCalledTimes(1);
    answer(updated());
    await settle();
    await advance(5000);
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('waits for the request a stopped feed left out instead of sending one beside it', async () => {
    let answer: (value: unknown) => void = () => undefined;
    execute.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; })).mockResolvedValue(unchanged);
    const unsubscribe = subscribeReadPlaneGame(BASE, 'game-1', jest.fn());
    await settle();
    unsubscribe();
    const listener = jest.fn();
    subscribeReadPlaneGame(BASE, 'game-1', listener);
    await settle();
    expect(execute).toHaveBeenCalledTimes(1);
    answer(updated({ last_applied_stream_seq: 9 }));
    await settle();
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ last_applied_stream_seq: 9 }), null);
    await advance(5000);
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('stops polling once the last subscriber leaves, and hands the next one the last projection at once', async () => {
    execute.mockResolvedValueOnce(updated({ last_applied_stream_seq: 3 }, '"1-3"')).mockResolvedValue(unchanged);
    const unsubscribe = subscribeReadPlaneGame(BASE, 'game-1', jest.fn());
    await settle();
    unsubscribe();
    await advance(30000);
    expect(execute).toHaveBeenCalledTimes(1);

    const listener = jest.fn();
    subscribeReadPlaneGame(BASE, 'game-1', listener);
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ last_applied_stream_seq: 3 }), null);
    await settle();
    expect(execute).toHaveBeenCalledTimes(2);
    expect(execute).toHaveBeenLastCalledWith(BASE, 'game-1', '"1-3"');
  });

  it('keeps games apart', async () => {
    execute.mockResolvedValue(updated());
    subscribeReadPlaneGame(BASE, 'game-1', jest.fn());
    subscribeReadPlaneGame(BASE, 'game-2', jest.fn());
    await settle();
    expect(execute).toHaveBeenCalledTimes(2);
    expect(execute).toHaveBeenCalledWith(BASE, 'game-2', null);
  });
});

// A WebSocket the test drives: what the feed opened it with, and the events
// the Read Plane would send.
class FakeSocket {
  static opened: FakeSocket[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  closedWith: number | null = null;

  constructor(
    readonly url: string,
    readonly protocols: string[]
  ) {
    FakeSocket.opened.push(this);
  }

  open() {
    this.onopen?.();
  }

  send(message: object) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }

  // The app closing it: the runtime reports it back.
  close(code: number) {
    this.closedWith = code;
    this.onclose?.({ code });
  }

  // The server or the network closing it.
  drop(code = 1006) {
    this.onclose?.({ code });
  }
}

const latestSocket = () => FakeSocket.opened[FakeSocket.opened.length - 1];

const snapshot = (seq: number, overrides = {}) => ({
  type: 'snapshot',
  ...readPlaneGame({ last_applied_stream_seq: seq }),
  recorder_presence: 'connected',
  plays: [readPlanePlay()],
  ...overrides,
});

const stateMessage = (seq: number, base: number, upsert = [] as unknown[], overrides = {}) => ({
  type: 'state',
  ...readPlaneGame({ last_applied_stream_seq: seq }),
  recorder_presence: 'connected',
  plays_delta: { base_seq: base, upsert, remove: [] },
  ...overrides,
});

describe('readPlaneFeed live socket', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    execute.mockReset();
    execute.mockResolvedValue(updated());
    FakeSocket.opened = [];
    appStateHandlers = [];
    Object.defineProperty(globalThis, 'WebSocket', { value: FakeSocket, writable: true, configurable: true });
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      appStateHandlers.push(handler as (state: AppStateStatus) => void);
      return { remove: () => { appStateHandlers = appStateHandlers.filter((entry) => entry !== handler); } };
    });
  });

  afterEach(() => {
    resetReadPlaneFeeds();
    Object.defineProperty(globalThis, 'WebSocket', { value: undefined, writable: true, configurable: true });
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('polls by default, as a card does, and never opens a socket', async () => {
    subscribeReadPlaneGame(BASE, 'game-1', jest.fn());
    await settle();
    expect(execute).toHaveBeenCalledTimes(1);
    expect(FakeSocket.opened).toHaveLength(0);
  });

  it('keeps a polled card apart from the game screen it shares a game with', async () => {
    const card = jest.fn();
    const screen = jest.fn();
    subscribeReadPlaneGame(BASE, 'game-1', card);
    subscribeReadPlaneGame(BASE, 'game-1', screen, 'live');
    await settle();
    expect(execute).toHaveBeenCalledTimes(1);
    expect(FakeSocket.opened).toHaveLength(1);
    latestSocket().send(snapshot(10));
    expect(screen).toHaveBeenLastCalledWith(expect.objectContaining({ plays: expect.any(Array) }), expect.any(Number));
    expect(card).toHaveBeenCalledTimes(1);
    expect(card).toHaveBeenLastCalledWith(expect.not.objectContaining({ plays: expect.anything() }), null);
  });

  it('opens the socket with the key as a subprotocol instead of polling', async () => {
    jest.replaceProperty(API_CONFIG, 'readPlaneKey', 'gck_app');
    subscribeReadPlaneGame(BASE, 'game-1', jest.fn(), 'live');
    await advance(10000);
    expect(execute).not.toHaveBeenCalled();
    expect(FakeSocket.opened).toHaveLength(1);
    expect(latestSocket().url).toBe('wss://play-read.go-champs.com/v1/games/game-1/live');
    expect(latestSocket().protocols).toEqual(['gochamps-live', 'key.gck_app']);
  });

  it('shares one socket between every subscriber and applies the play-by-play difference', async () => {
    const card = jest.fn();
    const detail = jest.fn();
    subscribeReadPlaneGame(BASE, 'game-1', card, 'live');
    subscribeReadPlaneGame(BASE, 'game-1', detail, 'live');
    expect(FakeSocket.opened).toHaveLength(1);
    latestSocket().open();
    latestSocket().send(snapshot(10));
    latestSocket().send(stateMessage(11, 10, [readPlanePlay({ operation_id: 'op-2' })]));
    expect(detail).toHaveBeenLastCalledWith(expect.objectContaining({ last_applied_stream_seq: 11 }), expect.any(Number));
    expect(detail.mock.calls[1][0].plays.map((play: { operation_id: string }) => play.operation_id)).toEqual(['op-1', 'op-2']);
    expect(card).toHaveBeenCalledTimes(2);
  });

  it('stamps each pushed game with when it arrived, for the clock to count down from', async () => {
    jest.setSystemTime(new Date('2026-12-16T18:00:00.000Z'));
    const listener = jest.fn();
    subscribeReadPlaneGame(BASE, 'game-1', listener, 'live');
    latestSocket().send(snapshot(10));
    expect(listener).toHaveBeenLastCalledWith(expect.anything(), Date.parse('2026-12-16T18:00:00.000Z'));
    const late = jest.fn();
    jest.setSystemTime(new Date('2026-12-16T18:00:03.000Z'));
    subscribeReadPlaneGame(BASE, 'game-1', late, 'live');
    expect(late).toHaveBeenCalledWith(expect.anything(), Date.parse('2026-12-16T18:00:00.000Z'));
  });

  it('hands a late subscriber the last game at once', async () => {
    subscribeReadPlaneGame(BASE, 'game-1', jest.fn(), 'live');
    latestSocket().send(snapshot(10));
    const late = jest.fn();
    subscribeReadPlaneGame(BASE, 'game-1', late, 'live');
    expect(late).toHaveBeenCalledWith(expect.objectContaining({ plays: [expect.objectContaining({ operation_id: 'op-1' })] }), expect.any(Number));
  });

  it('reconnects on a gap for a snapshot, keeping what is on screen', async () => {
    const listener = jest.fn();
    subscribeReadPlaneGame(BASE, 'game-1', listener, 'live');
    const first = latestSocket();
    first.open();
    first.send(snapshot(10));
    first.send(stateMessage(13, 12));
    expect(first.closedWith).toBe(1000);
    expect(listener).toHaveBeenCalledTimes(1);
    await advance(1000);
    expect(FakeSocket.opened).toHaveLength(2);
  });

  it('backs off from 1 s to 15 s between reconnects and starts over once a message lands', async () => {
    subscribeReadPlaneGame(BASE, 'game-1', jest.fn(), 'live');
    const delays: number[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      latestSocket().open();
      latestSocket().drop();
      const before = FakeSocket.opened.length;
      let waited = 0;
      while (FakeSocket.opened.length === before) {
        await advance(500);
        waited += 500;
      }
      delays.push(waited);
    }
    expect(delays).toEqual([1000, 2000, 4000, 8000, 15000, 15000]);
    latestSocket().open();
    latestSocket().send(snapshot(10));
    latestSocket().drop();
    await advance(1000);
    expect(FakeSocket.opened).toHaveLength(8);
  });

  it.each([4401, 4429])('falls back to the poll for good when refused with %i', async (code) => {
    const listener = jest.fn();
    subscribeReadPlaneGame(BASE, 'game-1', listener, 'live');
    latestSocket().open();
    latestSocket().drop(code);
    await settle();
    expect(execute).toHaveBeenCalledTimes(1);
    await advance(5000);
    expect(execute).toHaveBeenCalledTimes(2);
    expect(FakeSocket.opened).toHaveLength(1);
    expect(listener).toHaveBeenCalled();
  });

  it('falls back to the poll after three sockets in a row that never open', async () => {
    subscribeReadPlaneGame(BASE, 'game-1', jest.fn(), 'live');
    latestSocket().drop();
    await advance(1000);
    latestSocket().drop();
    await advance(2000);
    expect(execute).not.toHaveBeenCalled();
    latestSocket().drop();
    await settle();
    expect(execute).toHaveBeenCalledTimes(1);
    expect(FakeSocket.opened).toHaveLength(3);
  });

  it('closes in the background and opens again in front', async () => {
    subscribeReadPlaneGame(BASE, 'game-1', jest.fn(), 'live');
    const first = latestSocket();
    first.open();
    await setAppState('background');
    expect(first.closedWith).toBe(1000);
    await advance(30000);
    expect(FakeSocket.opened).toHaveLength(1);
    await setAppState('active');
    expect(FakeSocket.opened).toHaveLength(2);
    expect(execute).not.toHaveBeenCalled();
  });

  it('opens no socket for a feed started in the background until the app comes back', async () => {
    Object.defineProperty(AppState, 'currentState', { value: 'background', configurable: true });
    subscribeReadPlaneGame(BASE, 'game-1', jest.fn(), 'live');
    expect(FakeSocket.opened).toHaveLength(0);
    await setAppState('active');
    expect(FakeSocket.opened).toHaveLength(1);
  });

  it('closes for good once the game is finished', async () => {
    const listener = jest.fn();
    subscribeReadPlaneGame(BASE, 'game-1', listener, 'live');
    const socket = latestSocket();
    socket.open();
    socket.send(snapshot(10, { game_status: 'finished' }));
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ game_status: 'finished' }), expect.any(Number));
    expect(socket.closedWith).toBe(1000);
    await advance(30000);
    expect(FakeSocket.opened).toHaveLength(1);
    expect(execute).not.toHaveBeenCalled();
  });

  it('closes the socket once the last subscriber leaves', async () => {
    const unsubscribe = subscribeReadPlaneGame(BASE, 'game-1', jest.fn(), 'live');
    const socket = latestSocket();
    socket.open();
    unsubscribe();
    expect(socket.closedWith).toBe(1000);
    await advance(30000);
    expect(FakeSocket.opened).toHaveLength(1);
  });

  it('ignores what is not a message', async () => {
    const listener = jest.fn();
    subscribeReadPlaneGame(BASE, 'game-1', listener, 'live');
    latestSocket().onmessage?.({ data: 'pong' });
    expect(listener).not.toHaveBeenCalled();
    expect(latestSocket().closedWith).toBeNull();
  });

  it('polls when the socket cannot even be built', async () => {
    Object.defineProperty(globalThis, 'WebSocket', {
      value: function Broken() {
        throw new Error('no sockets');
      },
      writable: true,
      configurable: true,
    });
    subscribeReadPlaneGame(BASE, 'game-1', jest.fn(), 'live');
    await settle();
    expect(execute).toHaveBeenCalledTimes(1);
  });
});

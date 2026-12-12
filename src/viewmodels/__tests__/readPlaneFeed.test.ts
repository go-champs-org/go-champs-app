import { AppState, AppStateStatus } from 'react-native';
import { container } from '../../di/container';
import { readPlaneGame } from '../../test/fixtures/readPlaneFixtures';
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
    expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ game_status: 'finished' }));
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
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ last_applied_stream_seq: 9 }));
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
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ last_applied_stream_seq: 3 }));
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

import { act, renderHook } from '@testing-library/react-native';
import React from 'react';
import { NavigationContext } from '@react-navigation/native';
import { container } from '../../di/container';
import { readPlaneGame } from '../../test/fixtures/readPlaneFixtures';
import { useLiveGame, useLiveScore } from '../LiveScoreViewModel';
import { resetReadPlaneFeeds } from '../readPlaneFeed';

// The live feed reads whether its screen is in front; outside a navigator it is.
jest.mock('@react-navigation/native', () => ({ NavigationContext: jest.requireActual('react').createContext(undefined) }));
jest.mock('../../di/container', () => ({
  container: { getLiveScore: { execute: jest.fn() }, getReadPlaneGame: { execute: jest.fn() } },
}));

const execute = container.getLiveScore.execute as jest.Mock;
const readPlane = container.getReadPlaneGame.execute as jest.Mock;
const initial = { homeScore: 0, awayScore: 0 };
const update = (homeScore: number, awayScore: number, ended = false) => ({ score: { homeScore, awayScore }, ended });

// Let the pending scoreboard promise settle inside act.
const flush = () => act(async () => { await Promise.resolve(); });
const tick = () => act(async () => { jest.advanceTimersByTime(10000); await Promise.resolve(); });

describe('useLiveScore', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    execute.mockReset();
  });
  afterEach(() => jest.useRealTimers());

  it('polls a live game every ten seconds until the scoreboard reports it ended', async () => {
    execute.mockResolvedValueOnce(update(5, 11)).mockResolvedValueOnce(update(7, 11)).mockResolvedValueOnce(update(80, 70, true));
    const { result } = renderHook(() => useLiveScore('game-1', true, initial));
    await flush();
    expect(result.current).toEqual({ homeScore: 5, awayScore: 11 });
    await tick();
    expect(result.current).toEqual({ homeScore: 7, awayScore: 11 });
    await tick();
    expect(result.current).toEqual({ homeScore: 80, awayScore: 70 });
    await tick();
    expect(execute).toHaveBeenCalledTimes(3);
    expect(execute).toHaveBeenCalledWith('game-1');
  });

  it('keeps the last score when a request fails and tries again', async () => {
    execute.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(update(2, 0));
    const { result } = renderHook(() => useLiveScore('game-1', true, { homeScore: 1, awayScore: 0 }));
    await flush();
    expect(result.current).toEqual({ homeScore: 1, awayScore: 0 });
    await tick();
    expect(result.current).toEqual({ homeScore: 2, awayScore: 0 });
  });

  it.each([
    [false, undefined],
    [true, 'https://go-champs-api-staging.herokuapp.com'],
  ])('never polls when live is %s on %s', async (live, apiBaseUrl) => {
    const { result } = renderHook(() => useLiveScore('game-1', live, initial, apiBaseUrl));
    await tick();
    expect(execute).not.toHaveBeenCalled();
    expect(result.current).toBe(initial);
  });

  it('stops polling once unmounted', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    execute.mockReturnValueOnce(new Promise((done) => { resolve = done; }));
    const { result, unmount } = renderHook(() => useLiveScore('game-1', true, initial));
    unmount();
    await act(async () => { resolve(update(9, 9)); await Promise.resolve(); });
    await tick();
    expect(execute).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(initial);
  });

  it('ignores a failure that lands after unmount', async () => {
    let reject: (reason: unknown) => void = () => undefined;
    execute.mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
    const { unmount } = renderHook(() => useLiveScore('game-1', true, initial));
    await flush();
    unmount();
    await act(async () => { reject(new Error('late')); await Promise.resolve(); });
    await tick();
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('hands back the whole feed and forgets it when the game changes', async () => {
    const full = { ...update(3, 1), period: { type: 'quarter', number: 2 }, timeLeft: '07:32', boxScore: { home: { rows: [], totals: {} }, away: { rows: [], totals: {} } } };
    execute.mockResolvedValueOnce(full).mockReturnValueOnce(new Promise(() => undefined));
    const { result, rerender } = renderHook(({ gameId }: { gameId: string }) => useLiveGame(gameId, true), { initialProps: { gameId: 'game-1' } });
    expect(result.current).toBeNull();
    await flush();
    expect(result.current).toBe(full);
    rerender({ gameId: 'game-2' });
    expect(result.current).toBeNull();
    expect(execute).toHaveBeenLastCalledWith('game-2');
  });
});

describe('useLiveGame from the Read Plane', () => {
  const tickFive = () => act(async () => { jest.advanceTimersByTime(5000); await Promise.resolve(); await Promise.resolve(); });
  const flushAll = () => act(async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); });

  beforeEach(() => {
    jest.useFakeTimers();
    execute.mockReset();
    readPlane.mockReset();
  });
  afterEach(() => {
    resetReadPlaneFeeds();
    jest.useRealTimers();
  });

  it('reads a Play tournament from the Read Plane every five seconds, never from the scoreboard', async () => {
    readPlane
      .mockResolvedValueOnce({ status: 'updated', game: readPlaneGame(), etag: '"1-1"' })
      .mockResolvedValueOnce({ status: 'updated', game: readPlaneGame({ scoreboard: { teams: [{ team_id: 'h', side: 'home', score: '44' }, { team_id: 'a', side: 'away', score: '39' }] } }), etag: '"1-2"' });
    const { result } = renderHook(() => useLiveScore('game-1', true, initial, undefined, 'play'));
    await flushAll();
    expect(result.current).toEqual({ homeScore: 42, awayScore: 39 });
    await tickFive();
    await flushAll();
    expect(result.current).toEqual({ homeScore: 44, awayScore: 39 });
    expect(readPlane).toHaveBeenCalledWith('https://play-read.go-champs.com', 'game-1', null);
    expect(execute).not.toHaveBeenCalled();
  });

  it('reads a staging Play tournament from the staging Read Plane', async () => {
    readPlane.mockResolvedValue({ status: 'updated', game: readPlaneGame(), etag: null });
    renderHook(() => useLiveScore('game-1', true, initial, 'https://go-champs-api-staging.herokuapp.com/v1', 'play'));
    await flushAll();
    expect(readPlane).toHaveBeenCalledWith('https://play-read-staging.go-champs.com', 'game-1', null);
  });

  it('polls the same game in two cards once', async () => {
    readPlane.mockResolvedValue({ status: 'updated', game: readPlaneGame(), etag: null });
    renderHook(() => {
      useLiveScore('game-1', true, initial, undefined, 'play');
      return useLiveScore('game-1', true, initial, undefined, 'play');
    });
    await flushAll();
    expect(readPlane).toHaveBeenCalledTimes(1);
  });

  it('polls nothing for a Play game that is not live', async () => {
    const { result } = renderHook(() => useLiveScore('game-1', false, initial, undefined, 'play'));
    await tickFive();
    expect(readPlane).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(result.current).toBe(initial);
  });

  it.each([undefined, 'scoreboard' as const])('keeps the scoreboard feed for a %s tournament', async (recordingPlatform) => {
    execute.mockResolvedValue(update(5, 11));
    const { result } = renderHook(() => useLiveScore('game-1', true, initial, undefined, recordingPlatform));
    await flush();
    expect(result.current).toEqual({ homeScore: 5, awayScore: 11 });
    expect(readPlane).not.toHaveBeenCalled();
  });

  it('hands back the clock as served and the box score for the sport', async () => {
    readPlane.mockResolvedValue({ status: 'updated', game: readPlaneGame({ clock: { period: 2, remaining_ms: 312300, running: true } }), etag: null });
    const { result } = renderHook(() => useLiveGame('game-1', true, undefined, { recordingPlatform: 'play', sportSlug: 'basketball_5x5' }));
    await flushAll();
    expect(result.current).toMatchObject({ period: { type: 'quarter', number: 2 }, timeLeft: '05:13', ended: false });
    expect(result.current?.boxScore.columns?.map((column) => column.slug)).toContain('fouls');
  });

  it('polls only while its screen is in front, and fetches at once on coming back', async () => {
    readPlane.mockResolvedValue({ status: 'unchanged' });
    const listeners: Record<string, () => void> = {};
    let focused = true;
    const navigation = {
      isFocused: () => focused,
      addListener: (event: string, listener: () => void) => {
        listeners[event] = listener;
        return () => { delete listeners[event]; };
      },
    };
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(NavigationContext.Provider, { value: navigation as never }, children);
    renderHook(() => useLiveScore('game-1', true, initial, undefined, 'play'), { wrapper });
    await flushAll();
    expect(readPlane).toHaveBeenCalledTimes(1);

    focused = false;
    await act(async () => { listeners.blur(); });
    await tickFive();
    await tickFive();
    expect(readPlane).toHaveBeenCalledTimes(1);

    focused = true;
    await act(async () => { listeners.focus(); });
    await flushAll();
    expect(readPlane).toHaveBeenCalledTimes(2);
  });
});

describe('useLiveGame from the live socket', () => {
  // The last socket the feed opened, and a way to push it a message.
  let sockets: { onmessage: ((event: { data: string }) => void) | null; close: () => void }[] = [];
  class FakeSocket {
    onopen: (() => void) | null = null;
    onmessage: ((event: { data: string }) => void) | null = null;
    onclose: ((event: { code: number }) => void) | null = null;
    constructor() {
      sockets.push(this);
    }
    close() {}
  }
  const push = (clock: object, seq = 10) =>
    act(async () => {
      sockets[sockets.length - 1].onmessage?.({
        data: JSON.stringify({ type: 'snapshot', ...readPlaneGame({ last_applied_stream_seq: seq, clock: clock as never }), plays: [] }),
      });
    });
  // A tick re-renders before it arms the next one: step through the time.
  const wait = async (ms: number) => {
    for (let step = 0; step < ms; step += 100) await act(async () => { jest.advanceTimersByTime(100); });
  };

  beforeEach(() => {
    jest.useFakeTimers();
    readPlane.mockReset();
    sockets = [];
    Object.defineProperty(globalThis, 'WebSocket', { value: FakeSocket, writable: true, configurable: true });
  });
  afterEach(() => {
    resetReadPlaneFeeds();
    Object.defineProperty(globalThis, 'WebSocket', { value: undefined, writable: true, configurable: true });
    jest.useRealTimers();
  });

  const render = () =>
    renderHook(() => useLiveGame('game-1', true, undefined, { recordingPlatform: 'play', sportSlug: 'basketball_5x5', transport: 'live' }));

  it('counts a running clock down from when the state arrived, and corrects to the next state', async () => {
    const { result } = render();
    await push({ period: 2, remaining_ms: 312300, running: true });
    expect(result.current?.timeLeft).toBe('05:13');
    const boxScore = result.current?.boxScore;
    await wait(400);
    expect(result.current?.timeLeft).toBe('05:12');
    await wait(2000);
    expect(result.current?.timeLeft).toBe('05:10');
    // Only the time moved.
    expect(result.current?.boxScore).toBe(boxScore);

    await push({ period: 2, remaining_ms: 300000, running: false }, 11);
    expect(result.current?.timeLeft).toBe('05:00');
    await wait(5000);
    expect(result.current?.timeLeft).toBe('05:00');
    expect(readPlane).not.toHaveBeenCalled();
  });

  it('polls a card, which opens no socket and shows the clock as served', async () => {
    readPlane.mockResolvedValue({ status: 'updated', game: readPlaneGame({ clock: { period: 2, remaining_ms: 312300, running: true } }), etag: null });
    const { result } = renderHook(() => useLiveGame('game-1', true, undefined, { recordingPlatform: 'play' }));
    await act(async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); });
    expect(sockets).toHaveLength(0);
    expect(readPlane).toHaveBeenCalledTimes(1);
    expect(result.current?.timeLeft).toBe('05:13');
    await wait(2000);
    expect(result.current?.timeLeft).toBe('05:13');
  });

  it('stops at zero and waits for the table', async () => {
    const { result } = render();
    await push({ period: 4, remaining_ms: 1500, running: true });
    await wait(10000);
    expect(result.current?.timeLeft).toBe('00:00');
  });
});

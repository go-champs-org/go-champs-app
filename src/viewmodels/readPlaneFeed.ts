import { AppState, AppStateStatus, NativeEventSubscription } from 'react-native';
import { container } from '../di/container';
import { READ_PLANE_POLLING_INTERVAL_MS, readPlaneGameEnded, readPlaneGameUrl } from '../domain/usecases/shared/readPlane';
import { ReadPlaneGameResponse } from '../models/ReadPlaneGame';

// One live game, one poll — however many screens and cards read it, like the
// public site's live game store (go-champs-web apps/public/src/games/
// liveGameStore.ts). The same game in two cards, or in a card and the game
// detail, shares one loop. The Read contract asks every consumer to:
// - poll every 5 s, never faster;
// - stop once the game is `finished` (`under_review` still moves);
// - stop while nobody is looking: here, while the app is in the background,
//   fetching at once when it comes back;
// - keep what is on screen when a poll fails;
// - never let two polls for the same game overlap.

export type ReadPlaneListener = (game: ReadPlaneGameResponse) => void;

type Feed = {
  key: string;
  baseUrl: string;
  gameId: string;
  listeners: Set<ReadPlaneListener>;
  timer?: ReturnType<typeof setTimeout>;
  // A request is out: the step that sent it arms the next one.
  inFlight: boolean;
  running: boolean;
  foreground: boolean;
  appState: NativeEventSubscription | null;
};

// The last answer for each game, kept past its feed: a screen that comes back
// to a game shows it at once and asks with its ETag, so an unchanged game
// answers 304 instead of the whole projection.
type Known = { game: ReadPlaneGameResponse; etag: string | null };

const FEEDS = new Map<string, Feed>();
const KNOWN = new Map<string, Known>();

// iOS passes through `inactive` on its way to and from the background.
const isForeground = (state: AppStateStatus | string | null | undefined): boolean =>
  state !== 'background' && state !== 'inactive';

const ended = (feed: Feed): boolean => {
  const known = KNOWN.get(feed.key);
  return known ? readPlaneGameEnded(known.game) : false;
};

const arm = (feed: Feed): void => {
  if (!feed.running || !feed.foreground || ended(feed)) return;
  feed.timer = setTimeout(() => {
    feed.timer = undefined;
    void step(feed);
  }, READ_PLANE_POLLING_INTERVAL_MS);
};

// The request out for each game, whichever feed sent it: a feed stopped and
// started again while its last request is still out (a screen left and
// returned to at once) waits for it instead of sending a second one beside it.
const PENDING = new Map<string, Promise<void>>();

// A new projection is kept even when the feed that asked for it has stopped:
// it is the game as it stands, and the next feed asks with its ETag.
const fetchGame = async (feed: Feed): Promise<ReadPlaneGameResponse | null> => {
  try {
    const answer = await container.getReadPlaneGame.execute(feed.baseUrl, feed.gameId, KNOWN.get(feed.key)?.etag ?? null);
    if (answer.status !== 'updated') return null;
    KNOWN.set(feed.key, { game: answer.game, etag: answer.etag });
    return answer.game;
  } catch {
    return null;
  }
};

const requestGame = (feed: Feed): Promise<ReadPlaneGameResponse | null> => {
  const request = fetchGame(feed);
  const settled = request.then(() => {
    if (PENDING.get(feed.key) === settled) PENDING.delete(feed.key);
  });
  PENDING.set(feed.key, settled);
  return request;
};

// A failed request and a 304 both leave every listener on what it has; only a
// new projection reaches them, so a game nothing moved in repaints nothing.
// A request an earlier feed left out stands in for this step's: its answer is
// as fresh as a new one would be, and reaches the listeners if it was new.
const awaitEarlier = async (feed: Feed, earlier: Promise<void>): Promise<ReadPlaneGameResponse | null> => {
  const before = KNOWN.get(feed.key)?.game ?? null;
  await earlier;
  const after = KNOWN.get(feed.key)?.game ?? null;
  return after !== before ? after : null;
};

const step = async (feed: Feed): Promise<void> => {
  feed.inFlight = true;
  const earlier = PENDING.get(feed.key);
  const game = earlier ? await awaitEarlier(feed, earlier) : await requestGame(feed);
  feed.inFlight = false;
  if (!feed.running) return;

  if (game) feed.listeners.forEach((listener) => listener(game));
  arm(feed);
};

// Background: drop the next poll. Foreground again: fetch at once rather than
// wait a full cycle. A request still out re-arms the loop itself when it
// returns, so none is sent beside it.
const onAppStateChange = (feed: Feed, state: AppStateStatus): void => {
  const foreground = isForeground(state);
  if (foreground === feed.foreground) return;
  feed.foreground = foreground;
  if (!feed.running || ended(feed)) return;

  clearTimeout(feed.timer);
  feed.timer = undefined;
  if (foreground && !feed.inFlight) void step(feed);
};

const createFeed = (key: string, baseUrl: string, gameId: string): Feed => {
  const feed: Feed = {
    key,
    baseUrl,
    gameId,
    listeners: new Set(),
    inFlight: false,
    running: true,
    foreground: isForeground(AppState.currentState),
    appState: null,
  };
  feed.appState = AppState.addEventListener('change', (state) => onAppStateChange(feed, state));
  FEEDS.set(key, feed);
  if (feed.foreground && !ended(feed)) void step(feed);
  return feed;
};

const stopFeed = (feed: Feed): void => {
  feed.running = false;
  clearTimeout(feed.timer);
  feed.timer = undefined;
  feed.appState?.remove();
  FEEDS.delete(feed.key);
};

// Subscribe to a game's Read Plane projection, starting the single poll loop
// on the first subscriber and stopping it when the last one leaves. A
// subscriber is handed the last known projection at once.
export const subscribeReadPlaneGame = (baseUrl: string, gameId: string, listener: ReadPlaneListener): (() => void) => {
  const key = readPlaneGameUrl(baseUrl, gameId);
  const known = KNOWN.get(key);
  const feed = FEEDS.get(key) ?? createFeed(key, baseUrl, gameId);
  feed.listeners.add(listener);
  if (known) listener(known.game);

  return () => {
    feed.listeners.delete(listener);
    if (feed.listeners.size === 0) stopFeed(feed);
  };
};

// For tests: forget every feed and every known projection.
export const resetReadPlaneFeeds = (): void => {
  FEEDS.forEach(stopFeed);
  KNOWN.clear();
  PENDING.clear();
};

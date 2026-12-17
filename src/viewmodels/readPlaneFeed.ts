import { AppState, AppStateStatus, NativeEventSubscription } from 'react-native';
import { container } from '../di/container';
import {
  READ_PLANE_POLLING_INTERVAL_MS,
  readPlaneGameEnded,
  readPlaneGameUrl,
  readPlaneKeyFor,
  readPlaneLiveProtocols,
  readPlaneLiveUrl,
} from '../domain/usecases/shared/readPlane';
import { applyLiveMessage, LIVE_GAP } from '../domain/usecases/shared/readPlaneLive';
import { ReadPlaneGameResponse } from '../models/ReadPlaneGame';

// One live game, one feed per transport — however many screens and cards read
// it, like the public site's live game store (go-champs-web apps/public/src/
// games/liveGameStore.ts). The same game in two cards shares one loop.
//
// Only the game screen is pushed (`live`): a card reads a score and a clock,
// and the socket would hand it the whole play-by-play and take one of the
// game's viewer places. Every other reader polls (`poll`, the default), the
// 5 s answer the Read Plane's edge caches. The two are kept apart, so a card
// never holds the game screen's socket.
//
// A `live` feed is pushed by the Read Plane's live socket while it can be
// (Read contract, GET /v1/games/:game_id/live; GC-488): a snapshot, then states
// whose play-by-play difference is applied in place. It closes in the
// background and opens again in front, whose snapshot brings the game up to
// date; a message that does not follow the last applied closes it, and the
// reconnect brings a snapshot. Reconnects back off from 1 s to 15 s. A
// refusal (4401, 4429), or three sockets in a row that never open, fall back
// to the poll for the rest of the feed. A finished game closes it for good.
//
// The poll asks every consumer to:
// - poll every 5 s, never faster;
// - stop once the game is `finished` (`under_review` still moves);
// - stop while nobody is looking: here, while the app is in the background,
//   fetching at once when it comes back;
// - keep what is on screen when a poll fails;
// - never let two polls for the same game overlap.

// `receivedAt` is when the socket delivered the game, the moment a running
// clock counts down from (Read contract, Game clock); null for a poll's, whose
// clock is shown as served.
export type ReadPlaneListener = (game: ReadPlaneGameResponse, receivedAt: number | null) => void;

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
  // The live socket, while one is open or opening.
  socket?: WebSocket;
  // Gave up on the socket: refused, or it never opened. Polls from then on.
  polling: boolean;
  // Reconnects in a row, for the backoff.
  retries: number;
  // Sockets in a row that closed before they opened.
  failedOpens: number;
};

// The Read Plane's refusals: a key it does not take, or a game that holds all
// the viewers it can. Reconnecting changes neither.
const LIVE_REFUSALS = [4401, 4429];
const NORMAL_CLOSURE = 1000;
const RECONNECT_MIN_MS = 1000;
const RECONNECT_MAX_MS = 15000;
// A socket that will not open — a network that drops WebSockets — is a poll.
const MAX_FAILED_OPENS = 3;

// The last answer for each game, kept past its feed: a screen that comes back
// to a game shows it at once and asks with its ETag, so an unchanged game
// answers 304 instead of the whole projection.
type Known = { game: ReadPlaneGameResponse; etag: string | null; receivedAt: number | null };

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
    KNOWN.set(feed.key, { game: answer.game, etag: answer.etag, receivedAt: null });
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

  if (game) feed.listeners.forEach((listener) => listener(game, null));
  arm(feed);
};

// A runtime without WebSocket polls.
const socketAvailable = (): boolean => typeof WebSocket === 'function';

const usesSocket = (feed: Feed): boolean => !feed.polling;

const socketWanted = (feed: Feed): boolean => feed.running && feed.foreground && !ended(feed);

const fallBackToPolling = (feed: Feed): void => {
  feed.polling = true;
  if (feed.foreground && !feed.inFlight && !ended(feed)) void step(feed);
};

// 1 s, 2 s, 4 s… up to 15 s between reconnects; a message starts it over.
const scheduleReconnect = (feed: Feed): void => {
  const delay = Math.min(RECONNECT_MIN_MS * 2 ** feed.retries, RECONNECT_MAX_MS);
  feed.retries += 1;
  feed.timer = setTimeout(() => {
    feed.timer = undefined;
    openSocket(feed);
  }, delay);
};

const closeSocket = (feed: Feed): void => {
  const socket = feed.socket;
  feed.socket = undefined;
  socket?.close(NORMAL_CLOSURE);
};

// A socket the app closed (background, unsubscribed, the game over) stays
// closed. A refusal falls back to the poll; anything else reconnects, keeping
// what is on screen meanwhile.
const onSocketClosed = (feed: Feed, socket: WebSocket, code: number, opened: boolean): void => {
  if (feed.socket !== socket) return;
  feed.socket = undefined;
  if (!socketWanted(feed)) return;

  feed.failedOpens = opened ? 0 : feed.failedOpens + 1;
  if (LIVE_REFUSALS.includes(code) || feed.failedOpens >= MAX_FAILED_OPENS) fallBackToPolling(feed);
  else scheduleReconnect(feed);
};

// A message the app cannot place closes the socket, and the reconnect brings
// a snapshot. A socket that delivers is a healthy one: the backoff starts
// over. The message that ends the game closes it for good.
const onSocketMessage = (feed: Feed, socket: WebSocket, data: string): void => {
  const next = applyLiveMessage(KNOWN.get(feed.key)?.game ?? null, data);
  if (next === null) return;
  if (next === LIVE_GAP) {
    socket.close(NORMAL_CLOSURE);
    return;
  }
  feed.retries = 0;
  const receivedAt = Date.now();
  KNOWN.set(feed.key, { game: next, etag: null, receivedAt });
  feed.listeners.forEach((listener) => listener(next, receivedAt));
  if (readPlaneGameEnded(next)) closeSocket(feed);
};

const openSocket = (feed: Feed): void => {
  if (!socketWanted(feed) || feed.socket) return;
  const key = readPlaneKeyFor(feed.baseUrl);
  let socket: WebSocket;
  try {
    socket = new WebSocket(readPlaneLiveUrl(feed.baseUrl, feed.gameId), readPlaneLiveProtocols(key));
  } catch {
    fallBackToPolling(feed);
    return;
  }

  let opened = false;
  feed.socket = socket;
  socket.onopen = () => {
    opened = true;
  };
  socket.onmessage = (event) => onSocketMessage(feed, socket, String(event.data));
  socket.onclose = (event) => onSocketClosed(feed, socket, event.code, opened);
};

// Background: drop the next poll, or close the socket. Foreground again:
// fetch at once rather than wait a full cycle, or open a socket, whose
// snapshot brings the game up to date. A request still out re-arms the loop
// itself when it returns, so none is sent beside it.
const onAppStateChange = (feed: Feed, state: AppStateStatus): void => {
  const foreground = isForeground(state);
  if (foreground === feed.foreground) return;
  feed.foreground = foreground;
  if (!feed.running || ended(feed)) return;

  clearTimeout(feed.timer);
  feed.timer = undefined;
  if (usesSocket(feed)) {
    if (foreground) openSocket(feed);
    else closeSocket(feed);
    return;
  }
  if (foreground && !feed.inFlight) void step(feed);
};

const startFeed = (feed: Feed): void => {
  if (!feed.foreground || ended(feed)) return;
  if (usesSocket(feed)) openSocket(feed);
  else void step(feed);
};

export type ReadPlaneTransport = 'live' | 'poll';

const createFeed = (key: string, baseUrl: string, gameId: string, transport: ReadPlaneTransport): Feed => {
  const feed: Feed = {
    key,
    baseUrl,
    gameId,
    listeners: new Set(),
    inFlight: false,
    running: true,
    foreground: isForeground(AppState.currentState),
    appState: null,
    polling: transport === 'poll' || !socketAvailable(),
    retries: 0,
    failedOpens: 0,
  };
  feed.appState = AppState.addEventListener('change', (state) => onAppStateChange(feed, state));
  FEEDS.set(key, feed);
  startFeed(feed);
  return feed;
};

const stopFeed = (feed: Feed): void => {
  feed.running = false;
  clearTimeout(feed.timer);
  feed.timer = undefined;
  closeSocket(feed);
  feed.appState?.remove();
  FEEDS.delete(feed.key);
};

// Subscribe to a game's Read Plane projection, starting the single socket or
// poll loop on the first subscriber and stopping it when the last one leaves. A
// subscriber is handed the last known projection at once.
export const subscribeReadPlaneGame = (
  baseUrl: string,
  gameId: string,
  listener: ReadPlaneListener,
  transport: ReadPlaneTransport = 'poll'
): (() => void) => {
  const url = readPlaneGameUrl(baseUrl, gameId);
  const key = transport === 'live' ? `${url}#live` : url;
  const known = KNOWN.get(key);
  const feed = FEEDS.get(key) ?? createFeed(key, baseUrl, gameId, transport);
  feed.listeners.add(listener);
  if (known) listener(known.game, known.receivedAt);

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

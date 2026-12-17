import { API_CONFIG } from '../../../core/config/apiConfig';
import { ReadPlaneClock, ReadPlaneGameResponse, ReadPlaneSide, RecordingPlatform } from '../../../models/ReadPlaneGame';
import { BASKETBALL_5X5 } from './boxScore';
import { LivePeriod, livePeriodLabel, LiveScore, LiveScoreUpdate } from './liveScore';
import { readPlaneBoxScore } from './readPlaneBoxScore';

// A game the Play client records is read from the Read Plane, not from the
// go_champs_scoreboard (Read contract v1, play-operations-ts-apps
// docs/read-contract.md; go-champs-web apps/public/src/games/readPlane.ts).

// The contract's interval: the live answer is cached for 5 seconds, and a
// shorter poll spends requests against the account's daily budget to receive
// the same bytes.
export const READ_PLANE_POLLING_INTERVAL_MS = 5000;

export type { RecordingPlatform };

// Anything but `play` — `scoreboard`, a missing setting or a value this app
// does not know — keeps the scoreboard feed it always had.
export const recordingPlatformOf = (setting: { recording_platform?: string | null } | null | undefined): RecordingPlatform =>
  setting?.recording_platform === 'play' ? 'play' : 'scoreboard';

// The Read Plane deployment for the API a tournament came from: production
// (also the default, when no API is named) or staging. Null for an API the
// app does not know, which then has no Read Plane to poll.
export const readPlaneBaseUrlFor = (apiBaseUrl?: string): string | null => {
  if (!apiBaseUrl || apiBaseUrl === API_CONFIG.goChampsBaseUrl) return API_CONFIG.readPlaneBaseUrl;
  if (apiBaseUrl.startsWith(API_CONFIG.stagingBaseUrl)) return API_CONFIG.stagingReadPlaneBaseUrl;
  return null;
};

// The game's path on a Read Plane, without the key: what a feed is known by.
export const readPlaneGameUrl = (baseUrl: string, gameId: string): string =>
  `${baseUrl.replace(/\/$/, '')}/v1/games/${gameId}`;

// The app's key for a Read Plane deployment: staging's for staging, the
// production one for any other. Empty when the build carries none.
export const readPlaneKeyFor = (baseUrl: string): string =>
  baseUrl.startsWith(API_CONFIG.stagingReadPlaneBaseUrl) ? API_CONFIG.stagingReadPlaneKey : API_CONFIG.readPlaneKey;

// A poll carries the key in the query string, so it is part of what the
// Read Plane's cache is keyed by (Read contract, Client keys).
export const readPlaneKeyedGameUrl = (baseUrl: string, gameId: string, key: string = readPlaneKeyFor(baseUrl)): string => {
  const url = readPlaneGameUrl(baseUrl, gameId);
  return key ? `${url}?key=${encodeURIComponent(key)}` : url;
};

// The live socket (GC-487): the same host over WebSocket, https as wss.
export const READ_PLANE_LIVE_PROTOCOL = 'gochamps-live';

export const readPlaneLiveUrl = (baseUrl: string, gameId: string): string =>
  `${readPlaneGameUrl(baseUrl, gameId).replace(/^http/, 'ws')}/live`;

// The key travels as a second subprotocol, as the web's does; the server names
// only gochamps-live back.
export const readPlaneLiveProtocols = (key: string): string[] =>
  key ? [READ_PLANE_LIVE_PROTOCOL, `key.${key}`] : [READ_PLANE_LIVE_PROTOCOL];

// `finished` is the sealed record: nothing in the log moves after it.
// `under_review` still takes corrections, so it keeps polling.
export const readPlaneGameEnded = (response: ReadPlaneGameResponse): boolean => response.game_status === 'finished';

// The score crosses as a decimal string.
const sideScore = (response: ReadPlaneGameResponse, side: ReadPlaneSide): number => {
  const score = Number(response.scoreboard.teams.find((team) => team.side === side)?.score);
  return Number.isFinite(score) ? score : 0;
};

export const readPlaneScore = (response: ReadPlaneGameResponse): LiveScore => ({
  homeScore: sideScore(response, 'home'),
  awayScore: sideScore(response, 'away'),
});

// Basketball 5x5 plays four quarters and numbers every period after them on
// from 5, the same reading the scoreboard feed gets.
const BASKETBALL_QUARTERS = 4;

export const readPlaneBasketballPeriod = (clock: ReadPlaneClock | null): LivePeriod | null => {
  if (!clock || clock.period < 1) return null;
  return clock.period <= BASKETBALL_QUARTERS
    ? { type: 'quarter', number: clock.period }
    : { type: 'overtime', number: clock.period - BASKETBALL_QUARTERS };
};

// Whole seconds, rounded up, as the table and the scoresheet read it: 597300
// is "09:58". Shown as served, with no local countdown: the reading is the
// one at the table's last operation and every poll repeats it, so ticking
// locally made the time jump back on each poll.
export const formatRemainingMs = (remainingMs: number): string => {
  const totalSeconds = Math.ceil(Math.max(0, remainingMs) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

// A running clock pushed by the live socket counts down from the moment the
// state arrived and corrects to the next state (Read contract, Game clock;
// RFC-0017 §5.5). A stopped clock, or one read by polling (receivedAt null),
// is shown as served: a poll would make a local countdown jump back.
export const readPlaneRemainingMs = (clock: ReadPlaneClock, receivedAt: number | null, now: number): number =>
  clock.running && receivedAt !== null ? Math.max(0, clock.remaining_ms - Math.max(0, now - receivedAt)) : clock.remaining_ms;

// How long until a counting clock shows another second: the time reads whole
// seconds rounded up, so 597300 turns to 09:57 in 300 ms. Null once it rests.
export const readPlaneNextTickMs = (remainingMs: number): number | null =>
  remainingMs <= 0 ? null : remainingMs % 1000 || 1000;

// One Read Plane response, read the way the scoreboard's is. A null clock
// shows no period and no time.
// `remainingMs` is the clock as counted down (readPlaneRemainingMs), the
// served reading by default.
export const toReadPlaneLiveUpdate = (
  response: ReadPlaneGameResponse,
  sportSlug: string,
  remainingMs: number | null = response.clock?.remaining_ms ?? null
): LiveScoreUpdate => ({
  score: readPlaneScore(response),
  ended: readPlaneGameEnded(response),
  period: readPlaneBasketballPeriod(response.clock),
  timeLeft: response.clock && remainingMs !== null ? formatRemainingMs(remainingMs) : null,
  boxScore: readPlaneBoxScore(response, sportSlug),
});

// The Read Plane's clock as a line beside the live badge: "3º quarto · 04:10"
// for basketball 5x5, whose periods the app names, and the time alone for any
// other sport — a 3x3 game has one period. Null without a clock.
export const readPlaneClockLabel = (
  update: Pick<LiveScoreUpdate, 'period' | 'timeLeft'>,
  sportSlug: string | undefined
): string | null =>
  (sportSlug === BASKETBALL_5X5 ? livePeriodLabel(update.period, update.timeLeft) : null) ?? update.timeLeft;

// A card's footer has no room to name a period: it reads it by number, "P2 ·
// 10:00", basketball's first overtime being P5. The time alone without a
// period; null without a clock.
const periodNumber = (period: LivePeriod): number =>
  period.type === 'quarter' ? period.number : period.number + BASKETBALL_QUARTERS;

export const readPlaneCardClockLabel = ({ period, timeLeft }: Pick<LiveScoreUpdate, 'period' | 'timeLeft'>): string | null => {
  if (!timeLeft) return null;
  return period ? `P${periodNumber(period)} · ${timeLeft}` : timeLeft;
};

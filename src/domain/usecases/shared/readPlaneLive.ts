import { ReadPlaneGameResponse, ReadPlanePlay } from '../../../models/ReadPlaneGame';

// What the Read Plane's live socket sends (Read contract, GET
// /v1/games/:game_id/live; GC-487, GC-488): the body of a poll with the
// play-by-play beside it, whole in a snapshot, as a difference in a state.
// The same reading as go-champs-web apps/public/src/games/readPlaneLive.ts.

type PlaysDelta = {
  // The last_applied_stream_seq of the message this one follows.
  base_seq: number;
  upsert: ReadPlanePlay[];
  remove: string[];
};

type LiveState = Omit<ReadPlaneGameResponse, 'plays'> & { recorder_presence?: string };

type SnapshotMessage = LiveState & { type: 'snapshot'; plays: ReadPlanePlay[] };
type StateMessage = LiveState & { type: 'state'; plays_delta: PlaysDelta };
type LiveMessage = SnapshotMessage | StateMessage;

// A message that does not follow the one applied last: drop the socket and
// reconnect for a snapshot. There is no resume.
export const LIVE_GAP = 'gap';

const isLiveMessage = (value: unknown): value is LiveMessage => {
  const type = (value as { type?: unknown } | null)?.type;
  return type === 'snapshot' || type === 'state';
};

const parse = (raw: string): LiveMessage | null => {
  try {
    const message: unknown = JSON.parse(raw);
    return isLiveMessage(message) ? message : null;
  } catch {
    return null;
  }
};

// The state a message carries, as a poll's body: what the score, the clock
// and the box score already read.
const stateOf = (message: LiveMessage): Omit<ReadPlaneGameResponse, 'plays'> => {
  const {
    type: _type,
    recorder_presence: _presence,
    plays: _plays,
    plays_delta: _delta,
    ...state
  } = message as LiveState & { type: string; plays?: unknown; plays_delta?: unknown };
  return state;
};

// Removed, then replaced where it stands or appended at the end: the only
// changes a state says. Anything else arrives as a snapshot.
const applyDelta = (plays: ReadPlanePlay[], delta: PlaysDelta): ReadPlanePlay[] => {
  const removed = new Set(delta.remove);
  const kept = plays.filter((play) => !removed.has(play.operation_id));
  const upserts = new Map(delta.upsert.map((play) => [play.operation_id, play]));
  const present = new Set(kept.map((play) => play.operation_id));
  return [
    ...kept.map((play) => upserts.get(play.operation_id) ?? play),
    ...delta.upsert.filter((play) => !present.has(play.operation_id)),
  ];
};

type GameWithPlays = ReadPlaneGameResponse & { plays: ReadPlanePlay[] };

// A state follows only the message applied last, and only a game whose
// play-by-play came from the socket: a poll's body has none to apply it to.
const follows = (previous: ReadPlaneGameResponse | null, message: StateMessage): previous is GameWithPlays =>
  previous?.plays !== undefined && previous.last_applied_stream_seq === message.plays_delta.base_seq;

// The game after a message, from the game before it: null for a message that
// is not one, LIVE_GAP for one that does not follow what was applied.
export const applyLiveMessage = (
  previous: ReadPlaneGameResponse | null,
  raw: string
): ReadPlaneGameResponse | typeof LIVE_GAP | null => {
  const message = parse(raw);
  if (!message) return null;
  if (message.type === 'snapshot') return { ...stateOf(message), plays: message.plays };
  return follows(previous, message)
    ? { ...stateOf(message), plays: applyDelta(previous.plays, message.plays_delta) }
    : LIVE_GAP;
};

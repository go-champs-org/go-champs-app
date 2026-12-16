// The slice of the Read Plane's `GET /v1/games/:game_id` the app reads — Read
// contract v1 (play-operations-ts-apps docs/read-contract.md), the same fields
// the public site types (go-champs-web apps/public/src/games/readPlane.ts).

// Which client records a tournament's games (GC-394), and so which feed a
// live game is read from.
export type RecordingPlatform = 'scoreboard' | 'play';

export type ReadPlaneSide = 'home' | 'away';

export type ReadPlaneScoreboardTeam = {
  team_id: string;
  side: ReadPlaneSide;
  name?: string;
  // Every counter crosses as a decimal string, never a JSON number.
  score: string;
  team_fouls?: string;
};

export type ReadPlaneClock = {
  period: number;
  // Exact milliseconds left in the period, as of the table's last operation.
  remaining_ms: number;
  running: boolean;
  state?: string;
};

// A cell's value is rendered: a shooting statistic reads "8/14".
export type ReadPlaneCell = { key: string; value: string };

export type ReadPlaneBoxScorePlayer = {
  player_id: string;
  // The go-champs-api's athlete; null for one added at the table, absent on a
  // Read Plane deployed before the field.
  remote_player_id?: string | null;
  team_id: string;
  number: string;
  name: string;
  cells: ReadPlaneCell[];
  // What the Sport Runtime produced rather than counted (minutes in seconds,
  // plus-minus, starter, disqualifying fouls); absent on an older projection.
  runtime_stats?: Record<string, string>;
};

export type ReadPlaneBoxScore = {
  team_columns?: string[];
  player_columns: string[];
  teams?: { team_id: string; cells: ReadPlaneCell[] }[];
  players: ReadPlaneBoxScorePlayer[];
};

export type ReadPlaneGameResponse = {
  read_v: number;
  game_id: string;
  record_status: string;
  // created, recording, under_review or finished.
  game_status: string;
  last_applied_stream_seq: number;
  updated_at?: string;
  scoreboard: { teams: ReadPlaneScoreboardTeam[] };
  // Null on a game pinned to a manifest that records no clock.
  clock: ReadPlaneClock | null;
  box_score: ReadPlaneBoxScore;
  // What each side scored in each period, from the first to the last a play
  // happened in (Read contract, Score by period; GC-487). `[]` before
  // anything was scored, null when the game cannot be split by period, absent
  // from a Read Plane deployed before the field.
  period_scores?: ReadPlanePeriodScore[] | null;
  // The play-by-play, in the game's order: only from the live socket, which
  // folds it as the game goes (readPlaneLive.ts). Absent on a poll.
  plays?: ReadPlanePlay[];
};

export type ReadPlanePeriodScore = {
  period: number;
  // Decimal strings, as every counter.
  home: string;
  away: string;
};

// One play, in the shape the sealed bundle writes pbp/full.json with (Read
// contract, GET /v1/games/:game_id/live).
export type ReadPlanePlay = {
  operation_id: string;
  type: string;
  occurred_at: string;
  // Null for a play recorded before anybody started the clock.
  game_time: { period: number; remaining_ms: number } | null;
  team_id: string | null;
  player_id: string | null;
  stat_key: string | null;
  // Decimal strings, as every counter.
  points: string;
  score: Record<ReadPlaneSide, string>;
};

import { ReadPlaneBoxScorePlayer, ReadPlaneGameResponse, ReadPlanePlay } from '../../models/ReadPlaneGame';

export const readPlanePlayer = (overrides: Partial<ReadPlaneBoxScorePlayer> = {}): ReadPlaneBoxScorePlayer => ({
  player_id: 'log-1',
  remote_player_id: 'athlete-1',
  team_id: 'team-home',
  number: '7',
  name: 'Ana',
  cells: [],
  runtime_stats: {},
  ...overrides,
});

// A Read contract v1 projection, home 42 x 39 away, first period running.
export const readPlaneGame = (overrides: Partial<ReadPlaneGameResponse> = {}): ReadPlaneGameResponse => ({
  read_v: 1,
  game_id: 'game-1',
  record_status: 'provisional',
  game_status: 'recording',
  last_applied_stream_seq: 1234,
  updated_at: '2026-09-02T18:04:11.212Z',
  scoreboard: {
    teams: [
      { team_id: 'team-home', side: 'home', name: 'Clube', score: '42', team_fouls: '6' },
      { team_id: 'team-away', side: 'away', name: 'Sociedade', score: '39', team_fouls: '3' },
    ],
  },
  clock: { period: 1, remaining_ms: 312000, running: true, state: 'live' },
  box_score: { team_columns: [], player_columns: [], teams: [], players: [] },
  ...overrides,
});

// One play as the live socket sends it: Ana's basket, 2 x 0, early in the first.
export const readPlanePlay = (overrides: Partial<ReadPlanePlay> = {}): ReadPlanePlay => ({
  operation_id: 'op-1',
  type: 'two_point_field_goals_made',
  occurred_at: '2026-09-02T18:00:10.000Z',
  game_time: { period: 1, remaining_ms: 582000 },
  team_id: 'team-home',
  player_id: 'log-1',
  stat_key: 'two_point_field_goals_made',
  points: '2',
  score: { home: '2', away: '0' },
  ...overrides,
});

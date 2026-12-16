import { readPlaneGame, readPlanePlay, readPlanePlayer } from '../../../../test/fixtures/readPlaneFixtures';
import {
  livePlayPeriods,
  livePlayRows,
  playDescription,
  playLabel,
  playPeriodChip,
  playPeriodTitle,
  playsInPeriod,
  shotTag,
} from '../livePlays';

const game = (plays = [readPlanePlay()]) =>
  readPlaneGame({
    box_score: {
      player_columns: [],
      players: [
        readPlanePlayer({ player_id: 'log-1', remote_player_id: 'athlete-1', name: 'Ana', number: '7' }),
        readPlanePlayer({ player_id: 'log-2', remote_player_id: null, team_id: 'team-away', name: 'Bia', number: '4' }),
      ],
    },
    plays,
  });

const teams = { home: 'CLU', away: 'SOC' };

describe('livePlays', () => {
  it('reads no rows from a polled game, which carries no plays', () => {
    expect(livePlayRows(readPlaneGame())).toBeNull();
  });

  it('lists the plays newest first, with the clock, the shot and the score after each', () => {
    const rows = livePlayRows(
      game([
        readPlanePlay(),
        readPlanePlay({
          operation_id: 'op-2',
          type: 'three_point_field_goals_missed',
          game_time: { period: 2, remaining_ms: 61500 },
          team_id: 'team-away',
          player_id: 'log-2',
          points: '0',
        }),
      ])
    );
    expect(rows?.map((row) => row.id)).toEqual(['op-2', 'op-1']);
    expect(rows?.[0]).toMatchObject({
      period: 2,
      clock: '01:02',
      side: 'away',
      shot: '3 PT',
      label: 'Arremesso de 3 errado',
      points: 0,
      athletePoints: null,
      actor: { kind: 'athlete', name: 'Bia', number: '4', athleteId: null },
    });
    expect(rows?.[1]).toMatchObject({ clock: '09:42', side: 'home', shot: '2 PT', points: 2, home: '2', away: '0' });
  });

  it("keeps each athlete's running points on their baskets", () => {
    const rows = livePlayRows(
      game([
        readPlanePlay({ operation_id: 'a' }),
        readPlanePlay({ operation_id: 'b', type: 'free_throws_made', points: '1' }),
        readPlanePlay({ operation_id: 'c', type: 'three_point_field_goals_made', points: '3' }),
      ])
    );
    expect(rows?.map((row) => [row.id, row.athletePoints, row.shot])).toEqual([
      ['c', 6, '3 PT'],
      ['b', 3, 'LL'],
      ['a', 2, '2 PT'],
    ]);
  });

  it('charges a play to the coach, the team or nobody', () => {
    const rows = livePlayRows(
      game([
        readPlanePlay({ operation_id: 'coach', type: 'coach_fouls_technical', player_id: null, points: '0' }),
        readPlanePlay({ operation_id: 'team', type: 'team_timeout', player_id: null, points: '0' }),
        readPlanePlay({ operation_id: 'nobody', type: 'jump_ball', team_id: null, player_id: null, points: '0', game_time: null }),
      ])
    );
    expect(rows?.map((row) => [row.id, row.actor, row.side])).toEqual([
      ['nobody', null, null],
      ['team', { kind: 'team' }, 'home'],
      ['coach', { kind: 'coach' }, 'home'],
    ]);
    expect(rows?.[0]).toMatchObject({ period: 1, clock: null, label: 'jump ball', shot: null });
  });

  it('describes who did what', () => {
    const rows = livePlayRows(
      game([
        readPlanePlay(),
        readPlanePlay({ operation_id: 'team', type: 'team_timeout', player_id: null, points: '0' }),
        readPlanePlay({ operation_id: 'coach', type: 'coach_fouls_technical', player_id: null, points: '0' }),
        readPlanePlay({ operation_id: 'nobody', type: 'start_overtime', team_id: null, player_id: null, points: '0' }),
      ])
    )!;
    expect(rows.map((row) => playDescription(row, teams))).toEqual([
      'Prorrogação',
      'Técnico · Falta técnica do técnico',
      'CLU · Tempo técnico',
      'Ana · Cesta de 2 pontos (2 pts)',
    ]);
  });

  it.each([
    ['two_point_made', '2 PT'],
    ['one_point_missed', '1 PT'],
    ['free_throw_made', 'LL'],
    ['fouls_personal', null],
  ])('tags %s as %s', (type, tag) => {
    expect(shotTag(type)).toBe(tag);
  });

  it('names a known operation and reads an unknown one as words', () => {
    expect(playLabel('team_timeout')).toBe('Tempo técnico');
    expect(playLabel('jump_ball')).toBe('jump ball');
  });

  it('names periods and overtimes, and filters by one', () => {
    expect([1, 4, 5, 6].map((period) => playPeriodChip(period, 4))).toEqual(['1º Q', '4º Q', 'P1', 'P2']);
    expect([3, 5].map((period) => playPeriodTitle(period, 4))).toEqual(['3º quarto', '1ª prorrogação']);
    const rows = livePlayRows(
      game([readPlanePlay({ operation_id: 'a' }), readPlanePlay({ operation_id: 'b', game_time: { period: 3, remaining_ms: 0 } })])
    )!;
    expect(livePlayPeriods(rows)).toEqual([1, 3]);
    expect(playsInPeriod(rows, 3).map((row) => row.id)).toEqual(['b']);
    expect(playsInPeriod(rows, 'all')).toHaveLength(2);
  });
});

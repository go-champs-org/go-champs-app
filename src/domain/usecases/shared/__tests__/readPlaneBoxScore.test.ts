import { readPlaneGame, readPlanePlayer } from '../../../../test/fixtures/readPlaneFixtures';
import { boxScoreColumns } from '../boxScore';
import {
  attemptedKey,
  readPlaneBoxScore,
  readPlaneCellStats,
  readPlaneColumns,
  readPlaneSideRows,
  readPlaneSideTotals,
} from '../readPlaneBoxScore';

const fiveOnFive = readPlaneGame({
  box_score: {
    player_columns: ['points', 'field_goals_made', 'free_throws_made', 'fouls'],
    players: [
      readPlanePlayer({
        player_id: 'log-ana',
        remote_player_id: 'athlete-ana',
        name: 'Ana',
        number: '7',
        cells: [
          { key: 'points', value: '12' },
          { key: 'field_goals_made', value: '4/8' },
          { key: 'free_throws_made', value: '4/5' },
          { key: 'rebounds', value: '6' },
          { key: 'turnovers', value: '2' },
          { key: 'fouls', value: '3' },
        ],
        runtime_stats: { minutes_played: '754', plus_minus: '5', game_started: '1', fouls_game_disqualifying: '0' },
      }),
      readPlanePlayer({
        player_id: 'log-bia',
        remote_player_id: null,
        name: 'Bia',
        number: '',
        cells: [{ key: 'points', value: '0' }, { key: 'field_goals_made', value: '0/0' }],
      }),
      readPlanePlayer({ player_id: 'log-caio', team_id: 'team-away', name: 'Caio', cells: [{ key: 'points', value: '2' }] }),
    ],
  },
});

describe('readPlaneBoxScore', () => {
  it('names the attempts of a shooting statistic the way the app does', () => {
    expect(attemptedKey('field_goals_made')).toBe('field_goals_attempted');
    expect(attemptedKey('two_pointers')).toBe('two_pointers__attempted');
  });

  it('splits a made/attempted cell and keeps every other cell as served', () => {
    expect(readPlaneCellStats([{ key: 'free_throws_made', value: '8/14' }, { key: 'points', value: '20' }])).toEqual({
      free_throws_made: '8',
      free_throws_attempted: '14',
      points: '20',
    });
  });

  it("keeps basketball 5x5's columns and order, folding the three foul types into one", () => {
    const columns = readPlaneColumns(fiveOnFive, 'basketball_5x5');
    const slugs = columns.map((column) => column.slug);
    const saved = boxScoreColumns('basketball_5x5', []).map((column) => column.slug);

    expect(slugs).not.toContain('fouls_personal');
    expect(slugs).not.toContain('fouls_technical');
    expect(slugs).not.toContain('fouls_flagrant');
    expect(slugs.indexOf('fouls')).toBe(saved.indexOf('fouls_personal'));
    expect(slugs.filter((slug) => slug !== 'fouls')).toEqual(saved.filter((slug) => !slug.startsWith('fouls_')));
    expect(columns.find((column) => column.slug === 'fouls')).toEqual({ slug: 'fouls', label: 'FAL', description: 'Faltas' });
  });

  it("shows another sport's own columns, a shooting one as a made/attempted pair", () => {
    const threeOnThree = readPlaneGame({
      box_score: {
        player_columns: ['points', 'two_pointers'],
        players: [readPlanePlayer({ cells: [{ key: 'points', value: '3' }, { key: 'two_pointers', value: '1/2' }] })],
      },
    });
    expect(readPlaneColumns(threeOnThree, 'basketball_3x3')).toEqual([
      expect.objectContaining({ slug: 'points' }),
      expect.objectContaining({ slug: 'two_pointers', attemptedSlug: 'two_pointers__attempted' }),
    ]);
    expect(readPlaneColumns(threeOnThree, 'basketball_3x3')[0]).not.toHaveProperty('attemptedSlug');
  });

  it('fills a 5x5 line from the cells and the runtime statistics, working out what the manifest does not record', () => {
    const [ana] = readPlaneSideRows(fiveOnFive, 'home', 'basketball_5x5');
    expect(ana).toMatchObject({ playerId: 'athlete-ana', name: 'Ana', number: '7' });
    expect(ana.stats).toMatchObject({
      points: '12',
      field_goals_made: '4',
      field_goals_attempted: '8',
      free_throws_made: '4',
      free_throws_attempted: '5',
      fouls: '3',
      minutes_played: '754',
      plus_minus: '5',
      game_started: '1',
      disqualifications: '0',
      field_goal_percentage: '50',
      free_throw_percentage: '80',
      // 12 + 6 rebounds − 4 missed field goals − 1 missed free throw − 2 turnovers
      efficiency: '11',
    });
    expect(ana.stats).not.toHaveProperty('three_point_field_goal_percentage');
  });

  it('reads an athlete added at the table, or one from before the field, without a link', () => {
    const [, bia] = readPlaneSideRows(fiveOnFive, 'home', 'basketball_5x5');
    expect(bia).toMatchObject({ playerId: '', name: 'Bia', number: undefined });
    expect(bia.stats).not.toHaveProperty('field_goal_percentage');

    const { remote_player_id: _omitted, ...older } = readPlanePlayer();
    const legacy = readPlaneGame({ box_score: { player_columns: [], players: [{ ...older, runtime_stats: undefined }] } });
    expect(readPlaneSideRows(legacy, 'home', 'basketball_3x3')[0]).toMatchObject({ playerId: '', stats: {} });
  });

  it("keeps each side's athletes to its own team", () => {
    expect(readPlaneSideRows(fiveOnFive, 'home', 'basketball_5x5').map((row) => row.name)).toEqual(['Ana', 'Bia']);
    expect(readPlaneSideRows(fiveOnFive, 'away', 'basketball_5x5').map((row) => row.name)).toEqual(['Caio']);
  });

  it("adds a side's counts up and works its percentages out of its own totals", () => {
    const rows = [
      { playerId: 'a', name: 'A', stats: { points: '10', field_goals_made: '4', field_goals_attempted: '8', field_goal_percentage: '50' } },
      { playerId: 'b', name: 'B', stats: { points: '2', field_goals_made: '1', field_goals_attempted: '2', field_goal_percentage: '50' } },
    ];
    expect(readPlaneSideTotals(rows, 'basketball_5x5')).toMatchObject({
      points: '12',
      field_goals_made: '5',
      field_goals_attempted: '10',
      field_goal_percentage: '50',
    });
    expect(readPlaneSideTotals(rows, 'basketball_3x3')).toEqual({
      points: '12',
      field_goals_made: '5',
      field_goals_attempted: '10',
    });
  });

  it('puts both sides and the columns together', () => {
    const boxScore = readPlaneBoxScore(fiveOnFive, 'basketball_5x5');
    expect(boxScore.home.rows).toHaveLength(2);
    expect(boxScore.away.totals).toMatchObject({ points: '2' });
    expect(boxScore.columns.map((column) => column.slug)).toContain('fouls');
  });
});

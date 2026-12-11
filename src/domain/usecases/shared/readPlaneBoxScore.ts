import { BoxScoreColumn, BoxScoreRow, BoxScoreTeamStats } from '../../../models/GameDetail';
import { ReadPlaneBoxScorePlayer, ReadPlaneCell, ReadPlaneGameResponse, ReadPlaneSide } from '../../../models/ReadPlaneGame';
import { BASKETBALL_5X5, boxScoreColumns } from './boxScore';
import { statLabelOf } from './tournamentStats';

// The live box score of a game the Play client records, read off the Read
// Plane (go-champs-web apps/public/src/games/readPlaneBoxScore.ts). Basketball
// 5x5 keeps the app's own columns and order, filled from the Read Plane's
// cells and runtime statistics; another sport shows the Read Plane's own
// columns, the Sport Manifest's statistic keys in its document order.

type Stats = Record<string, string>;

// A shooting cell crosses rendered as made/attempted, "8/14". The table reads
// such a pair from two values (`BoxScoreColumn.attemptedSlug`), so it splits
// into the made count, under its own key, and the attempts, under the key the
// app's statistics already name them by.
const SHOOTING_VALUE = /^(\d+)\/(\d+)$/;
const MADE_SUFFIX = /_made$/;

export const attemptedKey = (key: string): string =>
  MADE_SUFFIX.test(key) ? key.replace(MADE_SUFFIX, '_attempted') : `${key}__attempted`;

const shootingParts = (value: string): [string, string] | null => {
  const match = SHOOTING_VALUE.exec(value);
  return match ? [match[1], match[2]] : null;
};

const addCell = (stats: Stats, { key, value }: ReadPlaneCell): Stats => {
  const shooting = shootingParts(value);
  if (!shooting) return { ...stats, [key]: value };
  return { ...stats, [key]: shooting[0], [attemptedKey(key)]: shooting[1] };
};

export const readPlaneCellStats = (cells: ReadPlaneCell[]): Stats => cells.reduce(addCell, {});

// Percentages and efficiency are not statistics the Sport Manifest records:
// they are worked out of the counts, the way the scoreboard does.
const PERCENTAGES: Record<string, [string, string]> = {
  free_throw_percentage: ['free_throws_made', 'free_throws_attempted'],
  field_goal_percentage: ['field_goals_made', 'field_goals_attempted'],
  three_point_field_goal_percentage: ['three_point_field_goals_made', 'three_point_field_goals_attempted'],
};

const count = (stats: Stats, key: string): number => Number(stats[key]) || 0;

const missed = (stats: Stats, made: string, attempted: string): number => count(stats, attempted) - count(stats, made);

// An athlete who has not shot has no percentage, rather than a zero one.
const percentagesOf = (stats: Stats): Stats =>
  Object.fromEntries(
    Object.entries(PERCENTAGES)
      .filter(([, [, attempted]]) => count(stats, attempted) > 0)
      .map(([slug, [made, attempted]]) => [slug, String((count(stats, made) / count(stats, attempted)) * 100)])
  );

const EFFICIENCY_GAINS = ['points', 'rebounds', 'assists', 'steals', 'blocks'];

const efficiencyOf = (stats: Stats): string =>
  String(
    EFFICIENCY_GAINS.reduce((total, key) => total + count(stats, key), 0) -
      missed(stats, 'field_goals_made', 'field_goals_attempted') -
      missed(stats, 'free_throws_made', 'free_throws_attempted') -
      count(stats, 'turnovers')
  );

// The runtime counts the fouls that put an athlete out of the game.
const disqualificationsOf = (stats: Stats): Stats =>
  'fouls_game_disqualifying' in stats ? { disqualifications: stats.fouls_game_disqualifying } : {};

const withBasketballDerived = (stats: Stats): Stats => ({
  ...stats,
  ...percentagesOf(stats),
  ...disqualificationsOf(stats),
  efficiency: efficiencyOf(stats),
});

const derivedFor = (sportSlug: string): ((stats: Stats) => Stats) =>
  sportSlug === BASKETBALL_5X5 ? withBasketballDerived : (stats) => stats;

// The Read Plane counts an athlete's fouls as one statistic, not by type: the
// personal, technical and flagrant columns fold into a single fouls column,
// where the personal one stood.
const FOUL_TYPES = new Set(['fouls_personal', 'fouls_technical', 'fouls_flagrant']);
const FOULS_COLUMN: BoxScoreColumn = { slug: 'fouls', label: 'FAL', description: 'Faltas' };

const foldFoulColumn = (column: BoxScoreColumn): BoxScoreColumn[] => {
  if (column.slug === 'fouls_personal') return [FOULS_COLUMN];
  return FOUL_TYPES.has(column.slug) ? [] : [column];
};

// A column is a shooting one when any athlete's cell in it reads "made/attempted".
const isShootingColumn = (key: string, players: ReadPlaneBoxScorePlayer[]): boolean =>
  players.some((player) => player.cells.some((cell) => cell.key === key && shootingParts(cell.value)));

const manifestColumns = (response: ReadPlaneGameResponse): BoxScoreColumn[] => {
  const { player_columns: columns, players } = response.box_score;
  return columns.map((key) => ({
    slug: key,
    ...statLabelOf(key, key),
    ...(isShootingColumn(key, players) ? { attemptedSlug: attemptedKey(key) } : {}),
  }));
};

export const readPlaneColumns = (response: ReadPlaneGameResponse, sportSlug: string): BoxScoreColumn[] =>
  sportSlug === BASKETBALL_5X5 ? boxScoreColumns(BASKETBALL_5X5, []).flatMap(foldFoulColumn) : manifestColumns(response);

const sideTeamId = (response: ReadPlaneGameResponse, side: ReadPlaneSide): string =>
  response.scoreboard.teams.find((team) => team.side === side)?.team_id ?? '';

// Minutes, plus-minus and whether an athlete started are the runtime's, beside
// the cells; a key the fold did not produce is absent, never zero.
const playerStats = (player: ReadPlaneBoxScorePlayer): Stats => ({
  ...readPlaneCellStats(player.cells),
  ...(player.runtime_stats ?? {}),
});

// The athlete's id at the go-champs-api is what the row links to and finds a
// photo by. An athlete added at the table has none, and reads as plain text.
const playerRow = (player: ReadPlaneBoxScorePlayer, derive: (stats: Stats) => Stats): BoxScoreRow => ({
  playerId: player.remote_player_id ?? '',
  name: player.name,
  number: player.number || undefined,
  stats: derive(playerStats(player)),
});

export const readPlaneSideRows = (response: ReadPlaneGameResponse, side: ReadPlaneSide, sportSlug: string): BoxScoreRow[] => {
  const teamId = sideTeamId(response, side);
  const derive = derivedFor(sportSlug);
  return response.box_score.players.filter((player) => player.team_id === teamId).map((player) => playerRow(player, derive));
};

const isSummed = (key: string): boolean => !(key in PERCENTAGES);

const summedKeys = (rows: BoxScoreRow[]): string[] => [
  ...new Set(rows.flatMap((row) => Object.keys(row.stats)).filter(isSummed)),
];

const sumOf = (rows: BoxScoreRow[], key: string): string =>
  String(rows.reduce((total, row) => total + count(row.stats, key), 0));

// The totals add the athletes' counts up, and work a side's percentages out
// of its own totals rather than adding percentages.
export const readPlaneSideTotals = (rows: BoxScoreRow[], sportSlug: string): Stats =>
  derivedFor(sportSlug)(Object.fromEntries(summedKeys(rows).map((key) => [key, sumOf(rows, key)])));

const sideBoxScore = (response: ReadPlaneGameResponse, side: ReadPlaneSide, sportSlug: string): BoxScoreTeamStats => {
  const rows = readPlaneSideRows(response, side, sportSlug);
  return { rows, totals: readPlaneSideTotals(rows, sportSlug) };
};

export const readPlaneBoxScore = (response: ReadPlaneGameResponse, sportSlug: string) => ({
  home: sideBoxScore(response, 'home', sportSlug),
  away: sideBoxScore(response, 'away', sportSlug),
  columns: readPlaneColumns(response, sportSlug),
});

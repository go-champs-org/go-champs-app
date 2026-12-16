import { ReadPlaneGameResponse, ReadPlanePlay, ReadPlaneSide } from '../../../models/ReadPlaneGame';
import { formatRemainingMs } from './readPlane';

// The live play-by-play as the game screen's "Jogadas" tab lists it (GC-488):
// one row per play, newest first, read off the Read Plane's live socket. The
// operation names and the period labels are the public game page's
// (go-champs-web apps/public/src/games/livePlays.ts, messages/pt.json).

// Per operation type, singular. 5x5 records by statistic, 3x3 by operation.
const PLAY_LABELS: Record<string, string> = {
  assists: 'Assistência',
  blocks: 'Toco',
  steals: 'Roubo de bola',
  turnovers: 'Erro',
  team_turnovers: 'Erro de equipe',
  rebounds_defensive: 'Rebote defensivo',
  rebounds_offensive: 'Rebote ofensivo',
  rebounds_unspecified: 'Rebote',
  two_point_field_goals_made: 'Cesta de 2 pontos',
  two_point_field_goals_missed: 'Arremesso de 2 errado',
  three_point_field_goals_made: 'Cesta de 3 pontos',
  three_point_field_goals_missed: 'Arremesso de 3 errado',
  free_throws_made: 'Lance livre convertido',
  free_throws_missed: 'Lance livre errado',
  fouls_personal: 'Falta pessoal',
  fouls_technical: 'Falta técnica',
  fouls_technical_category_1: 'Falta técnica circulada',
  fouls_unsportsmanlike: 'Falta antidesportiva',
  fouls_disqualifying: 'Falta desqualificante',
  fouls_disqualifying_fighting: 'Falta desqualificante por briga',
  fouls_disruptive: 'Falta disruptiva',
  fouls_flagrant: 'Falta flagrante',
  coach_fouls_technical: 'Falta técnica do técnico',
  coach_fouls_technical_bench: 'Falta técnica do banco',
  coach_fouls_disqualifying: 'Falta desqualificante do técnico',
  coach_fouls_disqualifying_fighting: 'Falta desqualificante por briga do técnico',
  coach_fouls_technical_bench_disqualifying: 'Falta desqualificante do banco',
  coach_fouls_technical_bench_disqualifying_circled: 'Falta desqualificante do banco circulada',
  head_coach_challenge: 'Desafio do técnico',
  set_starters: 'Titulares',
  start_overtime: 'Prorrogação',
  substitute_player: 'Substituição',
  team_timeout: 'Tempo técnico',
  one_point_made: 'Cesta de 1 ponto',
  one_point_missed: 'Arremesso de 1 errado',
  two_point_made: 'Cesta de 2 pontos',
  two_point_missed: 'Arremesso de 2 errado',
  free_throw_made: 'Lance livre',
  team_foul: 'Falta de equipe',
  team_technical_foul: 'Falta técnica de equipe',
  unsportsmanlike_foul: 'Falta antidesportiva',
  disqualifying_foul: 'Falta desqualificante',
};

// A type nobody named yet reads as words: "jump_ball" is "jump ball".
export const playLabel = (type: string): string => PLAY_LABELS[type] ?? type.replace(/_/g, ' ');

// The shot a play is, beside its clock: "2 PT", "3 PT", "LL" for a free
// throw. Null for any play that is not a shot, made or missed.
const SHOT_TAGS: [RegExp, string][] = [
  [/^three_point/, '3 PT'],
  [/^two_point/, '2 PT'],
  [/^one_point/, '1 PT'],
  [/^free_throw/, 'LL'],
];

export const shotTag = (type: string): string | null => SHOT_TAGS.find(([pattern]) => pattern.test(type))?.[1] ?? null;

const COACH_PLAY = /^(head_)?coach_/;

// Who a play is charged to: an athlete, the team as a whole (a timeout, a
// team turnover) or its coach. Null for one charged to nobody.
export type LivePlayActor =
  | { kind: 'athlete'; name: string; number: string; athleteId: string | null }
  | { kind: 'team' }
  | { kind: 'coach' };

export type LivePlayRow = {
  id: string;
  // The period it happened in; a play recorded before the clock started
  // counts in the first.
  period: number;
  // "08:42", or null for a play recorded before the clock started.
  clock: string | null;
  side: ReadPlaneSide | null;
  shot: string | null;
  label: string;
  actor: LivePlayActor | null;
  points: number;
  // The athlete's points after a basket of theirs, "(8 pts)" as the row
  // reads; null for any other play.
  athletePoints: number | null;
  home: string;
  away: string;
};

type Athlete = { name: string; number: string; athleteId: string | null };

const athletesOf = (response: ReadPlaneGameResponse): Map<string, Athlete> =>
  new Map(
    response.box_score.players.map((player) => [
      player.player_id,
      { name: player.name, number: player.number, athleteId: player.remote_player_id ?? null },
    ])
  );

const actorOf = (play: ReadPlanePlay, athletes: Map<string, Athlete>): LivePlayActor | null => {
  if (COACH_PLAY.test(play.type)) return { kind: 'coach' };
  const athlete = play.player_id ? athletes.get(play.player_id) : undefined;
  if (athlete) return { kind: 'athlete', ...athlete };
  return play.team_id ? { kind: 'team' } : null;
};

const pointsOf = (play: ReadPlanePlay): number => Number(play.points) || 0;

// Each athlete's points as of each of their baskets, in the game's order.
const runningPoints = (plays: ReadPlanePlay[]): Map<string, number> => {
  const totals = new Map<string, number>();
  const byPlay = new Map<string, number>();
  plays.forEach((play) => {
    const points = pointsOf(play);
    if (!play.player_id || points <= 0) return;
    const total = (totals.get(play.player_id) ?? 0) + points;
    totals.set(play.player_id, total);
    byPlay.set(play.operation_id, total);
  });
  return byPlay;
};

// The socket's play-by-play, newest first. Null for a game read by polling,
// which carries none.
export const livePlayRows = (response: ReadPlaneGameResponse): LivePlayRow[] | null => {
  if (!response.plays) return null;
  const sides = new Map(response.scoreboard.teams.map((team) => [team.team_id, team.side]));
  const athletes = athletesOf(response);
  const athletePoints = runningPoints(response.plays);

  return [...response.plays].reverse().map((play) => ({
    id: play.operation_id,
    period: play.game_time?.period ?? 1,
    clock: play.game_time ? formatRemainingMs(play.game_time.remaining_ms) : null,
    side: (play.team_id && sides.get(play.team_id)) || null,
    shot: shotTag(play.type),
    label: playLabel(play.type),
    actor: actorOf(play, athletes),
    points: pointsOf(play),
    athletePoints: athletePoints.get(play.operation_id) ?? null,
    home: play.score.home,
    away: play.score.away,
  }));
};

// Every period a play happened in, in order.
export const livePlayPeriods = (rows: LivePlayRow[]): number[] =>
  [...new Set(rows.map((row) => row.period))].sort((a, b) => a - b);

// The filter's chips: "1º Q" through the regulation periods, then "P1" for
// the first overtime.
export const playPeriodChip = (period: number, regulationPeriods: number): string =>
  period > regulationPeriods ? `P${period - regulationPeriods}` : `${period}º Q`;

// A period's heading in the list: "3º quarto", "1ª prorrogação".
export const playPeriodTitle = (period: number, regulationPeriods: number): string =>
  period > regulationPeriods ? `${period - regulationPeriods}ª prorrogação` : `${period}º quarto`;

export type PlayPeriodFilter = number | 'all';

export const playsInPeriod = (rows: LivePlayRow[], filter: PlayPeriodFilter): LivePlayRow[] =>
  filter === 'all' ? rows : rows.filter((row) => row.period === filter);

// Who the row names, then what happened: "Ana · Cesta de 2 pontos (8 pts)",
// "Clube · Tempo técnico", "Técnico · Falta técnica do técnico".
export const playDescription = (row: LivePlayRow, teamNames: Record<ReadPlaneSide, string>): string => {
  const who = (() => {
    if (!row.actor) return null;
    if (row.actor.kind === 'athlete') return row.actor.name;
    if (row.actor.kind === 'coach') return 'Técnico';
    return row.side ? teamNames[row.side] : null;
  })();
  const scored = row.athletePoints !== null ? ` (${row.athletePoints} pts)` : '';
  return `${who ? `${who} · ` : ''}${row.label}${scored}`;
};

import { BoxScoreRow } from '../../../models/GameDetail';
import { BASKETBALL_5X5 } from './boxScore';

// Who led each team, read from the same rows the box score draws, so it
// agrees with it, live updates included. The public game page lists more
// statistics (go-champs-web src/games/gameInsights.ts); a phone keeps the
// three a fan looks for first.

export const LEADER_STATS = ['points', 'rebounds', 'assists'] as const;

export type LeaderStat = (typeof LEADER_STATS)[number];

export const LEADER_LABELS: Record<LeaderStat, { label: string; description: string }> = {
  points: { label: 'PTS', description: 'Pontos' },
  rebounds: { label: 'REB', description: 'Rebotes' },
  assists: { label: 'ASS', description: 'Assistências' },
};

export type TeamLeader = {
  stat: LeaderStat;
  // The best value, or null when nobody on the team recorded the stat.
  value: number | null;
  // Every athlete tied on the best value; empty when nobody recorded it.
  players: BoxScoreRow[];
};

export type GameLeaders = { stat: LeaderStat; home: TeamLeader; away: TeamLeader }[];

const statValue = (row: BoxScoreRow, stat: LeaderStat): number => {
  const value = Number(row.stats[stat]);
  return Number.isFinite(value) ? value : 0;
};

const leaderOf = (rows: BoxScoreRow[], stat: LeaderStat): TeamLeader => {
  const top = Math.max(0, ...rows.map((row) => statValue(row, stat)));
  if (top === 0) return { stat, value: null, players: [] };
  return { stat, value: top, players: rows.filter((row) => statValue(row, stat) === top) };
};

// Only basketball 5x5 names these statistics, and a game where nobody
// recorded any of them yet (a live game before its first basket) has no
// leader to show.
export const gameLeaders = (sportSlug: string, home: BoxScoreRow[], away: BoxScoreRow[]): GameLeaders | null => {
  if (sportSlug !== BASKETBALL_5X5) return null;

  const leaders = LEADER_STATS.map((stat) => ({ stat, home: leaderOf(home, stat), away: leaderOf(away, stat) }));
  return leaders.some(({ home: h, away: a }) => h.value !== null || a.value !== null) ? leaders : null;
};

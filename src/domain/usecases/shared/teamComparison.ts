import { BASKETBALL_5X5 } from './boxScore';

// How the two teams compare, read from the same totals the box score draws,
// so it agrees with it, live updates included. The same numbers as the public
// game page (go-champs-web src/games/gameInsights.ts); a phone leaves the
// shooting percentages to the box score.

type Totals = Record<string, string>;

export const COMPARISON_STATS = [
  'points',
  'rebounds_offensive',
  'rebounds_defensive',
  'rebounds',
  'assists',
  'steals',
  'blocks',
  'turnovers',
  'fouls_personal',
  // A team's alone (GC-471): the points of its players who did not start.
  'bench_points',
] as const;

export type ComparisonStat = (typeof COMPARISON_STATS)[number];

export const COMPARISON_LABELS: Record<ComparisonStat, string> = {
  points: 'Pontos',
  rebounds_offensive: 'Rebotes ofensivos',
  rebounds_defensive: 'Rebotes defensivos',
  rebounds: 'Rebotes',
  assists: 'Assistências',
  steals: 'Roubadas',
  blocks: 'Tocos',
  turnovers: 'Erros',
  fouls_personal: 'Faltas pessoais',
  bench_points: 'Pontos do banco',
};

// Only a game the Play client sealed records the bench's points: any other
// has no such row.
const TEAM_ONLY_STATS: readonly ComparisonStat[] = ['bench_points'];

// The Read Plane counts a side's fouls as one statistic, not by type.
const FALLBACK_SLUGS: Partial<Record<ComparisonStat, string>> = { fouls_personal: 'fouls' };

const statValue = (totals: Totals, stat: ComparisonStat): number => {
  const fallback = FALLBACK_SLUGS[stat];
  const raw = stat in totals || !fallback ? totals[stat] : totals[fallback];
  const value = Number(raw);
  return Number.isFinite(value) ? value : 0;
};

export type ComparisonRow = {
  stat: ComparisonStat;
  label: string;
  home: number;
  away: number;
  // The home side's part of the bar, 0 to 100; an even split when both are 0.
  homeShare: number;
};

const shareOf = (home: number, away: number) => (home + away > 0 ? (home / (home + away)) * 100 : 50);

const comparedStats = (home: Totals, away: Totals) =>
  COMPARISON_STATS.filter((stat) => !TEAM_ONLY_STATS.includes(stat) || stat in home || stat in away);

const recordedAny = (totals: Totals) => COMPARISON_STATS.some((stat) => statValue(totals, stat) > 0);

// Only basketball 5x5 names these statistics, and a game with nothing recorded
// yet (a live game before its first basket) has nothing to compare.
export const teamComparison = (sportSlug: string, home: Totals, away: Totals): ComparisonRow[] | null => {
  if (sportSlug !== BASKETBALL_5X5 || !(recordedAny(home) || recordedAny(away))) return null;

  return comparedStats(home, away).map((stat) => {
    const homeValue = statValue(home, stat);
    const awayValue = statValue(away, stat);
    return { stat, label: COMPARISON_LABELS[stat], home: homeValue, away: awayValue, homeShare: shareOf(homeValue, awayValue) };
  });
};

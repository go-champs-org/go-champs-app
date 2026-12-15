import { BoxScoreRow } from '../../../models/GameDetail';
import { GameSide } from './teamPresentation';

// The game's standout athletes, one per statistic, read from the very rows the
// box score shows, so every number on a highlight is one the box score has.
// Same rule as the public game page (go-champs-web
// apps/public/src/games/gameHighlights.ts).

export type HighlightStat = 'points' | 'rebounds' | 'assists' | 'efficiency' | 'plus_minus' | 'two_point_made';

// Each sport's highlights, in the order they are tried: the first set whose
// statistics after the score were recorded at all is shown, and the last one
// when none were.
// - basketball 5x5: the top scorer, rebounder and passer; a game that recorded
//   neither a rebound nor an assist shows the top scorer, the most efficient
//   athlete and the best plus-minus instead.
// - basketball 3x3 records no rebound, assist or efficiency: the top scorer,
//   two-pointers and plus-minus.
const HIGHLIGHTS_BY_SPORT: Readonly<Record<string, readonly (readonly HighlightStat[])[]>> = {
  basketball_5x5: [
    ['points', 'rebounds', 'assists'],
    ['points', 'efficiency', 'plus_minus'],
  ],
  basketball_3x3: [['points', 'two_point_made', 'plus_minus']],
};

// The sports that have highlights.
export const HIGHLIGHT_SPORTS: readonly string[] = Object.keys(HIGHLIGHTS_BY_SPORT);

// What each highlight is, and the statistic beside its value.
export const HIGHLIGHT_KIND_LABELS: Readonly<Record<HighlightStat, string>> = {
  points: 'Cestinha',
  rebounds: 'Reboteiro',
  assists: 'Assistente',
  efficiency: 'Eficiência',
  plus_minus: 'Saldo em quadra',
  two_point_made: '2 pontos',
};

export const HIGHLIGHT_STAT_LABELS: Readonly<Record<HighlightStat, string>> = {
  points: 'PTS',
  rebounds: 'REB',
  assists: 'ASS',
  efficiency: 'EFF',
  plus_minus: '+/-',
  two_point_made: '2PT',
};

// A count leads only above zero. Efficiency and plus-minus can be negative, so
// they lead whenever the box score carries them.
const SIGNED_STATS: readonly HighlightStat[] = ['efficiency', 'plus_minus'];

// Who breaks a tie: the stat itself, then efficiency, then points; after that
// the box score's own order, home side first.
const TIE_BREAKERS: readonly string[] = ['efficiency', 'points'];

export type GameHighlight = {
  stat: HighlightStat;
  player: BoxScoreRow;
  team: GameSide;
  value: number;
};

type Candidate = { player: BoxScoreRow; team: GameSide };

const statOf = (player: BoxScoreRow, slug: string): number => {
  const value = Number(player.stats[slug]);
  return Number.isFinite(value) ? value : 0;
};

const recorded = (player: BoxScoreRow, slug: string): boolean =>
  player.stats[slug] !== undefined && player.stats[slug] !== '';

const byStats = (slugs: readonly string[]) => (a: Candidate, b: Candidate): number => {
  const decisive = slugs.find((slug) => statOf(a.player, slug) !== statOf(b.player, slug));
  return decisive ? statOf(b.player, decisive) - statOf(a.player, decisive) : 0;
};

const eligible = (stat: HighlightStat, { player }: Candidate): boolean =>
  SIGNED_STATS.includes(stat) ? recorded(player, stat) : statOf(player, stat) > 0;

const leaderOf = (candidates: Candidate[], stat: HighlightStat): GameHighlight | undefined => {
  const [best] = candidates.filter((candidate) => eligible(stat, candidate)).sort(byStats([stat, ...TIE_BREAKERS]));
  return best && { stat, player: best.player, team: best.team, value: statOf(best.player, stat) };
};

const anyRecorded = (candidates: Candidate[], slug: string): boolean =>
  candidates.some(({ player }) => statOf(player, slug) > 0);

// The score leads every set; what tells the sets apart is the rest of them.
const setRecorded = (candidates: Candidate[], stats: readonly HighlightStat[]): boolean =>
  stats.slice(1).some((stat) => anyRecorded(candidates, stat));

const highlightStats = (sportSlug: string, candidates: Candidate[]): readonly HighlightStat[] => {
  const sets = HIGHLIGHTS_BY_SPORT[sportSlug] ?? [];
  return sets.find((stats) => setRecorded(candidates, stats)) ?? sets[sets.length - 1] ?? [];
};

// One athlete per statistic of the sport's set, at most three; a statistic
// nobody leads is left out, and a game with nothing recorded, or of a sport
// without highlights, has none.
export const gameHighlights = (sportSlug: string, homeRows: BoxScoreRow[], awayRows: BoxScoreRow[]): GameHighlight[] => {
  const candidates: Candidate[] = [
    ...homeRows.map((player) => ({ player, team: 'home' as const })),
    ...awayRows.map((player) => ({ player, team: 'away' as const })),
  ];

  return highlightStats(sportSlug, candidates)
    .map((stat) => leaderOf(candidates, stat))
    .filter((highlight): highlight is GameHighlight => highlight !== undefined);
};

// "+7" for a plus-minus above zero; every other value as it is.
export const highlightValue = ({ stat, value }: GameHighlight): string =>
  stat === 'plus_minus' && value > 0 ? `+${value}` : String(value);

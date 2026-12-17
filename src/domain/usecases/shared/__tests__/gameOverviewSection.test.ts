import { GameBoxScore, PeriodScore } from '../../../../models/GameDetail';
import { gameOverviewSection } from '../gameOverviewSection';

const PERIODS: PeriodScore[] = [
  { period: 1, home: 10, away: 6 },
  { period: 2, home: 14, away: 9 },
];

const boxScore = (homePoints = '24', awayPoints = '15'): GameBoxScore => ({
  columns: [],
  ranking: [],
  home: { teamId: 'a', teamName: 'Alpha', logoUrl: null, rows: [{ playerId: 'ana', name: 'Ana', stats: { points: homePoints } }], totals: {} },
  away: { teamId: 'b', teamName: 'Beta', logoUrl: null, rows: [{ playerId: 'bia', name: 'Bia', stats: { points: awayPoints } }], totals: {} },
});

const sources = (overrides: Partial<Parameters<typeof gameOverviewSection>[0]> = {}) => ({
  sportSlug: 'basketball_5x5',
  game: { result_type: 'automatic', period_scores: PERIODS },
  isLive: false,
  boxScore: boxScore(),
  regulationPeriods: 4,
  ...overrides,
});

describe('gameOverviewSection', () => {
  it('shows the score by period and the highlights of a finished game that has both', () => {
    const section = gameOverviewSection(sources());

    expect(section?.periodTable.headers).toEqual(['1º', '2º', 'T']);
    expect(section?.highlights.map(({ player }) => player.playerId)).toEqual(['ana']);
  });

  it('covers 3x3 as well', () => {
    expect(gameOverviewSection(sources({ sportSlug: 'basketball_3x3' }))).not.toBeNull();
  });

  it('shows neither for a game without a score by period', () => {
    expect(gameOverviewSection(sources({ game: { result_type: 'automatic', period_scores: null } }))).toBeNull();
    expect(gameOverviewSection(sources({ game: { result_type: null, period_scores: [] } }))).toBeNull();
  });

  it('shows neither for a game without highlights', () => {
    expect(gameOverviewSection(sources({ boxScore: null }))).toBeNull();
    expect(gameOverviewSection(sources({ boxScore: boxScore('0', '0') }))).toBeNull();
  });

  it('shows neither for a game in play, a walkover, or another sport', () => {
    expect(gameOverviewSection(sources({ isLive: true }))).toBeNull();
    expect(gameOverviewSection(sources({ game: { result_type: 'home_team_walkover', period_scores: PERIODS } }))).toBeNull();
    expect(gameOverviewSection(sources({ game: { result_type: 'away_team_walkover', period_scores: PERIODS } }))).toBeNull();
    expect(gameOverviewSection(sources({ sportSlug: 'volleyball' }))).toBeNull();
  });

  describe('a live game', () => {
    const live = [
      { period: 1, home: 10, away: 6 },
      { period: 2, home: null, away: null },
    ];

    it("reads a Play game's score by period off the Read Plane, the highlights off the live box score", () => {
      const section = gameOverviewSection(sources({ isLive: true, livePeriodScores: live }));
      expect(section?.periodTable.headers).toEqual(['1º', '2º', 'T']);
      expect(section?.periodTable.home).toEqual({ scores: [10, null], total: 10 });
      expect(section?.highlights.map(({ player }) => player.playerId)).toEqual(['ana']);
    });

    it("never reads the API's score by period while the game is played", () => {
      expect(gameOverviewSection(sources({ isLive: true }))).toBeNull();
      expect(gameOverviewSection(sources({ isLive: true, livePeriodScores: null }))).toBeNull();
    });

    it('shows neither for a walkover or without highlights', () => {
      expect(gameOverviewSection(sources({ isLive: true, livePeriodScores: live, boxScore: null }))).toBeNull();
      expect(
        gameOverviewSection(sources({ isLive: true, livePeriodScores: live, game: { result_type: 'home_team_walkover', period_scores: null } }))
      ).toBeNull();
    });
  });
});


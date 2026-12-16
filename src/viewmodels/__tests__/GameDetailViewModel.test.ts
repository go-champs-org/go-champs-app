import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppError } from '../../core/errors/AppError';
import { container } from '../../di/container';
import { readPlaneGame, readPlanePlay, readPlanePlayer } from '../../test/fixtures/readPlaneFixtures';
import { useGameDetailViewModel } from '../GameDetailViewModel';
import { resetReadPlaneFeeds } from '../readPlaneFeed';

// The live feed reads whether its screen is in front; outside a navigator it is.
jest.mock('@react-navigation/native', () => ({ NavigationContext: jest.requireActual('react').createContext(undefined) }));
jest.mock('../../di/container', () => ({
  container: {
    getGameOverview: { execute: jest.fn() },
    getLiveScore: { execute: jest.fn() },
    getReadPlaneGame: { execute: jest.fn() },
  },
}));

const getOverview = container.getGameOverview.execute as jest.Mock;
const getLive = container.getLiveScore.execute as jest.Mock;
const getReadPlane = container.getReadPlaneGame.execute as jest.Mock;

const game = (overrides: Record<string, unknown> = {}) => ({
  id: 'game-1',
  phase_id: 'p1',
  datetime: '2026-01-01T10:00:00.000Z',
  location: 'Court 1',
  city: null,
  court: null,
  number: null,
  result_type: null,
  home_score: 10,
  away_score: 8,
  home_placeholder: null,
  away_placeholder: null,
  is_finished: true,
  live_state: 'ended',
  live_started_at: null,
  live_ended_at: null,
  youtube_code: null,
  info: null,
  assets: [],
  officials: [],
  web_url: null,
  home_team: { id: 'a', name: 'Alpha', logo_url: null, tri_code: 'A', players: [] },
  away_team: { id: 'b', name: 'Beta', logo_url: null, tri_code: 'B', players: [] },
  ...overrides,
});

const row = (playerId: string, stats: Record<string, string>, photoUrl = '') => ({ playerId, name: playerId, photoUrl, stats });

const boxScore = {
  columns: [{ slug: 'points', label: 'PTS', description: 'Pontos' }],
  ranking: ['points'],
  home: { teamId: 'a', teamName: 'Alpha', logoUrl: null, rows: [row('a1', { points: '2' }, 'photo-a1'), row('a2', { points: '9' })], totals: { points: '11' } },
  away: { teamId: 'b', teamName: 'Beta', logoUrl: null, rows: [row('b1', { points: '4' })], totals: { points: '4' } },
};

const overview = (gameOverrides: Record<string, unknown> = {}, rest: Record<string, unknown> = {}) => ({
  game: game(gameOverrides),
  sportSlug: 'basketball_5x5',
  liveSiteUpdate: null,
  boxScore,
  ...rest,
});

const liveUpdate = (ended = false) => ({
  score: { homeScore: 21, awayScore: 19 },
  ended,
  period: { type: 'quarter', number: 3 },
  timeLeft: '04:10',
  boxScore: {
    home: { rows: [row('a1', { points: '15' }), row('a3', { points: '6' })], totals: { points: '21' } },
    away: { rows: [row('b1', { points: '19' })], totals: { points: '19' } },
  },
});

describe('useGameDetailViewModel', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => resetReadPlaneFeeds());

  it('loads a finished game with its saved, ranked box score and no live feed', async () => {
    getOverview.mockResolvedValue(overview());
    const { result } = renderHook(() => useGameDetailViewModel('game-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.game?.id).toBe('game-1');
    expect(result.current.error).toBeNull();
    expect(result.current.isLive).toBe(false);
    expect(result.current.score).toEqual({ homeScore: 10, awayScore: 8 });
    expect(result.current.periodLabel).toBeNull();
    expect(result.current.boxScore?.home.rows.map((item) => item.playerId)).toEqual(['a2', 'a1']);
    expect(getLive).not.toHaveBeenCalled();
  });

  it('opens a finished game with its score by period and highlights', async () => {
    const periodScores = [{ period: 1, home: 5, away: 4 }, { period: 2, home: 5, away: 4 }, { period: 5, home: 0, away: 0 }];
    getOverview.mockResolvedValue(overview({ period_scores: periodScores }, { regulationPeriods: 4 }));
    const { result } = renderHook(() => useGameDetailViewModel('game-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.overviewSection?.periodTable.headers).toEqual(['1º', '2º', 'P1', 'T']);
    expect(result.current.overviewSection?.highlights.map(({ stat, player }) => [stat, player.playerId])).toEqual([['points', 'a2']]);
  });

  it('opens a finished game without a score by period with neither', async () => {
    getOverview.mockResolvedValue(overview({}, { regulationPeriods: 4 }));
    const { result } = renderHook(() => useGameDetailViewModel('game-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.overviewSection).toBeNull();
  });

  it('splits a game with a box score into tabs, with its comparison and details', async () => {
    getOverview.mockResolvedValue(overview({ number: '41', officials: [{ id: 'o1', official_id: 'x', role: 'scorer', official: { id: 'x', name: 'Ana' } }] }));
    const { result } = renderHook(() => useGameDetailViewModel('game-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.hasTabs).toBe(true);
    expect(result.current.comparison?.[0]).toMatchObject({ stat: 'points', home: 11, away: 4 });
    expect(result.current.leaders?.[0].home.players.map((player) => player.playerId)).toEqual(['a2']);
    expect(result.current.details?.info.find((item) => item.key === 'number')?.value).toBe('41');
    expect(result.current.details?.officials).toEqual([{ id: 'o1', name: 'Ana', role: 'Apontador' }]);
  });

  it('keeps a walkover out of tabs and without a comparison', async () => {
    getOverview.mockResolvedValue(overview({ result_type: 'home_team_walkover' }));
    const { result } = renderHook(() => useGameDetailViewModel('game-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.hasTabs).toBe(false);
    expect(result.current.comparison).toBeNull();
    expect(result.current.leaders).toBeNull();
    expect(result.current.details).not.toBeNull();
  });

  it('gives a game still to be played its details without tabs', async () => {
    getOverview.mockResolvedValue(overview({ is_finished: false, live_state: 'not_started', home_score: 0, away_score: 0 }, { boxScore: null }));
    const { result } = renderHook(() => useGameDetailViewModel('game-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.hasTabs).toBe(false);
    expect(result.current.comparison).toBeNull();
    expect(result.current.details?.info.map((item) => item.label)).toEqual([
      'Cidade', 'Local', 'Quadra', 'Número do jogo', 'Data e hora', 'Início', 'Término',
    ]);
  });

  it('shows no score for a game still to be played', async () => {
    getOverview.mockResolvedValue(overview({ is_finished: false, live_state: 'not_started', home_score: 0, away_score: 0 }, { boxScore: null }));
    const { result } = renderHook(() => useGameDetailViewModel('game-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.score).toBeNull();
    expect(result.current.boxScore).toBeNull();
  });

  it('reads score, period and box score off one live feed for full live updates', async () => {
    getOverview.mockResolvedValue(overview({ is_finished: false, live_state: 'in_progress' }, { liveSiteUpdate: 'full-live-update' }));
    getLive.mockResolvedValue(liveUpdate());
    const { result } = renderHook(() => useGameDetailViewModel('game-1'));
    await waitFor(() => expect(result.current.score).toEqual({ homeScore: 21, awayScore: 19 }));
    expect(result.current.isLive).toBe(true);
    expect(result.current.periodLabel).toBe('3º quarto · 04:10');
    expect(result.current.boxScore?.home.rows).toEqual([row('a1', { points: '15' }, 'photo-a1'), row('a3', { points: '6' })]);
    expect(result.current.boxScore?.home.totals).toEqual({ points: '21' });
    expect(getLive).toHaveBeenCalledTimes(1);
  });

  it('keeps the saved box score of a live game without full live updates', async () => {
    getOverview.mockResolvedValue(overview({ is_finished: false, live_state: 'in_progress' }, { sportSlug: 'volleyball' }));
    getLive.mockResolvedValue(liveUpdate());
    const { result } = renderHook(() => useGameDetailViewModel('game-1'));
    await waitFor(() => expect(result.current.score).toEqual({ homeScore: 21, awayScore: 19 }));
    expect(result.current.periodLabel).toBeNull();
    expect(result.current.boxScore?.home.totals).toEqual({ points: '11' });
  });

  it('drops the live badge once the scoreboard reports the game ended', async () => {
    getOverview.mockResolvedValue(overview({ is_finished: false, live_state: 'in_progress' }));
    getLive.mockResolvedValue(liveUpdate(true));
    const { result } = renderHook(() => useGameDetailViewModel('game-1'));
    await waitFor(() => expect(result.current.score).toEqual({ homeScore: 21, awayScore: 19 }));
    expect(result.current.isLive).toBe(false);
    expect(result.current.periodLabel).toBeNull();
  });

  it('surfaces errors', async () => {
    getOverview.mockRejectedValue(new AppError('falhou', 500));
    const { result } = renderHook(() => useGameDetailViewModel('missing'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('falhou');
    expect(result.current.game).toBeNull();
    expect(result.current.boxScore).toBeNull();
    expect(result.current.score).toBeNull();
  });

  it('uses fallback message for unknown errors', async () => {
    getOverview.mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useGameDetailViewModel('missing'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Não foi possível carregar o detalhe do jogo.');
  });

  it('ignores a response that lands after unmount', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    let reject: (reason: unknown) => void = () => undefined;
    getOverview
      .mockReturnValueOnce(new Promise((done) => { resolve = done; }))
      .mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
    const first = renderHook(() => useGameDetailViewModel('game-1'));
    first.unmount();
    await act(async () => { resolve(overview()); });
    expect(first.result.current.game).toBeNull();
    const second = renderHook(() => useGameDetailViewModel('game-1'));
    second.unmount();
    await act(async () => { reject(new Error('late')); });
    expect(second.result.current.error).toBeNull();
  });

  it('loads again on retry', async () => {
    getOverview.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(overview());
    const { result } = renderHook(() => useGameDetailViewModel('game-1', 'https://api.example/v1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.game).toBeNull();
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.game).not.toBeNull());
    expect(getOverview).toHaveBeenCalledTimes(2);
    expect(getOverview).toHaveBeenCalledWith('game-1', 'https://api.example/v1');
  });

  it('refreshes behind the game on screen', async () => {
    getOverview.mockResolvedValue(overview());
    const { result } = renderHook(() => useGameDetailViewModel('game-1'));
    await waitFor(() => expect(result.current.game).not.toBeNull());
    getOverview.mockResolvedValueOnce(overview({ home_score: 30 }));

    act(() => result.current.refresh());
    expect(result.current.refreshing).toBe(true);
    expect(result.current.loading).toBe(false);
    expect(result.current.game?.home_score).toBe(10);
    await waitFor(() => expect(result.current.refreshing).toBe(false));
    expect(result.current.game?.home_score).toBe(30);
    expect(result.current.refreshError).toBeNull();
  });

  it('keeps the game when a refresh fails', async () => {
    getOverview.mockResolvedValue(overview());
    const { result } = renderHook(() => useGameDetailViewModel('game-1'));
    await waitFor(() => expect(result.current.game).not.toBeNull());
    getOverview.mockRejectedValueOnce(new Error('offline'));

    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.refreshing).toBe(false));
    expect(result.current.game?.home_score).toBe(10);
    expect(result.current.error).toBeNull();
    expect(result.current.refreshError).toBe('Não foi possível atualizar. Puxe a tela para tentar novamente.');
  });

  describe('a Play tournament', () => {
    const playOverview = (sportSlug = 'basketball_5x5', liveSiteUpdate: string | null = 'full-live-update') =>
      overview({ is_finished: false, live_state: 'in_progress' }, { sportSlug, liveSiteUpdate, recordingPlatform: 'play' });
    const projection = (overrides = {}) =>
      readPlaneGame({
        scoreboard: { teams: [{ team_id: 'a', side: 'home', score: '21' }, { team_id: 'b', side: 'away', score: '19' }] },
        clock: { period: 3, remaining_ms: 249100, running: false },
        box_score: {
          player_columns: ['points'],
          players: [
            readPlanePlayer({ remote_player_id: 'a1', team_id: 'a', name: 'a1', cells: [{ key: 'points', value: '15' }] }),
            readPlanePlayer({ remote_player_id: null, team_id: 'a', name: 'Mesa', cells: [{ key: 'points', value: '6' }] }),
            readPlanePlayer({ remote_player_id: 'b1', team_id: 'b', name: 'b1', cells: [{ key: 'points', value: '19' }] }),
          ],
        },
        ...overrides,
      });

    it('reads the score, the clock and the box score off the Read Plane', async () => {
      getOverview.mockResolvedValue(playOverview());
      getReadPlane.mockResolvedValue({ status: 'updated', game: projection(), etag: '"1-1"' });
      const { result } = renderHook(() => useGameDetailViewModel('game-1'));
      await waitFor(() => expect(result.current.score).toEqual({ homeScore: 21, awayScore: 19 }));
      expect(getLive).not.toHaveBeenCalled();
      expect(result.current.isLive).toBe(true);
      expect(result.current.periodLabel).toBe('3º quarto · 04:10');
      const columns = result.current.boxScore?.columns.map((column) => column.slug) ?? [];
      expect(columns).toContain('fouls');
      expect(columns).not.toContain('fouls_personal');
      expect(result.current.boxScore?.home.rows.map((item) => [item.playerId, item.photoUrl])).toEqual([['a1', 'photo-a1'], ['', '']]);
      expect(result.current.boxScore?.home.totals).toMatchObject({ points: '21' });
    });

    it('fills the summary tab live off the Read Plane: leaders and comparison, no period scores yet', async () => {
      getOverview.mockResolvedValue(playOverview());
      getReadPlane.mockResolvedValue({ status: 'updated', game: projection(), etag: null });
      const { result } = renderHook(() => useGameDetailViewModel('game-1'));
      await waitFor(() => expect(result.current.score).toEqual({ homeScore: 21, awayScore: 19 }));
      expect(result.current.hasTabs).toBe(true);
      expect(result.current.leaders?.[0].home).toMatchObject({ value: 15 });
      expect(result.current.leaders?.[0].home.players.map((player) => player.playerId)).toEqual(['a1']);
      expect(result.current.comparison?.[0]).toMatchObject({ stat: 'points', home: 21, away: 19 });
      expect(result.current.overviewSection).toBeNull();
      expect(result.current.details).not.toBeNull();
    });

    it('shows the time alone where the sport names no period', async () => {
      getOverview.mockResolvedValue(playOverview('basketball_3x3'));
      getReadPlane.mockResolvedValue({ status: 'updated', game: projection({ clock: { period: 1, remaining_ms: 312000, running: true } }), etag: null });
      const { result } = renderHook(() => useGameDetailViewModel('game-1'));
      await waitFor(() => expect(result.current.periodLabel).toBe('05:12'));
      expect(result.current.boxScore?.columns.map((column) => column.slug)).toEqual(['points']);
    });

    it('shows no time without a clock', async () => {
      getOverview.mockResolvedValue(playOverview('basketball_3x3'));
      getReadPlane.mockResolvedValue({ status: 'updated', game: projection({ clock: null }), etag: null });
      const { result } = renderHook(() => useGameDetailViewModel('game-1'));
      await waitFor(() => expect(result.current.score).toEqual({ homeScore: 21, awayScore: 19 }));
      expect(result.current.periodLabel).toBeNull();
    });

    it('keeps the saved box score without full live updates', async () => {
      getOverview.mockResolvedValue(playOverview('basketball_5x5', null));
      getReadPlane.mockResolvedValue({ status: 'updated', game: projection(), etag: null });
      const { result } = renderHook(() => useGameDetailViewModel('game-1'));
      await waitFor(() => expect(result.current.score).toEqual({ homeScore: 21, awayScore: 19 }));
      expect(result.current.boxScore?.columns).toEqual(boxScore.columns);
      expect(result.current.boxScore?.home.totals).toEqual({ points: '11' });
    });

    it("opens the summary with the Read Plane's live score by period and the live highlights", async () => {
      getOverview.mockResolvedValue(playOverview());
      getReadPlane.mockResolvedValue({
        status: 'updated',
        game: projection({ period_scores: [{ period: 1, home: '12', away: '10' }, { period: 3, home: '9', away: '9' }] }),
        etag: null,
      });
      const { result } = renderHook(() => useGameDetailViewModel('game-1'));
      await waitFor(() => expect(result.current.overviewSection).not.toBeNull());
      expect(result.current.overviewSection?.periodTable).toEqual({
        headers: ['1º', '2º', '3º', '4º', 'T'],
        home: { scores: [12, 0, 9, null], total: 21 },
        away: { scores: [10, 0, 9, null], total: 19 },
      });
      expect(result.current.overviewSection?.highlights.length).toBeGreaterThan(0);
    });

    it('lists the plays the live feed carries, newest first, in the Jogadas tab', async () => {
      getOverview.mockResolvedValue(playOverview());
      getReadPlane.mockResolvedValue({
        status: 'updated',
        game: projection({
          plays: [
            readPlanePlay({ operation_id: 'op-1', team_id: 'a' }),
            readPlanePlay({ operation_id: 'op-2', team_id: 'b', player_id: null, type: 'team_timeout', points: '0' }),
          ],
        }),
        etag: null,
      });
      const { result } = renderHook(() => useGameDetailViewModel('game-1'));
      await waitFor(() => expect(result.current.playByPlay).toMatchObject({ kind: 'live' }));
      const playByPlay = result.current.playByPlay;
      expect(playByPlay?.kind === 'live' && playByPlay.rows?.map((entry) => [entry.id, entry.side])).toEqual([
        ['op-2', 'away'],
        ['op-1', 'home'],
      ]);
      expect(result.current.regulationPeriods).toBe(4);
    });

    it('has the Jogadas tab without plays while the Read Plane is polled', async () => {
      getOverview.mockResolvedValue(playOverview());
      getReadPlane.mockResolvedValue({ status: 'updated', game: projection(), etag: null });
      const { result } = renderHook(() => useGameDetailViewModel('game-1'));
      await waitFor(() => expect(result.current.score).toEqual({ homeScore: 21, awayScore: 19 }));
      expect(result.current.playByPlay).toEqual({ kind: 'live', rows: null });
    });

    it('links a finished Play game to the public game page for its plays', async () => {
      getOverview.mockResolvedValue(
        overview({ web_url: 'https://go-champs.com/pt/org/t/game/game-1' }, { recordingPlatform: 'play' })
      );
      const { result } = renderHook(() => useGameDetailViewModel('game-1'));
      await waitFor(() => expect(result.current.game).not.toBeNull());
      expect(result.current.playByPlay).toEqual({ kind: 'finished', webUrl: 'https://go-champs.com/pt/org/t/game/game-1' });
      expect(getReadPlane).not.toHaveBeenCalled();
    });

    it('has no Jogadas tab for a finished Play game without a page, nor a scoreboard game', async () => {
      getOverview.mockResolvedValueOnce(overview({}, { recordingPlatform: 'play' }));
      const { result } = renderHook(() => useGameDetailViewModel('game-1'));
      await waitFor(() => expect(result.current.game).not.toBeNull());
      expect(result.current.playByPlay).toBeNull();

      getOverview.mockResolvedValueOnce(overview({ web_url: 'https://go-champs.com/g' }, { recordingPlatform: 'scoreboard' }));
      const other = renderHook(() => useGameDetailViewModel('game-2'));
      await waitFor(() => expect(other.result.current.game).not.toBeNull());
      expect(other.result.current.playByPlay).toBeNull();
    });

    it('drops the live badge once the record is finished', async () => {
      getOverview.mockResolvedValue(playOverview());
      getReadPlane.mockResolvedValue({ status: 'updated', game: projection({ game_status: 'finished' }), etag: null });
      const { result } = renderHook(() => useGameDetailViewModel('game-1'));
      await waitFor(() => expect(result.current.score).toEqual({ homeScore: 21, awayScore: 19 }));
      expect(result.current.isLive).toBe(false);
      expect(result.current.periodLabel).toBeNull();
    });
  });
});

import { API_CONFIG } from '../../../../core/config/apiConfig';
import { readPlaneGame } from '../../../../test/fixtures/readPlaneFixtures';
import {
  formatRemainingMs,
  READ_PLANE_POLLING_INTERVAL_MS,
  readPlaneBaseUrlFor,
  readPlaneBasketballPeriod,
  readPlaneCardClockLabel,
  readPlaneClockLabel,
  readPlaneGameEnded,
  readPlaneGameUrl,
  readPlaneKeyedGameUrl,
  readPlaneKeyFor,
  readPlaneLiveProtocols,
  readPlaneLiveUrl,
  readPlaneNextTickMs,
  readPlaneRemainingMs,
  readPlaneScore,
  recordingPlatformOf,
  toReadPlaneLiveUpdate,
} from '../readPlane';

describe('readPlane', () => {
  it('polls every five seconds, the Read contract interval', () => {
    expect(READ_PLANE_POLLING_INTERVAL_MS).toBe(5000);
  });

  it.each([
    [{ recording_platform: 'play' }, 'play'],
    [{ recording_platform: 'scoreboard' }, 'scoreboard'],
    [{ recording_platform: 'something-new' }, 'scoreboard'],
    [{ recording_platform: null }, 'scoreboard'],
    [{}, 'scoreboard'],
    [null, 'scoreboard'],
    [undefined, 'scoreboard'],
  ])('reads the recording platform of %o as %s', (setting, expected) => {
    expect(recordingPlatformOf(setting)).toBe(expected);
  });

  it.each([
    [undefined, 'https://play-read.go-champs.com'],
    ['https://api.go-champs.com/v1', 'https://play-read.go-champs.com'],
    ['https://go-champs-api-staging.herokuapp.com/v1', 'https://play-read-staging.go-champs.com'],
    ['https://go-champs-api-staging.herokuapp.com', 'https://play-read-staging.go-champs.com'],
    ['https://elsewhere.example/v1', null],
  ])('reads the API %s from the Read Plane %s', (apiBaseUrl, expected) => {
    expect(readPlaneBaseUrlFor(apiBaseUrl)).toBe(expected);
  });

  it('addresses a game by its API id', () => {
    expect(readPlaneGameUrl('https://play-read.go-champs.com/', 'game-1')).toBe('https://play-read.go-champs.com/v1/games/game-1');
  });

  it('reads the score off its decimal strings, and a side it cannot read as zero', () => {
    expect(readPlaneScore(readPlaneGame())).toEqual({ homeScore: 42, awayScore: 39 });
    const oneSide = readPlaneGame({ scoreboard: { teams: [{ team_id: 'h', side: 'home', score: 'x' }] } });
    expect(readPlaneScore(oneSide)).toEqual({ homeScore: 0, awayScore: 0 });
  });

  it.each([
    ['created', false],
    ['recording', false],
    ['under_review', false],
    ['finished', true],
  ])('reads a %s game as ended: %s', (status, expected) => {
    expect(readPlaneGameEnded(readPlaneGame({ game_status: status }))).toBe(expected);
  });

  it('names quarters, then overtimes counted from one', () => {
    const clock = (period: number) => ({ period, remaining_ms: 0, running: false });
    expect(readPlaneBasketballPeriod(clock(1))).toEqual({ type: 'quarter', number: 1 });
    expect(readPlaneBasketballPeriod(clock(4))).toEqual({ type: 'quarter', number: 4 });
    expect(readPlaneBasketballPeriod(clock(5))).toEqual({ type: 'overtime', number: 1 });
    expect(readPlaneBasketballPeriod(clock(6))).toEqual({ type: 'overtime', number: 2 });
    expect(readPlaneBasketballPeriod(clock(0))).toBeNull();
    expect(readPlaneBasketballPeriod(null)).toBeNull();
  });

  it.each([
    [597300, '09:58'],
    [600000, '10:00'],
    [35700, '00:36'],
    [1, '00:01'],
    [0, '00:00'],
    [-500, '00:00'],
  ])('shows %i ms left as %s, rounded up to whole seconds', (remainingMs, expected) => {
    expect(formatRemainingMs(remainingMs)).toBe(expected);
  });

  it('maps a projection to the live update the screens read', () => {
    const update = toReadPlaneLiveUpdate(readPlaneGame({ clock: { period: 6, remaining_ms: 61500, running: false } }), 'basketball_5x5');
    expect(update).toMatchObject({
      score: { homeScore: 42, awayScore: 39 },
      ended: false,
      period: { type: 'overtime', number: 2 },
      timeLeft: '01:02',
    });
    expect(update.boxScore.home.rows).toEqual([]);
  });

  it('shows no period and no time without a clock', () => {
    const update = toReadPlaneLiveUpdate(readPlaneGame({ clock: null, game_status: 'finished' }), 'basketball_3x3');
    expect(update).toMatchObject({ ended: true, period: null, timeLeft: null });
  });

  it.each([
    [{ period: { type: 'quarter' as const, number: 3 }, timeLeft: '04:10' }, 'basketball_5x5', '3º quarto · 04:10'],
    [{ period: { type: 'overtime' as const, number: 1 }, timeLeft: '01:02' }, 'basketball_5x5', '1ª prorrogação · 01:02'],
    [{ period: null, timeLeft: '04:10' }, 'basketball_5x5', '04:10'],
    [{ period: { type: 'quarter' as const, number: 1 }, timeLeft: '05:12' }, 'basketball_3x3', '05:12'],
    [{ period: null, timeLeft: null }, 'basketball_5x5', null],
    [{ period: null, timeLeft: null }, undefined, null],
  ])('reads the clock %o of a %s game beside the badge as %s', (update, sportSlug, expected) => {
    expect(readPlaneClockLabel(update, sportSlug)).toBe(expected);
  });

  it.each([
    [{ period: { type: 'quarter' as const, number: 1 }, timeLeft: '10:00' }, 'P1 · 10:00'],
    [{ period: { type: 'quarter' as const, number: 4 }, timeLeft: '00:36' }, 'P4 · 00:36'],
    [{ period: { type: 'overtime' as const, number: 1 }, timeLeft: '05:00' }, 'P5 · 05:00'],
    [{ period: { type: 'overtime' as const, number: 2 }, timeLeft: '01:02' }, 'P6 · 01:02'],
    [{ period: null, timeLeft: '04:10' }, '04:10'],
    [{ period: null, timeLeft: null }, null],
  ])("reads the clock %o in a card's footer as %s", (update, expected) => {
    expect(readPlaneCardClockLabel(update)).toBe(expected);
  });

  describe('client key (GC-486, GC-488)', () => {
    beforeEach(() => {
      jest.replaceProperty(API_CONFIG, 'readPlaneKey', 'gck_prod');
      jest.replaceProperty(API_CONFIG, 'stagingReadPlaneKey', 'gck_staging');
    });

    afterEach(() => jest.restoreAllMocks());

    it("picks each deployment's own key", () => {
      expect(readPlaneKeyFor('https://play-read.go-champs.com')).toBe('gck_prod');
      expect(readPlaneKeyFor('https://play-read-staging.go-champs.com')).toBe('gck_staging');
    });

    it('carries the key in the query string of a poll, and nothing without one', () => {
      expect(readPlaneKeyedGameUrl('https://play-read.go-champs.com/', 'game-1')).toBe(
        'https://play-read.go-champs.com/v1/games/game-1?key=gck_prod'
      );
      expect(readPlaneKeyedGameUrl('https://play-read.go-champs.com', 'game-1', 'a+b')).toBe(
        'https://play-read.go-champs.com/v1/games/game-1?key=a%2Bb'
      );
      expect(readPlaneKeyedGameUrl('https://play-read.go-champs.com', 'game-1', '')).toBe(
        'https://play-read.go-champs.com/v1/games/game-1'
      );
    });

    it('opens the live socket on the same host, the key as a subprotocol', () => {
      expect(readPlaneLiveUrl('https://play-read.go-champs.com', 'game-1')).toBe('wss://play-read.go-champs.com/v1/games/game-1/live');
      expect(readPlaneLiveUrl('http://localhost:8787', 'game-1')).toBe('ws://localhost:8787/v1/games/game-1/live');
      expect(readPlaneLiveProtocols('gck_prod')).toEqual(['gochamps-live', 'key.gck_prod']);
      expect(readPlaneLiveProtocols('')).toEqual(['gochamps-live']);
    });
  });

  describe('the clock as counted down (Read contract, Game clock)', () => {
    const running = { period: 1, remaining_ms: 597300, running: true };

    it('counts a running pushed clock down from when it arrived, never below zero', () => {
      expect(readPlaneRemainingMs(running, 1000, 3000)).toBe(595300);
      expect(readPlaneRemainingMs(running, 1000, 999_999)).toBe(0);
      expect(readPlaneRemainingMs(running, 5000, 1000)).toBe(597300);
    });

    it('shows a stopped clock, or a polled one, as served', () => {
      expect(readPlaneRemainingMs({ ...running, running: false }, 1000, 3000)).toBe(597300);
      expect(readPlaneRemainingMs(running, null, 3000)).toBe(597300);
    });

    it('waits until the shown second changes', () => {
      expect(readPlaneNextTickMs(597300)).toBe(300);
      expect(readPlaneNextTickMs(597000)).toBe(1000);
      expect(readPlaneNextTickMs(0)).toBeNull();
    });

    it('reads the time from the counted clock when given one', () => {
      expect(toReadPlaneLiveUpdate(readPlaneGame(), 'basketball_5x5', 59_100).timeLeft).toBe('01:00');
      expect(toReadPlaneLiveUpdate(readPlaneGame({ clock: null }), 'basketball_5x5', 59_100).timeLeft).toBeNull();
    });
  });
});

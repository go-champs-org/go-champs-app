import { API_CONFIG } from '../../../core/config/apiConfig';
import { AppError } from '../../../core/errors/AppError';
import { readPlaneGame } from '../../../test/fixtures/readPlaneFixtures';
import { GoChampsReadPlaneRepository } from '../GoChampsReadPlaneRepository';

const BASE = 'https://play-read.go-champs.com';

describe('GoChampsReadPlaneRepository', () => {
  it('reads a game from the Read Plane without credentials and keeps its ETag', async () => {
    const game = readPlaneGame();
    const request = jest.fn().mockResolvedValue({ ok: true, status: 200, data: game, headers: { etag: '"1-1234"' } });
    await expect(new GoChampsReadPlaneRepository({ request }).getGame(BASE, 'game-1', null)).resolves.toEqual({
      status: 'updated',
      game,
      etag: '"1-1234"',
    });
    expect(request).toHaveBeenCalledWith({
      endpoint: 'https://play-read.go-champs.com/v1/games/game-1',
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
  });

  it("reads with the app's client key for the deployment", async () => {
    jest.replaceProperty(API_CONFIG, 'stagingReadPlaneKey', 'gck_staging');
    const request = jest.fn().mockResolvedValue({ ok: true, status: 200, data: readPlaneGame(), headers: {} });
    await new GoChampsReadPlaneRepository({ request }).getGame('https://play-read-staging.go-champs.com', 'game-1', null);
    expect(request.mock.calls[0][0].endpoint).toBe('https://play-read-staging.go-champs.com/v1/games/game-1?key=gck_staging');
    jest.restoreAllMocks();
  });

  it('asks with the ETag it holds and reads 304 as nothing changed', async () => {
    const request = jest.fn().mockResolvedValue({ ok: false, status: 304, data: null });
    await expect(new GoChampsReadPlaneRepository({ request }).getGame(BASE, 'game-1', '"1-1234"')).resolves.toEqual({
      status: 'unchanged',
    });
    const [{ headers }] = request.mock.calls[0];
    expect(headers).toEqual({ Accept: 'application/json', 'If-None-Match': '"1-1234"' });
    expect(headers).not.toHaveProperty('Authorization');
  });

  it('reads a response without an ETag header as holding none', async () => {
    const request = jest.fn().mockResolvedValue({ ok: true, status: 200, data: readPlaneGame() });
    await expect(new GoChampsReadPlaneRepository({ request }).getGame(BASE, 'game-1', null)).resolves.toMatchObject({ etag: null });
  });

  it.each([404, 503, 500])('fails on %i', async (status) => {
    const request = jest.fn().mockResolvedValue({ ok: false, status, data: { error: 'game_not_projected' } });
    await expect(new GoChampsReadPlaneRepository({ request }).getGame(BASE, 'game-1', null)).rejects.toBeInstanceOf(AppError);
  });
});

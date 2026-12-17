import { AppError } from '../../core/errors/AppError';
import { HttpClient, HttpHeaders } from '../../core/http/HttpClient';
import { ReadPlaneGameFetch, ReadPlaneRepository } from '../../domain/repositories/ReadPlaneRepository';
import { readPlaneKeyedGameUrl } from '../../domain/usecases/shared/readPlane';
import { ReadPlaneGameResponse } from '../../models/ReadPlaneGame';

// Reads the Read Plane directly, without the API client: the route is public
// (Read contract D3), and an Authorization header would switch off its cache.
// A native app has no CORS preflight to pay, so it keeps the ETag and asks
// with If-None-Match; a game nothing moved in answers 304 with no body.
export class GoChampsReadPlaneRepository implements ReadPlaneRepository {
  constructor(private readonly httpClient: HttpClient) {}

  async getGame(baseUrl: string, gameId: string, etag: string | null): Promise<ReadPlaneGameFetch> {
    const headers: HttpHeaders = { Accept: 'application/json' };
    if (etag) headers['If-None-Match'] = etag;
    const response = await this.httpClient.request<ReadPlaneGameResponse>({
      endpoint: readPlaneKeyedGameUrl(baseUrl, gameId),
      method: 'GET',
      headers,
    });
    if (response.status === 304) return { status: 'unchanged' };
    if (!response.ok) throw new AppError(`HTTP error! status: ${response.status}`, response.status);
    return { status: 'updated', game: response.data, etag: response.headers?.etag ?? null };
  }
}

import { HttpClient, HttpHeaders, HttpRequest, HttpResponse } from './HttpClient';

// 204 No Content and 304 Not Modified carry no body to parse.
const NO_BODY = new Set([204, 304]);

const headersOf = (headers: Headers | undefined): HttpHeaders | undefined => {
  if (!headers || typeof headers.forEach !== 'function') return undefined;
  const collected: HttpHeaders = {};
  headers.forEach((value, name) => {
    collected[name.toLowerCase()] = value;
  });
  return collected;
};

export class FetchHttpClient implements HttpClient {
  async request<T = unknown>({ endpoint, method = 'GET', headers, body }: HttpRequest): Promise<HttpResponse<T>> {
    const response = await fetch(endpoint, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const data = (NO_BODY.has(response.status) ? null : await response.json()) as T;
    const responseHeaders = headersOf(response.headers);

    return {
      ok: response.ok,
      status: response.status,
      data,
      ...(responseHeaders ? { headers: responseHeaders } : {}),
    };
  }
}

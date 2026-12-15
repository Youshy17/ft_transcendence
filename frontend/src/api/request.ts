export type ApiPath = `/api/${string}`;
type ApiErrorKind = 'network' | 'unauthorized' | 'http' | 'invalid-response';

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly details?: unknown;

  constructor(kind: ApiErrorKind, message: string, status?: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.details = details;
  }
}

export type RequestOptions<TBody> = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: TBody;
  accessToken?: string;
  signal?: AbortSignal;
};

export type ApiResponse<T> = { kind: 'data'; data: T } | { kind: 'empty' };

function parseJson(text: string, contentType: string | null): unknown {
  if (!contentType || !/^application\/(?:[\w.-]+\+)?json\b/i.test(contentType)) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

export async function requestJson<T = unknown, TBody = never>(
  path: ApiPath,
  { method = 'GET', body, accessToken, signal }: RequestOptions<TBody> = {},
): Promise<ApiResponse<T>> {
  const url = new URL(path, window.location.origin);
  if (!path.startsWith('/api/') || url.origin !== window.location.origin || !url.pathname.startsWith('/api/')) {
    throw new TypeError('The API path must stay under /api/ on this origin.');
  }

  const headers = new Headers({ Accept: 'application/json' });
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  // FormData (file uploads) sets its own multipart Content-Type with the boundary.
  const form = body instanceof FormData ? body : undefined;
  if (body !== undefined && !form) headers.set('Content-Type', 'application/json');
  const sentBody = form ?? (body === undefined ? undefined : JSON.stringify(body));

  let response: Response;
  let text: string;
  try {
    // The gateway can generate redirects without the correct public port. Use canonical API paths.
    response = await fetch(url.pathname + url.search, { method, headers, body: sentBody, signal, redirect: 'error' });
    text = await response.text();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError('network', 'Could not reach the API. Please try again.');
  }

  const data = parseJson(text, response.headers.get('Content-Type'));
  if (!response.ok) {
    if (response.status === 401) {
      throw new ApiError('unauthorized', 'Sign-in is required to continue.', response.status, data);
    }
    const message = response.status === 403 ? 'Access denied.' : `Request failed (HTTP ${response.status}).`;
    throw new ApiError('http', message, response.status, data);
  }
  if (response.status === 204 || response.status === 205 || !text.trim()) return { kind: 'empty' };
  if (data === undefined) throw new ApiError('invalid-response', 'The API returned an invalid JSON response.', response.status);
  // The caller supplies the wire type. This helper validates JSON syntax, not the DTO's fields.
  return { kind: 'data', data: data as T };
}

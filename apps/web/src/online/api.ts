/**
 * The game server's HTTP API, reached same-origin under /api (the dev and preview servers proxy it;
 * a production web host must do the same). Access tokens live in memory only.
 */
export interface ApiResult<T> {
  readonly status: number;
  readonly body: T | null;
  /** Machine-readable error code from the server, when it sent one. */
  readonly error: string | null;
}

export async function apiRequest<T>(
  path: string,
  init: { readonly method?: 'GET' | 'POST'; readonly token?: string | null; readonly body?: unknown } = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { 'x-patriki-client': 'web' };
  if (init.token) headers['authorization'] = `Bearer ${init.token}`;
  if (init.body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(`/api${path}`, {
    method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    headers,
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
  const json: unknown = response.headers.get('content-type')?.includes('application/json')
    ? await response.json().catch(() => null)
    : null;
  const error =
    !response.ok && json && typeof json === 'object' && 'error' in json && typeof json.error === 'string'
      ? json.error
      : null;
  return { status: response.status, body: response.ok ? (json as T) : null, error };
}

export interface OnlineIdentity {
  readonly token: string;
  readonly displayName: string;
  readonly expiresAt?: number;
  readonly userId?: string;
  readonly kind: 'account' | 'guest';
}

export interface RoomJoin {
  readonly roomId: string;
  readonly code: string;
  readonly seat: number;
  readonly sessionId: string | null;
}

export interface RoomView {
  readonly roomId: string;
  readonly code: string;
  readonly gameId: string;
  readonly status: 'open' | 'in_game' | 'closed';
  readonly maxPlayers: number;
  readonly isHost: boolean;
  readonly manualStart: boolean;
  readonly visibility: 'private' | 'public' | 'invite';
  readonly members: readonly {
    readonly seat: number;
    readonly userId: string;
    readonly displayName: string;
    readonly ready: boolean;
    readonly self: boolean;
  }[];
  readonly session: { readonly id: string; readonly status: string } | null;
}

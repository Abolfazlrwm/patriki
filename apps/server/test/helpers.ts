import type { INestApplication } from '@nestjs/common';
import { Listeners, type ClientTransport, type SessionClient, type SessionClientState } from '@patriki/net';
import type { ServerMessage } from '@patriki/protocol';
import pg from 'pg';
import { io, type Socket } from 'socket.io-client';
import { inject } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig, type AppConfig } from '../src/config/config.js';

export const integration = inject('integration');
export const TEST_SECRET = 'test-secret-that-is-long-enough-0123456789';

export function testConfig(overrides: Readonly<Record<string, string>> = {}): AppConfig {
  return loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: inject('databaseUrl'),
    REDIS_URL: inject('redisUrl'),
    AUTH_JWT_SECRET: TEST_SECRET,
    AUTH_DEV_GUEST_ENABLED: 'true',
    AUTH_GUEST_BURST: '1000',
    HTTP_RATE_LIMIT_PER_MINUTE: '10000',
    CORS_ORIGINS: 'http://127.0.0.1:5317,tauri://localhost',
    ...overrides,
  });
}

export interface RunningServer {
  readonly app: INestApplication;
  readonly url: string;
  close(): Promise<void>;
}

export async function startServer(overrides: Readonly<Record<string, string>> = {}): Promise<RunningServer> {
  const app = await createApp(testConfig(overrides), { logger: false });
  await app.listen(0, '127.0.0.1');
  // Nest reports the bound address, for example http://127.0.0.1:53017.
  const url = (await app.getUrl()).replace('[::1]', '127.0.0.1');
  return { app, url, close: () => app.close() };
}

/** Empties every table except the game catalog (seeded by a migration). */
export async function resetDatabase(): Promise<void> {
  const client = new pg.Client({ connectionString: inject('databaseUrl') });
  await client.connect();
  try {
    await client.query(
      'TRUNCATE audit_log, rating_history, ratings, match_results, game_actions, game_players, game_sessions, room_members, rooms, user_profiles, users CASCADE',
    );
  } finally {
    await client.end();
  }
}

export async function query<T extends pg.QueryResultRow>(sql: string, values: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: inject('databaseUrl') });
  await client.connect();
  try {
    return (await client.query<T>(sql, values)).rows;
  } finally {
    await client.end();
  }
}

export async function api<T = unknown>(
  url: string,
  path: string,
  init: { method?: string; token?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<{ status: number; body: T; headers: Headers }> {
  const headers: Record<string, string> = { ...init.headers };
  if (init.token) headers['authorization'] = `Bearer ${init.token}`;
  if (init.body !== undefined) headers['content-type'] ??= 'application/json';
  const response = await fetch(`${url}${path}`, {
    method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
    headers,
    ...(init.body === undefined
      ? {}
      : { body: typeof init.body === 'string' ? init.body : JSON.stringify(init.body) }),
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : null) as T, headers: response.headers };
}

export interface Guest {
  readonly userId: string;
  readonly token: string;
  readonly displayName: string;
}

export async function guest(url: string, displayName: string): Promise<Guest> {
  const { status, body } = await api<Guest>(url, '/auth/guest', { body: { displayName } });
  if (status !== 201) throw new Error(`guest sign-in failed with ${status}: ${JSON.stringify(body)}`);
  return body;
}

/** Two guests in one started room: returns the session id. */
export async function startedRoom(url: string, alice: Guest, bob: Guest): Promise<string> {
  const created = await api<{ code: string }>(url, '/rooms', {
    token: alice.token,
    body: { gameId: 'connect-four' },
  });
  const joined = await api<{ sessionId: string | null }>(url, '/rooms/join', {
    token: bob.token,
    body: { code: created.body.code },
  });
  if (!joined.body.sessionId) throw new Error(`room did not start: ${JSON.stringify(joined.body)}`);
  return joined.body.sessionId;
}

export function connectSocket(url: string, token: string | undefined): Promise<Socket> {
  const socket = io(`${url}/play`, {
    transports: ['websocket'],
    auth: token === undefined ? {} : { token },
    reconnection: false,
    forceNew: true,
  });
  return new Promise((resolvePromise, reject) => {
    socket.once('connect', () => resolvePromise(socket));
    socket.once('connect_error', (error: Error & { data?: { code?: string } }) => {
      socket.close();
      reject(
        Object.assign(new Error(error.data?.code ?? error.message), {
          code: error.data?.code ?? error.message,
        }),
      );
    });
  });
}

/** The protocol client transport over a Socket.IO connection (what the app will use online). */
export function socketTransport(socket: Socket): ClientTransport {
  const messages = new Listeners<ServerMessage>();
  const closed = new Listeners<string>();
  socket.on('message', (message: ServerMessage) => messages.emit(message));
  socket.on('disconnect', (reason: string) => closed.emit(reason));
  return {
    send: (message) => {
      socket.emit('message', message);
    },
    onMessage: (handler) => messages.add(handler),
    onClose: (handler) => closed.add(handler),
    close: () => {
      socket.close();
    },
  };
}

/** Collects raw server messages for assertions. */
export function recordMessages(socket: Socket): ServerMessage[] {
  const received: ServerMessage[] = [];
  socket.on('message', (message: ServerMessage) => received.push(message));
  return received;
}

export async function waitUntil<T>(
  probe: () => T | undefined | null | false,
  timeoutMs = 10_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = probe();
    if (value) return value;
    if (Date.now() > deadline) throw new Error('Timed out waiting for a condition');
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 10));
  }
}

export function waitForState<V>(
  client: SessionClient<V>,
  predicate: (state: SessionClientState<V>) => boolean,
  timeoutMs = 10_000,
): Promise<SessionClientState<V>> {
  return waitUntil(() => (predicate(client.state) ? client.state : null), timeoutMs);
}

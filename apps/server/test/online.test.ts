import { definition as connectFour, type ConnectFourView } from '@patriki/game-connect-four';
import { verifySeedCommitment, type GamePlayer } from '@patriki/game-sdk';
import {
  joinLanSession,
  LanHostAuthority,
  LocalAuthority,
  MemoryLanNetwork,
  SessionClient,
} from '@patriki/net';
import type { ServerMessage } from '@patriki/protocol';
import { createClient } from 'redis';
import type { Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, inject, it } from 'vitest';
import {
  connectSocket,
  guest,
  integration,
  query,
  recordMessages,
  resetDatabase,
  socketTransport,
  startedRoom,
  startServer,
  waitForState,
  waitUntil,
  type Guest,
  type RunningServer,
} from './helpers.js';

/** Seat 0 wins vertically in column 3 on move 7. */
const WINNING_MOVES = [3, 4, 3, 4, 3, 4, 3];
/** A 22-move game that seat 1 wins with its last move (also used by the net package tests). */
const LONG_MOVES = [6, 3, 6, 3, 0, 2, 4, 3, 3, 6, 6, 2, 3, 2, 4, 1, 4, 1, 2, 1, 6, 0];
const SEED = '1f'.repeat(32);
const TWO_HUMANS: readonly GamePlayer[] = [
  { seat: 0, ref: 'local:a', kind: 'human', displayName: 'A' },
  { seat: 1, ref: 'local:b', kind: 'human', displayName: 'B' },
];

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface OnlinePlayer {
  readonly socket: Socket;
  readonly client: SessionClient<ConnectFourView>;
}

async function joinOnline(url: string, player: Guest, sessionId: string): Promise<OnlinePlayer> {
  const socket = await connectSocket(url, player.token);
  const client = new SessionClient<ConnectFourView>(socketTransport(socket), sessionId);
  client.join();
  await waitForState(client, (state) => state.phase === 'joined');
  return { socket, client };
}

/** Plays `moves` alternately (seat 0 first), each after the previous one was acknowledged. */
async function play(
  players: readonly [OnlinePlayer, OnlinePlayer],
  moves: readonly number[],
  firstSeq = 1,
): Promise<void> {
  for (const [index, column] of moves.entries()) {
    const seq = firstSeq + index;
    const mover = players[(seq - 1) % 2];
    if (!mover) throw new Error('missing player');
    expect(mover.client.dispatch({ type: 'drop', column })).not.toBeNull();
    await waitForState(mover.client, (state) => state.seq >= seq && state.pendingActionId === null);
    // Human-paced, so the per-connection action limit (burst 10, 5 per second) is never the subject here.
    await pause(40);
  }
}

async function offlineHash(
  moves: readonly number[],
): Promise<{ hash: string; view: ConnectFourView | null }> {
  const authority = new LocalAuthority({
    definition: connectFour,
    players: TWO_HUMANS,
    seed: SEED,
    sessionId: 'parity-offline',
  });
  const client = new SessionClient<ConnectFourView>(authority.connect(), authority.sessionId);
  client.join();
  await waitForState(client, (state) => state.phase === 'joined');
  for (const column of moves) {
    client.dispatch({ type: 'drop', column });
    await waitForState(client, (state) => state.pendingActionId === null);
  }
  const hash = authority.host.session.stateHash();
  const view = client.state.view;
  client.close();
  return { hash, view };
}

async function lanHash(moves: readonly number[]): Promise<string> {
  let now = 0;
  const network = new MemoryLanNetwork();
  const lan = new LanHostAuthority({
    definition: connectFour,
    players: TWO_HUMANS,
    hostName: 'Host',
    seed: SEED,
    sessionId: 'parity-lan01',
    // Human-paced clock so the LAN host's rate limits refill between moves.
    scheduler: {
      now: () => (now += 1000),
      setTimeout: (callback: () => void, ms: number) => setTimeout(callback, ms),
      clearTimeout: (handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    },
  });
  await lan.listen(network.driver);
  const host = new SessionClient<ConnectFourView>(lan.connectLocal(), lan.sessionId);
  host.join();
  const { transport } = await joinLanSession({
    socket: network.connect(),
    profile: { localId: 'guest-device-1', displayName: 'Guest' },
    platform: 'test',
    appVersion: '0.1.0',
    roomCode: lan.roomCode,
  });
  const visitor = new SessionClient<ConnectFourView>(transport, lan.sessionId);
  visitor.join();
  await waitForState(visitor, (state) => state.phase === 'joined');
  for (const [index, column] of moves.entries()) {
    const mover = index % 2 === 0 ? host : visitor;
    mover.dispatch({ type: 'drop', column });
    await waitForState(mover, (state) => state.pendingActionId === null && state.seq === index + 1);
  }
  const hash = lan.host.session.stateHash();
  host.close();
  visitor.close();
  return hash;
}

async function storedHash(sessionId: string): Promise<string> {
  const [row] = await query<{ checkpoint: { snapshot: { stateHash: string } } }>(
    'SELECT checkpoint FROM game_sessions WHERE id = $1',
    [sessionId],
  );
  if (!row) throw new Error('session not found');
  return row.checkpoint.snapshot.stateHash;
}

describe.skipIf(!integration)('online authority over Socket.IO (PostgreSQL 18 + Redis)', () => {
  let server: RunningServer;
  let alice: Guest;
  let bob: Guest;
  const sockets: Socket[] = [];

  const track = (player: OnlinePlayer) => {
    sockets.push(player.socket);
    return player;
  };

  beforeEach(async () => {
    await resetDatabase();
    server = await startServer();
    alice = await guest(server.url, 'Alice');
    bob = await guest(server.url, 'Bob');
  });

  afterEach(async () => {
    for (const socket of sockets.splice(0)) socket.close();
    await server.close();
  });

  it('plays a game to the end and stores the verified result durably', async () => {
    const sessionId = await startedRoom(server.url, alice, bob);
    const a = track(await joinOnline(server.url, alice, sessionId));
    const b = track(await joinOnline(server.url, bob, sessionId));
    expect(a.client.state.yourSeat).toBe(0);
    expect(b.client.state.yourSeat).toBe(1);
    expect(a.client.state.activeSeats).toEqual([0]);

    await play([a, b], WINNING_MOVES);
    for (const player of [a, b]) {
      const final = await waitForState(player.client, (state) => state.status === 'finished');
      expect(final.verified).toBe(true);
      expect(final.result).toMatchObject({
        outcome: 'decisive',
        reasonKey: 'connect-four.result.four-in-a-row',
      });
      expect(final.view?.winner).toBe(0);
    }

    const actions = await query<{ seq: number; seat: number; type: string }>(
      'SELECT seq, seat, type FROM game_actions WHERE session_id = $1 ORDER BY seq',
      [sessionId],
    );
    expect(actions.map((row) => [row.seq, row.seat, row.type])).toEqual(
      WINNING_MOVES.map((_, index) => [index + 1, index % 2, 'drop']),
    );
    const [result] = await query(
      'SELECT outcome, rated, verified_by, move_count FROM match_results WHERE session_id = $1',
      [sessionId],
    );
    expect(result).toEqual({ outcome: 'decisive', rated: false, verified_by: 'server', move_count: 7 });
    const players = await query<{ seat: number; outcome: string; rank: number }>(
      'SELECT seat, outcome, rank FROM game_players WHERE session_id = $1 ORDER BY seat',
      [sessionId],
    );
    expect(players).toEqual([
      { seat: 0, outcome: 'win', rank: 1 },
      { seat: 1, outcome: 'loss', rank: 2 },
    ]);
    const [session] = await query<{
      status: string;
      last_seq: number;
      seed_commitment: string;
      seed_revealed: string;
    }>('SELECT status, last_seq, seed_commitment, seed_revealed FROM game_sessions WHERE id = $1', [
      sessionId,
    ]);
    expect(session).toMatchObject({ status: 'finished', last_seq: 7 });
    // The seed is revealed only now, and it matches the commitment published at the start (ADR-0009).
    expect(session && verifySeedCommitment(sessionId, session.seed_revealed, session.seed_commitment)).toBe(
      true,
    );
    const audit = await query<{ action: string }>('SELECT action FROM audit_log ORDER BY created_at');
    expect(audit.map((row) => row.action)).toEqual(
      expect.arrayContaining([
        'auth.guest.issued',
        'room.created',
        'room.joined',
        'session.started',
        'session.finished',
      ]),
    );
  });

  it('reaches the same final state as the offline and LAN authorities (authority parity)', async () => {
    const sessionId = await startedRoom(server.url, alice, bob);
    const a = track(await joinOnline(server.url, alice, sessionId));
    const b = track(await joinOnline(server.url, bob, sessionId));
    await play([a, b], LONG_MOVES);
    const finalOnline = await waitForState(a.client, (state) => state.status === 'finished');

    const offline = await offlineHash(LONG_MOVES);
    const lan = await lanHash(LONG_MOVES);
    const online = await storedHash(sessionId);
    expect(online).toBe(offline.hash);
    expect(lan).toBe(offline.hash);
    expect(finalOnline.view).toEqual(offline.view);
    // Placements are listed by seat: seat 1 made the winning move.
    expect(finalOnline.result).toMatchObject({
      outcome: 'decisive',
      placements: [
        { seat: 0, rank: 2 },
        { seat: 1, rank: 1 },
      ],
    });
  });

  it('lets a player reconnect and catch up after a dropped connection', async () => {
    const sessionId = await startedRoom(server.url, alice, bob);
    const a = track(await joinOnline(server.url, alice, sessionId));
    let b = track(await joinOnline(server.url, bob, sessionId));
    await play([a, b], [3, 4, 3]);

    b.socket.close();
    await waitForState(a.client, (state) => state.disconnectedSeats.includes(1));
    // Alice keeps playing while Bob is away... (it is Bob's turn, so she can only wait).
    b = track(await joinOnline(server.url, bob, sessionId));
    expect(b.client.state.seq).toBe(3);
    await waitForState(a.client, (state) => !state.disconnectedSeats.includes(1));
    await play([a, b], [4, 3, 4, 3], 4);
    expect((await waitForState(b.client, (state) => state.status === 'finished')).view?.winner).toBe(0);
  });

  for (const cache of ['the Redis snapshot', 'the PostgreSQL checkpoint and action log'] as const) {
    it(`continues after a server restart from ${cache}`, async () => {
      const sessionId = await startedRoom(server.url, alice, bob);
      const first = [
        track(await joinOnline(server.url, alice, sessionId)),
        track(await joinOnline(server.url, bob, sessionId)),
      ] as const;
      await play(first, LONG_MOVES.slice(0, 9));
      for (const player of first) player.socket.close();
      await server.close();

      if (cache === 'the PostgreSQL checkpoint and action log') {
        const redis = createClient({ url: inject('redisUrl') });
        await redis.connect();
        await redis.flushDb();
        await redis.close();
      }
      server = await startServer();
      const second = [
        track(await joinOnline(server.url, alice, sessionId)),
        track(await joinOnline(server.url, bob, sessionId)),
      ] as const;
      expect(second[0].client.state.seq).toBe(9);
      await play(second, LONG_MOVES.slice(9), 10);
      await waitForState(second[0].client, (state) => state.status === 'finished');
      expect(await storedHash(sessionId)).toBe((await offlineHash(LONG_MOVES)).hash);
    });
  }

  describe('security', () => {
    it('refuses connections without a valid token', async () => {
      await expect(connectSocket(server.url, undefined)).rejects.toMatchObject({ code: 'auth.required' });
      await expect(connectSocket(server.url, 'definitely.not.valid')).rejects.toMatchObject({
        code: 'auth.invalid',
      });
    });

    it('takes the seat from the membership, never from the message', async () => {
      const sessionId = await startedRoom(server.url, alice, bob);
      const carol = await guest(server.url, 'Carol');
      const outsider = await connectSocket(server.url, carol.token);
      sockets.push(outsider);
      const outsiderInbox = recordMessages(outsider);
      outsider.emit('message', { t: 'session.join', d: { sessionId } });
      await waitUntil(() => outsiderInbox.find((message) => message.t === 'error'));
      expect(outsiderInbox).toContainEqual({
        t: 'error',
        d: { code: 'session.not-member', retryable: false },
      });
      // Acting without joining is refused too.
      outsider.emit('message', {
        t: 'session.action',
        d: { sessionId, actionId: 'outsider-move-1', baseSeq: 0, action: { type: 'drop', column: 3 } },
      });
      await waitUntil(() => outsiderInbox.filter((message) => message.t === 'error').length >= 2);

      const bobSocket = await connectSocket(server.url, bob.token);
      sockets.push(bobSocket);
      const bobInbox = recordMessages(bobSocket);
      bobSocket.emit('message', { t: 'session.join', d: { sessionId } });
      await waitUntil(() => bobInbox.find((message) => message.t === 'session.snapshot'));
      // It is seat 0's turn: Bob (seat 1) cannot move, and he cannot claim another seat in the message.
      bobSocket.emit('message', {
        t: 'session.action',
        d: { sessionId, actionId: 'bob-early-move', baseSeq: 0, action: { type: 'drop', column: 3 } },
      });
      bobSocket.emit('message', {
        t: 'session.action',
        d: {
          sessionId,
          actionId: 'bob-spoof-seat',
          baseSeq: 0,
          seat: 0,
          action: { type: 'drop', column: 3 },
        },
      });
      await waitUntil(
        () =>
          bobInbox.filter((message) => message.t === 'session.reject' || message.t === 'error').length >= 2,
      );
      expect(bobInbox).toContainEqual({
        t: 'session.reject',
        d: { actionId: 'bob-early-move', code: 'turn.not-yours' },
      });
      expect(bobInbox).toContainEqual({ t: 'error', d: { code: 'protocol.malformed', retryable: false } });
      expect(await query('SELECT * FROM game_actions')).toEqual([]);
    });

    it('processes a retried action once (idempotency) and rejects invalid moves', async () => {
      const sessionId = await startedRoom(server.url, alice, bob);
      const socket = await connectSocket(server.url, alice.token);
      sockets.push(socket);
      const inbox = recordMessages(socket);
      socket.emit('message', { t: 'session.join', d: { sessionId } });
      await waitUntil(() => inbox.find((message) => message.t === 'session.snapshot'));
      const move = {
        t: 'session.action',
        d: { sessionId, actionId: 'alice-move-0001', baseSeq: 0, action: { type: 'drop', column: 3 } },
      };
      socket.emit('message', move);
      socket.emit('message', move);
      await waitUntil(() => inbox.filter((message) => message.t === 'session.ack').length >= 2);
      const acks = inbox.filter(
        (message): message is Extract<ServerMessage, { t: 'session.ack' }> => message.t === 'session.ack',
      );
      expect(acks.map((ack) => ack.d)).toEqual([
        { actionId: 'alice-move-0001', seq: 1 },
        { actionId: 'alice-move-0001', seq: 1 },
      ]);
      expect(await query('SELECT seq, action_id FROM game_actions')).toEqual([
        { seq: 1, action_id: 'alice-move-0001' },
      ]);

      socket.emit('message', {
        t: 'session.action',
        d: { sessionId, actionId: 'alice-bad-column', baseSeq: 1, action: { type: 'drop', column: 9 } },
      });
      socket.emit('message', {
        t: 'session.action',
        d: { sessionId, actionId: 'alice-bad-type', baseSeq: 1, action: { type: 'take-back' } },
      });
      await waitUntil(() => inbox.filter((message) => message.t === 'session.reject').length >= 2);
      expect(await query('SELECT count(*)::int AS n FROM game_actions')).toEqual([{ n: 1 }]);
    });

    it('rate-limits floods and drops oversized frames', async () => {
      const sessionId = await startedRoom(server.url, alice, bob);
      const socket = await connectSocket(server.url, alice.token);
      sockets.push(socket);
      const inbox = recordMessages(socket);
      for (let index = 0; index < 40; index += 1) socket.emit('message', { t: 'ping', d: { sentAt: index } });
      await waitUntil(() =>
        inbox.find((message) => message.t === 'error' && message.d.code === 'rate-limited'),
      );
      expect(inbox.filter((message) => message.t === 'pong').length).toBeLessThan(40);

      const closed = new Promise<string>((resolve) => socket.once('disconnect', resolve));
      socket.emit('message', { t: 'session.join', d: { sessionId, padding: 'x'.repeat(40_000) } });
      expect(await closed).toBeTruthy();
    });
  });
});

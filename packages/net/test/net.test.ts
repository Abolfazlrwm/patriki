import { aiFactory } from '@patriki/game-connect-four/ai';
import type { ConnectFourView } from '@patriki/game-connect-four';
import { createSession, stateHash } from '@patriki/game-sdk';
import { encodeFrame, LIMITS, type ClientMessage, type ServerMessage } from '@patriki/protocol';
import { describe, expect, it } from 'vitest';
import {
  joinLanSession,
  LanHostAuthority,
  Listeners,
  LocalAuthority,
  MemoryLanNetwork,
  SessionClient,
  SessionHost,
  type ClientTransport,
} from '../src/index.js';
import { connectFour, LONG_MOVES, SEED, tick, twoHumans, waitFor, WINNING_MOVES } from './helpers.js';

/** Fake transport that records what the client sends and lets the test push server messages. */
function fakeTransport() {
  const sent: ClientMessage[] = [];
  const inbound = new Listeners<ServerMessage>();
  const transport: ClientTransport = {
    send: (message) => sent.push(message),
    onMessage: (handler) => inbound.add(handler),
    onClose: () => () => undefined,
    close: () => undefined,
  };
  return { transport, sent, push: (message: ServerMessage) => inbound.emit(message) };
}

const batch = (seq: number) => ({ seq, at: seq, events: [{ type: 'disc.dropped' }] });

describe('SessionClient ordering rules', () => {
  it('applies batches in order, drops duplicates and asks for a resync on a gap', () => {
    const { transport, sent, push } = fakeTransport();
    const client = new SessionClient<{ n: number }>(transport, 'session-0001');
    push({
      t: 'session.events',
      d: { sessionId: 'session-0001', batches: [batch(1), batch(2)], view: { n: 2 }, activeSeats: [0] },
    });
    expect(client.state.seq).toBe(2);
    expect(client.state.view).toEqual({ n: 2 });
    push({
      t: 'session.events',
      d: { sessionId: 'session-0001', batches: [batch(2)], view: { n: 2 }, activeSeats: [0] },
    });
    expect(client.state.seq).toBe(2);
    push({
      t: 'session.events',
      d: { sessionId: 'session-0001', batches: [batch(4)], view: { n: 4 }, activeSeats: [0] },
    });
    expect(client.state.seq).toBe(2);
    expect(client.state.view).toEqual({ n: 2 });
    expect(sent.at(-1)).toEqual({ t: 'session.resync', d: { sessionId: 'session-0001', lastSeq: 2 } });
    push({
      t: 'session.events',
      d: { sessionId: 'other-session', batches: [batch(3)], view: { n: 9 }, activeSeats: [0] },
    });
    expect(client.state.seq).toBe(2);
  });

  it('takes active seats from snapshots and from events that reach the last batch', () => {
    const { transport, push } = fakeTransport();
    const client = new SessionClient<{ n: number }>(transport, 'session-0001');
    push({
      t: 'session.snapshot',
      d: {
        sessionId: 'session-0001',
        gameId: 'connect-four',
        engineVersion: '1.0.0',
        seq: 0,
        view: { n: 0 },
        players: [],
        yourSeat: 0,
        status: 'active',
        result: null,
        activeSeats: [0],
      },
    });
    expect(client.state.activeSeats).toEqual([0]);
    push({
      t: 'session.events',
      d: { sessionId: 'session-0001', batches: [batch(1)], view: { n: 1 }, activeSeats: [1] },
    });
    expect(client.state.activeSeats).toEqual([1]);
    // A batch beyond a gap is not applied, so its active seats are not either.
    push({
      t: 'session.events',
      d: { sessionId: 'session-0001', batches: [batch(3)], view: { n: 3 }, activeSeats: [0] },
    });
    expect(client.state.activeSeats).toEqual([1]);
  });

  it('retries an unacknowledged action with the same actionId, then gives up', () => {
    const timers: (() => void)[] = [];
    const { transport, sent } = fakeTransport();
    const client = new SessionClient(transport, 'session-0001', {
      newActionId: () => 'action-fixed-0001',
      ackRetries: 2,
      scheduler: {
        now: () => 0,
        setTimeout: (callback) => timers.push(callback),
        clearTimeout: () => undefined,
      },
    });
    expect(client.dispatch({ type: 'drop', column: 3 })).toBe('action-fixed-0001');
    expect(client.dispatch({ type: 'drop', column: 4 })).toBeNull();
    timers.shift()?.();
    timers.shift()?.();
    timers.shift()?.();
    const actions = sent.filter((message) => message.t === 'session.action');
    expect(actions).toHaveLength(3);
    expect(
      new Set(actions.map((message) => (message.t === 'session.action' ? message.d.actionId : ''))),
    ).toEqual(new Set(['action-fixed-0001']));
    expect(client.state.pendingActionId).toBeNull();
    expect(client.state.lastRejection?.code).toBe('client.ack-timeout');
  });
});

describe('SessionHost (shared authority core)', () => {
  it('takes the actor from the membership, not from the message', () => {
    const session = createSession({
      id: 'session-host-1',
      definition: connectFour,
      config: {},
      players: twoHumans,
      seed: SEED,
      now: 0,
    });
    const host = new SessionHost(session, { mode: 'online', verified: true });
    host.join({ connectionId: 'alice', viewer: { kind: 'seat', seat: 0 } });
    host.join({ connectionId: 'bob', viewer: { kind: 'seat', seat: 1 } });
    host.join({ connectionId: 'watcher', viewer: { kind: 'spectator' } });
    const envelope = (actionId: string, column: number) => ({
      sessionId: 'session-host-1',
      actionId,
      baseSeq: session.seq,
      action: { type: 'drop', column },
    });

    // Bob tries to move first: it is seat 0's turn.
    expect(host.handleAction('bob', envelope('bob-move-0001', 3), 1)).toEqual([
      {
        connectionId: 'bob',
        message: { t: 'session.reject', d: { actionId: 'bob-move-0001', code: 'turn.not-yours' } },
      },
    ]);
    // A spectator cannot act at all.
    expect(host.handleAction('watcher', envelope('watch-move-01', 3), 1)[0]?.message).toMatchObject({
      d: { code: 'session.not-seated' },
    });
    // An unknown connection is not a member.
    expect(host.handleAction('mallory', envelope('mallory-0001', 3), 1)[0]?.message).toMatchObject({
      t: 'error',
    });

    const accepted = host.handleAction('alice', envelope('alice-move-01', 3), 2);
    expect(accepted.filter((delivery) => delivery.message.t === 'session.events')).toHaveLength(3);
    expect(accepted[0]).toEqual({
      connectionId: 'alice',
      message: { t: 'session.ack', d: { actionId: 'alice-move-01', seq: 1 } },
    });
    // A retry is acknowledged with the original seq and nothing is broadcast again.
    expect(host.handleAction('alice', envelope('alice-move-01', 3), 3)).toEqual([
      { connectionId: 'alice', message: { t: 'session.ack', d: { actionId: 'alice-move-01', seq: 1 } } },
    ]);
  });
});

describe('LocalAuthority (offline)', () => {
  it('plays a pass-and-play game to the end through the session client', async () => {
    const authority = new LocalAuthority({
      definition: connectFour,
      players: twoHumans,
      seed: SEED,
      sessionId: 'offline-0001',
    });
    const client = new SessionClient<ConnectFourView>(authority.connect(), authority.sessionId);
    client.join();
    await waitFor(client, (state) => state.phase === 'joined');
    for (const column of WINNING_MOVES) {
      expect(client.dispatch({ type: 'drop', column })).not.toBeNull();
      await waitFor(client, (state) => state.pendingActionId === null);
    }
    const final = await waitFor(client, (state) => state.status === 'finished');
    expect(final.result?.reasonKey).toBe('connect-four.result.four-in-a-row');
    expect(final.verified).toBe(false);
    expect(final.view?.winner).toBe(0);
  });

  it('lets the AI answer every human move and keeps the AI inside the rules', async () => {
    const authority = new LocalAuthority({
      definition: connectFour,
      players: [
        { seat: 0, ref: 'local:me', kind: 'human', displayName: 'Me' },
        { seat: 1, ref: 'ai:1', kind: 'ai', displayName: 'AI', aiDifficulty: 'medium' },
      ],
      seed: SEED,
      ai: {
        choose: ({ view, difficulty, seed, seat }) =>
          aiFactory
            .create(difficulty)
            .chooseAction({ observation: view, seat, seed, budget: { timeMs: 1000 } }),
      },
    });
    const client = new SessionClient<ConnectFourView>(authority.connect(), authority.sessionId);
    client.join();
    await waitFor(client, (state) => state.phase === 'joined');
    for (let move = 0; move < 30 && client.state.status === 'active'; move += 1) {
      const column = [3, 2, 4, 1, 5, 0, 6].find((c) => client.state.view?.board[35 + c] === 0) ?? 0;
      client.dispatch({ type: 'drop', column });
      await waitFor(client, (state) => state.pendingActionId === null);
      await authority.idle();
      await waitFor(client, (state) => state.status !== 'active' || state.view?.turn === 0);
    }
    expect(client.state.status).toBe('finished');
    expect(client.state.seq).toBe(authority.host.session.seq);
  });

  it('plays a legal fallback move and reports ai.failed when the AI crashes or proposes an illegal move', async () => {
    const failures: unknown[] = [];
    let calls = 0;
    const authority = new LocalAuthority({
      definition: connectFour,
      players: [
        { seat: 0, ref: 'local:me', kind: 'human', displayName: 'Me' },
        { seat: 1, ref: 'ai:1', kind: 'ai', displayName: 'AI', aiDifficulty: 'easy' },
      ],
      seed: SEED,
      onAIFailure: (error) => failures.push(error),
      ai: {
        choose: () => {
          calls += 1;
          // First reply: the worker crashes. Second reply: a column that does not exist.
          return calls === 1
            ? Promise.reject(new Error('worker crashed'))
            : Promise.resolve({ type: 'drop' as const, column: 99 });
        },
      },
    });
    const client = new SessionClient<ConnectFourView>(authority.connect(), authority.sessionId);
    client.join();
    await waitFor(client, (state) => state.phase === 'joined');
    expect(client.state.activeSeats).toEqual([0]);

    client.dispatch({ type: 'drop', column: 3 });
    await waitFor(client, (state) => state.seq === 2);
    expect(client.state.lastError).toBe('ai.failed');
    expect(client.state.activeSeats).toEqual([0]);

    client.dispatch({ type: 'drop', column: 3 });
    await waitFor(client, (state) => state.seq === 4);
    await authority.idle();
    expect(failures).toHaveLength(2);
    expect(String(failures[0])).toContain('worker crashed');
    expect(authority.host.session.status).toBe('active');
    expect(authority.host.session.actionLog.map((entry) => entry.seat)).toEqual([0, 1, 0, 1]);
  });
});

/** Real timers, but a clock that advances one second per reading, so human-speed rate limits refill. */
function humanPacedScheduler() {
  let now = 0;
  return {
    now: () => (now += 1000),
    setTimeout: (callback: () => void, ms: number) => setTimeout(callback, ms),
    clearTimeout: (handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  };
}

describe('LanHostAuthority', () => {
  async function startHost(scheduler?: ReturnType<typeof humanPacedScheduler>) {
    const network = new MemoryLanNetwork();
    const lan = new LanHostAuthority({
      definition: connectFour,
      players: twoHumans,
      hostName: 'Host',
      seed: SEED,
      sessionId: 'lan-session-01',
      ...(scheduler ? { scheduler } : {}),
    });
    await lan.listen(network.driver);
    return { network, lan };
  }

  const profile = { localId: 'guest-device-1', displayName: 'Guest' };

  it('admits a peer with the room code and seats it', async () => {
    const { network, lan } = await startHost();
    const { welcome } = await joinLanSession({
      socket: network.connect(),
      profile,
      platform: 'test',
      appVersion: '0.1.0',
      roomCode: lan.roomCode,
    });
    expect(welcome).toMatchObject({
      sessionId: 'lan-session-01',
      gameId: 'connect-four',
      seat: 1,
      hostName: 'Host',
    });
  });

  it('rejects a wrong room code, a missing handshake and oversized frames', async () => {
    const { network, lan } = await startHost();
    const wrong = lan.roomCode === 'AAAAAA' ? 'BBBBBB' : 'AAAAAA';
    await expect(
      joinLanSession({
        socket: network.connect(),
        profile,
        platform: 'test',
        appVersion: '0.1.0',
        roomCode: wrong,
      }),
    ).rejects.toThrow('join.rejected');

    const raw = network.connect();
    const received: string[] = [];
    raw.onMessage((text) => received.push(text));
    raw.send(encodeFrame({ t: 'session.join', d: { sessionId: 'lan-session-01' } }));
    await tick();
    await tick();
    expect(received.join()).toContain('protocol.unexpected');

    const big = network.connect();
    const bigReceived: string[] = [];
    let closed = false;
    big.onMessage((text) => bigReceived.push(text));
    big.onClose(() => {
      closed = true;
    });
    big.send('x'.repeat(LIMITS.lanFrameMaxBytes + 1));
    await tick();
    await tick();
    expect(bigReceived.join()).toContain('protocol.too-large');
    expect(closed).toBe(true);
  });

  it('rate-limits a flooding peer', async () => {
    const { network, lan } = await startHost();
    const { transport } = await joinLanSession({
      socket: network.connect(),
      profile,
      platform: 'test',
      appVersion: '0.1.0',
      roomCode: lan.roomCode,
    });
    const errors: string[] = [];
    transport.onMessage((message) => {
      if (message.t === 'error') errors.push(message.d.code);
    });
    for (let i = 0; i < 60; i += 1) transport.send({ t: 'ping', d: { sentAt: i } });
    await tick();
    await tick();
    expect(errors).toContain('rate-limited');
  });

  it('plays a full game between the host and a joined device', async () => {
    const { network, lan } = await startHost(humanPacedScheduler());
    const hostClient = new SessionClient<ConnectFourView>(lan.connectLocal(), lan.sessionId);
    hostClient.join();
    const { transport } = await joinLanSession({
      socket: network.connect(),
      profile,
      platform: 'test',
      appVersion: '0.1.0',
      joinToken: lan.joinToken,
    });
    const guestClient = new SessionClient<ConnectFourView>(transport, lan.sessionId);
    guestClient.join();
    await waitFor(hostClient, (state) => state.phase === 'joined');
    await waitFor(guestClient, (state) => state.phase === 'joined');
    expect(guestClient.state.yourSeat).toBe(1);

    for (const [index, column] of LONG_MOVES.entries()) {
      const mover = index % 2 === 0 ? hostClient : guestClient;
      expect(mover.dispatch({ type: 'drop', column })).not.toBeNull();
      await waitFor(mover, (state) => state.pendingActionId === null && state.seq === index + 1);
    }
    const guestFinal = await waitFor(guestClient, (state) => state.status === 'finished');
    expect(guestFinal.result?.placements.find((placement) => placement.rank === 1)?.seat).toBe(1);
    expect(guestFinal.verified).toBe(false);
    expect(hostClient.state.view).toEqual(guestClient.state.view);
  });
});

describe('authority parity (offline, LAN, online harness)', () => {
  it('produces identical final states for the same action sequence', async () => {
    // Offline: one device, pass-and-play.
    const offline = new LocalAuthority({
      definition: connectFour,
      players: twoHumans,
      seed: SEED,
      sessionId: 'parity-offline',
    });
    const offlineClient = new SessionClient<ConnectFourView>(offline.connect(), offline.sessionId);
    offlineClient.join();
    await waitFor(offlineClient, (state) => state.phase === 'joined');
    for (const column of LONG_MOVES) {
      offlineClient.dispatch({ type: 'drop', column });
      await waitFor(offlineClient, (state) => state.pendingActionId === null);
    }

    // LAN: host device plus one joined device over the in-memory network.
    const network = new MemoryLanNetwork();
    const lan = new LanHostAuthority({
      definition: connectFour,
      players: twoHumans,
      hostName: 'Host',
      seed: SEED,
      sessionId: 'parity-lan01',
      scheduler: humanPacedScheduler(),
    });
    await lan.listen(network.driver);
    const lanHost = new SessionClient<ConnectFourView>(lan.connectLocal(), lan.sessionId);
    lanHost.join();
    const { transport } = await joinLanSession({
      socket: network.connect(),
      profile: { localId: 'guest-device-1', displayName: 'Guest' },
      platform: 'test',
      appVersion: '0.1.0',
      roomCode: lan.roomCode,
    });
    const lanGuest = new SessionClient<ConnectFourView>(transport, lan.sessionId);
    lanGuest.join();
    await waitFor(lanGuest, (state) => state.phase === 'joined');
    for (const [index, column] of LONG_MOVES.entries()) {
      const mover = index % 2 === 0 ? lanHost : lanGuest;
      mover.dispatch({ type: 'drop', column });
      await waitFor(mover, (state) => state.pendingActionId === null && state.seq === index + 1);
    }

    // Online harness: the server wraps the same SessionHost with one connection per seat.
    const online = new SessionHost(
      createSession({
        id: 'parity-online',
        definition: connectFour,
        config: {},
        players: twoHumans,
        seed: SEED,
        now: 0,
      }),
      { mode: 'online', verified: true },
    );
    online.join({ connectionId: 'socket-a', viewer: { kind: 'seat', seat: 0 } });
    online.join({ connectionId: 'socket-b', viewer: { kind: 'seat', seat: 1 } });
    LONG_MOVES.forEach((column, index) => {
      online.handleAction(
        index % 2 === 0 ? 'socket-a' : 'socket-b',
        {
          sessionId: 'parity-online',
          actionId: `parity-move-${index.toString().padStart(2, '0')}`,
          baseSeq: index,
          action: { type: 'drop', column },
        },
        index,
      );
    });

    const hashes = [
      offline.host.session.stateHash(),
      lan.host.session.stateHash(),
      online.session.stateHash(),
    ];
    expect(new Set(hashes).size).toBe(1);
    expect(hashes[0]).toBe(stateHash({ v: 1, moves: LONG_MOVES }));
    expect(offline.host.session.result).toEqual(online.session.result);
    expect(lan.host.session.result).toEqual(online.session.result);
    expect(offlineClient.state.view).toEqual(lanGuest.state.view);
  });
});

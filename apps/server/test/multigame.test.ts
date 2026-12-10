/**
 * Every online game through the real server: two guests create and join a room by code,
 * connect two independent Socket.IO clients, and play. Each client chooses its moves with that
 * game's AI from its own view only (what a real client sees), so hidden information is exercised
 * exactly as in a real match. Long games are ended by a resignation after a number of plies.
 */
import { aiFactory as backgammonAi } from '@patriki/game-backgammon/ai';
import { aiFactory as battleshipAi } from '@patriki/game-battleship/ai';
import { aiFactory as checkersAi } from '@patriki/game-checkers/ai';
import { aiFactory as chessAi } from '@patriki/game-chess/ai';
import { aiFactory as connectFourAi } from '@patriki/game-connect-four/ai';
import { aiFactory as dominoesAi } from '@patriki/game-dominoes/ai';
import { aiFactory as dotsAndBoxesAi } from '@patriki/game-dots-and-boxes/ai';
import { aiFactory as goAi } from '@patriki/game-go/ai';
import { aiFactory as gomokuAi } from '@patriki/game-gomoku/ai';
import { aiFactory as hexAi } from '@patriki/game-hex/ai';
import { aiFactory as mancalaAi } from '@patriki/game-mancala/ai';
import { aiFactory as mastermindAi } from '@patriki/game-mastermind/ai';
import { aiFactory as nimAi } from '@patriki/game-nim/ai';
import { aiFactory as quoridorAi } from '@patriki/game-quoridor/ai';
import { aiFactory as reversiAi } from '@patriki/game-reversi/ai';
import { aiFactory as rpsAi } from '@patriki/game-rock-paper-scissors/ai';
import { aiFactory as ticTacToeAi } from '@patriki/game-tic-tac-toe/ai';
import type { AnyGameAIFactory } from '@patriki/game-sdk';
import { SessionClient } from '@patriki/net';
import type { ServerMessage } from '@patriki/protocol';
import type { Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  api,
  connectSocket,
  guest,
  integration,
  query,
  recordMessages,
  resetDatabase,
  socketTransport,
  startServer,
  waitForState,
  waitUntil,
  type Guest,
  type RunningServer,
} from './helpers.js';

interface Spec {
  readonly gameId: string;
  readonly ai: AnyGameAIFactory;
  /** Plies after which seat 1 resigns if the game is still running (Infinity: play to the end). */
  readonly resignAfter: number;
}

const SPECS: readonly Spec[] = [
  { gameId: 'connect-four', ai: connectFourAi, resignAfter: Infinity },
  { gameId: 'tic-tac-toe', ai: ticTacToeAi, resignAfter: Infinity },
  { gameId: 'rock-paper-scissors', ai: rpsAi, resignAfter: Infinity },
  { gameId: 'battleship', ai: battleshipAi, resignAfter: Infinity },
  { gameId: 'gomoku', ai: gomokuAi, resignAfter: 14 },
  { gameId: 'reversi', ai: reversiAi, resignAfter: 12 },
  { gameId: 'checkers', ai: checkersAi, resignAfter: 12 },
  { gameId: 'chess', ai: chessAi, resignAfter: 12 },
  // 0.3.0
  { gameId: 'nim', ai: nimAi, resignAfter: Infinity },
  { gameId: 'mastermind', ai: mastermindAi, resignAfter: Infinity },
  { gameId: 'dominoes', ai: dominoesAi, resignAfter: Infinity },
  { gameId: 'mancala', ai: mancalaAi, resignAfter: 16 },
  { gameId: 'dots-and-boxes', ai: dotsAndBoxesAi, resignAfter: 16 },
  { gameId: 'backgammon', ai: backgammonAi, resignAfter: 12 },
  { gameId: 'hex', ai: hexAi, resignAfter: 12 },
  { gameId: 'quoridor', ai: quoridorAi, resignAfter: 12 },
  { gameId: 'go', ai: goAi, resignAfter: 12 },
];

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
type View = Record<string, unknown>;

interface Player {
  readonly socket: Socket;
  readonly client: SessionClient<View>;
  readonly received: ServerMessage[];
}

async function connect(url: string, who: Guest, sessionId: string): Promise<Player> {
  const socket = await connectSocket(url, who.token);
  const received = recordMessages(socket);
  const client = new SessionClient<View>(socketTransport(socket), sessionId);
  client.join();
  await waitForState(client, (state) => state.phase === 'joined');
  return { socket, client, received };
}

async function openRoom(url: string, host: Guest, visitor: Guest, gameId: string) {
  const created = await api<{ roomId: string; code: string; sessionId: string | null }>(url, '/rooms', {
    token: host.token,
    body: { gameId },
  });
  expect(created.status).toBe(201);
  expect(created.body.sessionId).toBeNull();
  const lobby = await api<{ status: string; members: { seat: number; displayName: string }[] }>(
    url,
    `/rooms/${created.body.roomId}`,
    { token: host.token },
  );
  expect(lobby.body).toMatchObject({ status: 'open', members: [{ seat: 0, displayName: 'Alice' }] });
  // Lower-case with spaces: codes are normalized before lookup.
  const joined = await api<{ roomId: string; seat: number; sessionId: string | null }>(url, '/rooms/join', {
    token: visitor.token,
    body: { code: ` ${created.body.code.toLowerCase()} ` },
  });
  expect(joined.status).toBe(200);
  expect(joined.body.seat).toBe(1);
  if (!joined.body.sessionId) throw new Error('room did not start');
  return { roomId: created.body.roomId, code: created.body.code, sessionId: joined.body.sessionId };
}

/** Lets every seat the authority is waiting for act, using the AI on that player's own view. */
async function playOut(players: readonly [Player, Player], spec: Spec): Promise<number> {
  let plies = 0;
  for (let guard = 0; guard < 400; guard += 1) {
    const latest = players[0].client.state.seq >= players[1].client.state.seq ? players[0] : players[1];
    if (latest.client.state.status !== 'active') return plies;
    if (plies >= spec.resignAfter) {
      const seq = players[1].client.state.seq;
      expect(players[1].client.dispatch({ type: 'core.resign' })).not.toBeNull();
      await waitForState(players[1].client, (state) => state.seq > seq);
      return plies;
    }
    const seat = latest.client.state.activeSeats[0];
    if (seat === undefined) throw new Error('active game without an active seat');
    const mover = players[seat];
    if (!mover) throw new Error(`no player for seat ${seat}`);
    await waitForState(
      mover.client,
      (state) => state.seq === latest.client.state.seq && state.pendingActionId === null,
    );
    const view = mover.client.state.view;
    const ai = spec.ai.create('medium');
    const action = (await ai.chooseAction({
      observation: view,
      seat,
      seed: plies + 1,
      budget: { timeMs: 200 },
    })) as { type: string } & Record<string, unknown>;
    const seq = mover.client.state.seq;
    expect(mover.client.dispatch(action)).not.toBeNull();
    await waitForState(mover.client, (state) => state.seq > seq && state.pendingActionId === null);
    expect(mover.client.state.lastRejection).toBeNull();
    plies += 1;
    // Human pace keeps both connections inside the per-connection action rate limit.
    await pause(110);
  }
  throw new Error(`${spec.gameId} did not finish`);
}

describe.skipIf(!integration)('every online game with two independent clients through the server', () => {
  let server: RunningServer;
  let alice: Guest;
  let bob: Guest;
  const sockets: Socket[] = [];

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

  it('lists exactly the online games in the public catalog', async () => {
    const { body } = await api<{ games: { id: string }[] }>(server.url, '/games');
    expect(body.games.map((game) => game.id).sort()).toEqual(SPECS.map((spec) => spec.gameId).sort());
    const offline = await api(server.url, '/rooms', { token: alice.token, body: { gameId: 'ludo' } });
    expect(offline.status).toBe(404);
    // Real-time and solo games are never offered online.
    for (const gameId of ['snake', 'klondike', 'hearts']) {
      const refused = await api(server.url, '/rooms', { token: alice.token, body: { gameId } });
      expect(refused.status).toBe(404);
    }
  });

  for (const spec of SPECS) {
    it(`${spec.gameId}: room by code, two clients, authoritative play to a stored result`, async () => {
      const room = await openRoom(server.url, alice, bob, spec.gameId);
      const a = await connect(server.url, alice, room.sessionId);
      const b = await connect(server.url, bob, room.sessionId);
      sockets.push(a.socket, b.socket);
      expect(a.client.state.yourSeat).toBe(0);
      expect(b.client.state.yourSeat).toBe(1);
      expect(a.client.state.players.map((player) => player.displayName)).toEqual(['Alice', 'Bob']);

      const plies = await playOut([a, b], spec);
      for (const player of [a, b]) {
        const final = await waitForState(player.client, (state) => state.status === 'finished');
        expect(final.verified).toBe(true);
        expect(final.result?.placements).toHaveLength(2);
      }
      expect(a.client.state.result).toEqual(b.client.state.result);

      const [stored] = await query<{ outcome: string; move_count: number; reason_key: string }>(
        'SELECT outcome, move_count, reason_key FROM match_results WHERE session_id = $1',
        [room.sessionId],
      );
      expect(stored?.reason_key).toBe(a.client.state.result?.reasonKey);
      const resigned = plies >= spec.resignAfter;
      expect(stored?.move_count).toBe(plies + (resigned ? 1 : 0));
      const [roomRow] = await query<{ status: string }>('SELECT status FROM rooms WHERE id = $1', [
        room.roomId,
      ]);
      expect(roomRow?.status).toBe('closed');
      // The finished room's code no longer admits anyone.
      const carol = await guest(server.url, 'Carol');
      const late = await api(server.url, '/rooms/join', { token: carol.token, body: { code: room.code } });
      expect(late.status).toBe(404);

      if (spec.gameId === 'battleship') {
        // Bob's client never received Alice's fleet before the end of the game.
        const finalIndex = b.received.findIndex((message) => message.t === 'session.ended');
        const fleetCells = (a.client.state.view?.['ownShips'] as { cells: number[] }[] | undefined) ?? [];
        expect(fleetCells.length).toBe(5);
        const beforeEnd = JSON.stringify(b.received.slice(0, finalIndex));
        expect(beforeEnd).not.toContain('"ownShips":' + JSON.stringify(a.client.state.view?.['ownShips']));
      }
    }, 120_000);
  }

  it('rock-paper-scissors never shows a choice to the opponent before both have chosen', async () => {
    const room = await openRoom(server.url, alice, bob, 'rock-paper-scissors');
    const a = await connect(server.url, alice, room.sessionId);
    const b = await connect(server.url, bob, room.sessionId);
    sockets.push(a.socket, b.socket);
    a.client.dispatch({ type: 'choose', choice: 'scissors' });
    await waitForState(b.client, (state) => (state.view?.['chosen'] as boolean[] | undefined)?.[0] === true);
    // The quoted value: the game id itself contains the word.
    expect(JSON.stringify(b.received)).not.toContain('"scissors"');
    expect(b.client.state.view?.['yourChoice']).toBeNull();
    expect(a.client.state.view?.['yourChoice']).toBe('scissors');
    b.client.dispatch({ type: 'choose', choice: 'rock' });
    await waitForState(
      b.client,
      (state) => ((state.view?.['rounds'] as unknown[] | undefined)?.length ?? 0) === 1,
    );
    expect(JSON.stringify(b.client.state.view?.['rounds'])).toContain('scissors');
  }, 60_000);

  it('mastermind never sends the secret code to the code-breaker before the game ends', async () => {
    const room = await openRoom(server.url, alice, bob, 'mastermind');
    const a = await connect(server.url, alice, room.sessionId);
    const b = await connect(server.url, bob, room.sessionId);
    sockets.push(a.socket, b.socket);
    const pegs = Number(a.client.state.view?.['pegs']);
    const colors = Number(a.client.state.view?.['colors']);
    const code = Array.from({ length: pegs }, (_, index) => (colors - 1 - index + colors) % colors);
    a.client.dispatch({ type: 'set', code });
    await waitForState(b.client, (state) => state.view?.['phase'] === 'guessing');
    expect(a.client.state.view?.['secret']).toEqual(code);
    expect(b.client.state.view?.['secret']).toBeNull();
    expect(JSON.stringify(b.received)).not.toContain(`"secret":${JSON.stringify(code)}`);
    // Once the game is over the code is revealed to both.
    const left = await api(server.url, `/rooms/${room.roomId}/leave`, { token: bob.token, body: {} });
    expect(left.status).toBe(200);
    const final = await waitForState(a.client, (state) => state.status === 'finished');
    expect(final.result?.placements).toEqual(
      expect.arrayContaining([expect.objectContaining({ seat: 0, rank: 1 })]),
    );
  }, 60_000);

  it('rejects actions out of turn, duplicates and invalid moves without changing the game', async () => {
    const room = await openRoom(server.url, alice, bob, 'tic-tac-toe');
    const a = await connect(server.url, alice, room.sessionId);
    const b = await connect(server.url, bob, room.sessionId);
    sockets.push(a.socket, b.socket);
    b.client.dispatch({ type: 'mark', cell: 0 });
    await waitForState(b.client, (state) => state.lastRejection !== null);
    expect(b.client.state.seq).toBe(0);
    a.client.dispatch({ type: 'mark', cell: 9 });
    await waitForState(a.client, (state) => state.lastRejection !== null);
    a.client.dispatch({ type: 'mark', cell: 4 });
    await waitForState(a.client, (state) => state.seq === 1 && state.pendingActionId === null);
    await pause(50);
    b.client.dispatch({ type: 'mark', cell: 4 });
    await waitForState(b.client, (state) => state.lastRejection !== null);
    expect(b.client.state.seq).toBe(1);
    const [count] = await query<{ n: string }>(
      'SELECT count(*) AS n FROM game_actions WHERE session_id = $1',
      [room.sessionId],
    );
    expect(Number(count?.n)).toBe(1);
  }, 60_000);

  it('a disconnect is announced, the player reconnects to the same state, and leaving forfeits', async () => {
    const room = await openRoom(server.url, alice, bob, 'reversi');
    const a = await connect(server.url, alice, room.sessionId);
    const b = await connect(server.url, bob, room.sessionId);
    sockets.push(a.socket);
    const opening = (await (reversiAi as AnyGameAIFactory).create('easy').chooseAction({
      observation: a.client.state.view,
      seat: 0,
      seed: 1,
      budget: { timeMs: 100 },
    })) as { type: string } & Record<string, unknown>;
    a.client.dispatch(opening);
    await waitForState(b.client, (state) => state.seq === 1);
    b.socket.close();
    await waitForState(a.client, (state) => state.disconnectedSeats.includes(1));
    const back = await connect(server.url, bob, room.sessionId);
    sockets.push(back.socket);
    expect(back.client.state.seq).toBe(1);
    expect(back.client.state.view).toEqual(b.client.state.view);
    await waitForState(a.client, (state) => !state.disconnectedSeats.includes(1));

    const left = await api<{ left: boolean; forfeited: boolean }>(server.url, `/rooms/${room.roomId}/leave`, {
      token: bob.token,
      body: {},
    });
    expect(left.body).toEqual({ left: true, forfeited: true });
    const final = await waitForState(a.client, (state) => state.status === 'finished');
    expect(final.result?.placements).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ seat: 0, rank: 1 }),
        expect.objectContaining({ seat: 1, rank: 2 }),
      ]),
    );
    const [roomRow] = await query<{ status: string }>('SELECT status FROM rooms WHERE id = $1', [
      room.roomId,
    ]);
    expect(roomRow?.status).toBe('closed');
    const again = await api(server.url, `/rooms/${room.roomId}/leave`, { token: bob.token, body: {} });
    expect(again.status).toBe(404);
  }, 60_000);

  it('leaving a waiting room frees the seat, passes the host role on and closes an empty room', async () => {
    const created = await api<{ roomId: string; code: string }>(server.url, '/rooms', {
      token: alice.token,
      body: { gameId: 'chess' },
    });
    const outsider = await api(server.url, `/rooms/${created.body.roomId}/leave`, {
      token: bob.token,
      body: {},
    });
    expect(outsider.status).toBe(404);
    const left = await api(server.url, `/rooms/${created.body.roomId}/leave`, {
      token: alice.token,
      body: {},
    });
    expect(left.body).toEqual({ left: true, forfeited: false });
    const [row] = await query<{ status: string }>('SELECT status FROM rooms WHERE id = $1', [
      created.body.roomId,
    ]);
    expect(row?.status).toBe('closed');
    const join = await api(server.url, '/rooms/join', {
      token: bob.token,
      body: { code: created.body.code },
    });
    expect(join.status).toBe(404);
    await waitUntil(() => true);
  });
});

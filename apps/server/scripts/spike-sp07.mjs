// SP-07 harness: two server instances, one PostgreSQL, one Redis (docs/spikes/SP-07.md).
//
// Start two built instances first (see the spike report for the exact commands), then:
//   node scripts/spike-sp07.mjs <instanceA> <instanceB> <databaseUrl> <result.json>
//
// Part 1 (affinity): 455 connect-four games of 22 moves = 10,010 actions, 100 games at a time;
//   each game's players use the same instance, games alternate between A and B.
// Part 2 (race): one seat sends two different moves for the same turn through A and B at once.
// Afterwards the database is checked for sequence gaps and duplicate actions.
import { performance } from 'node:perf_hooks';
import { writeFileSync } from 'node:fs';
import { Listeners, SessionClient } from '@patriki/net';
import pg from 'pg';
import { io } from 'socket.io-client';

const [instanceA, instanceB, dbArgument, resultPath, mode] = process.argv.slice(2);
const databaseUrl = dbArgument === '--test-db-env' ? process.env['TEST_DATABASE_URL'] : dbArgument;
const loadOnly = mode === '--load-only';
if (loadOnly) {
  const local = [instanceA, instanceB].every((value) => value && new URL(value).hostname === '127.0.0.1');
  if (!local || !databaseUrl || !/^[a-zA-Z0-9_]+_test$/.test(new URL(databaseUrl).pathname.slice(1))) {
    throw new Error('The measured workload requires two loopback instances and a disposable test database.');
  }
}
if (!resultPath) throw new Error('usage: spike-sp07.mjs <instanceA> <instanceB> <databaseUrl> <result.json>');

const MOVES = [6, 3, 6, 3, 0, 2, 4, 3, 3, 6, 6, 2, 3, 2, 4, 1, 4, 1, 2, 1, 6, 0];
const GAMES = Number(process.env['SP07_GAMES'] ?? 455);
const CONCURRENCY = Number(process.env['SP07_CONCURRENCY'] ?? 100);
/** Per-connection action limit is 5 per second (RATE_LIMITS.actions); players pace below it. */
const PLAYER_PACE_MS = 220;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function api(base, path, { token, body } = {}) {
  const response = await fetch(`${base}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const json = await response.json();
  if (!response.ok) throw new Error(`${path} -> ${response.status} ${JSON.stringify(json)}`);
  return json;
}

function connect(base, token) {
  const socket = io(`${base}/play`, {
    transports: ['websocket'],
    auth: { token },
    reconnection: false,
    forceNew: true,
  });
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

function transportOf(socket) {
  const messages = new Listeners();
  const closed = new Listeners();
  socket.on('message', (message) => messages.emit(message));
  socket.on('disconnect', (reason) => closed.emit(reason));
  return {
    send: (message) => socket.emit('message', message),
    onMessage: (handler) => messages.add(handler),
    onClose: (handler) => closed.add(handler),
    close: () => socket.close(),
  };
}

async function waitFor(client, predicate, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (!predicate(client.state)) {
    if (Date.now() > deadline) throw new Error(`timeout at seq ${client.state.seq}`);
    await sleep(5);
  }
}

async function startedSession(base, joinBase) {
  const [alice, bob] = await Promise.all([
    api(base, '/auth/guest', { body: { displayName: 'Load A' } }),
    api(base, '/auth/guest', { body: { displayName: 'Load B' } }),
  ]);
  const room = await api(base, '/rooms', { token: alice.token, body: { gameId: 'connect-four' } });
  const joined = await api(joinBase, '/rooms/join', { token: bob.token, body: { code: room.code } });
  return { alice, bob, sessionId: joined.sessionId };
}

async function playGame(index, latencies) {
  const base = index % 2 === 0 ? instanceA : instanceB;
  const { alice, bob, sessionId } = await startedSession(base, index % 2 === 0 ? instanceB : instanceA);
  const players = await Promise.all(
    [alice, bob].map(async (player) => {
      const socket = await connect(base, player.token);
      const client = new SessionClient(transportOf(socket), sessionId);
      client.join();
      await waitFor(client, (state) => state.phase === 'joined', 10_000);
      return { socket, client, lastActionAt: 0 };
    }),
  );
  try {
    for (const [move, column] of MOVES.entries()) {
      const mover = players[move % 2];
      const wait = mover.lastActionAt + PLAYER_PACE_MS - performance.now();
      if (wait > 0) await sleep(wait);
      await waitFor(
        mover.client,
        (state) => state.seq === move && state.activeSeats.includes(move % 2),
        15_000,
      );
      const sentAt = performance.now();
      mover.lastActionAt = sentAt;
      if (mover.client.dispatch({ type: 'drop', column }) === null) throw new Error('dispatch refused');
      await waitFor(mover.client, (state) => state.seq >= move + 1 && state.pendingActionId === null, 15_000);
      latencies.push(performance.now() - sentAt);
    }
    await waitFor(players[0].client, (state) => state.status === 'finished', 15_000);
  } finally {
    for (const player of players) player.socket.close();
  }
  return sessionId;
}

async function affinityRun() {
  const latencies = [];
  const failures = [];
  const sessions = [];
  let next = 0;
  const started = performance.now();
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < GAMES) {
        const index = next++;
        try {
          sessions.push(await playGame(index, latencies));
        } catch (error) {
          failures.push(`game ${index}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }),
  );
  const seconds = (performance.now() - started) / 1000;
  latencies.sort((a, b) => a - b);
  const percentile = (p) =>
    Math.round(latencies[Math.min(latencies.length - 1, Math.floor((p / 100) * latencies.length))] ?? NaN);
  return {
    games: GAMES,
    concurrency: CONCURRENCY,
    completedGames: sessions.length,
    failures: failures.slice(0, 20),
    failureCount: failures.length,
    actionsAcknowledged: latencies.length,
    seconds: Math.round(seconds * 10) / 10,
    actionsPerSecond: Math.round(latencies.length / seconds),
    ackLatencyMs: {
      p50: percentile(50),
      p95: percentile(95),
      p99: percentile(99),
      max: Math.round(latencies.at(-1) ?? NaN),
    },
    sessions,
  };
}

/** The same seat sends two different moves for turn 1 through both instances at the same time. */
async function raceRun() {
  const { alice, bob, sessionId } = await startedSession(instanceA, instanceB);
  const [onA, onB] = await Promise.all([connect(instanceA, alice.token), connect(instanceB, alice.token)]);
  const inboxes = [[], []];
  onA.on('message', (message) => inboxes[0].push(message));
  onB.on('message', (message) => inboxes[1].push(message));
  for (const socket of [onA, onB]) socket.emit('message', { t: 'session.join', d: { sessionId } });
  const deadline = Date.now() + 10_000;
  while (!inboxes.every((inbox) => inbox.some((message) => message.t === 'session.snapshot'))) {
    if (Date.now() > deadline) throw new Error('race: no snapshots');
    await sleep(10);
  }
  onA.emit('message', {
    t: 'session.action',
    d: { sessionId, actionId: 'race-move-on-a', baseSeq: 0, action: { type: 'drop', column: 3 } },
  });
  onB.emit('message', {
    t: 'session.action',
    d: { sessionId, actionId: 'race-move-on-b', baseSeq: 0, action: { type: 'drop', column: 4 } },
  });
  await sleep(2000);
  onA.close();
  onB.close();
  const summarize = (inbox) =>
    inbox
      .filter((message) => message.t !== 'session.snapshot')
      .map((message) => `${message.t}${message.d?.code ? `:${message.d.code}` : ''}`);
  return { sessionId, bob: bob.userId, instanceA: summarize(inboxes[0]), instanceB: summarize(inboxes[1]) };
}

async function integrity(client, sessionIds) {
  const { rows } = await client.query(
    `SELECT s.id, s.last_seq, count(a.seq)::int AS actions, coalesce(max(a.seq), 0) AS max_seq,
            count(DISTINCT a.action_id)::int AS distinct_ids
       FROM game_sessions s LEFT JOIN game_actions a ON a.session_id = s.id
      WHERE s.id = ANY($1::uuid[])
      GROUP BY s.id, s.last_seq`,
    [sessionIds],
  );
  const gaps = rows.filter((row) => row.actions !== row.max_seq || row.last_seq !== row.max_seq);
  const duplicates = rows.filter((row) => row.distinct_ids !== row.actions);
  const results = await client.query(
    'SELECT count(*)::int AS n FROM match_results WHERE session_id = ANY($1::uuid[])',
    [sessionIds],
  );
  return {
    sessions: rows.length,
    actionsStored: rows.reduce((sum, row) => sum + row.actions, 0),
    sessionsWithGaps: gaps.length,
    sessionsWithDuplicateActionIds: duplicates.length,
    verifiedResults: results.rows[0].n,
  };
}

const database = new pg.Client({ connectionString: databaseUrl });
await database.connect();
try {
  const affinity = await affinityRun();
  const affinityIntegrity = await integrity(database, affinity.sessions);
  if (loadOnly) {
    const { sessions: _sessionIds, ...summary } = affinity;
    const result = {
      measuredAt: new Date().toISOString(),
      mode: 'normal-games',
      ...summary,
      integrity: affinityIntegrity,
    };
    writeFileSync(resultPath, `${JSON.stringify(result, null, 2)}\n`);
    console.log(JSON.stringify(result));
    if (
      summary.failureCount ||
      affinityIntegrity.sessionsWithGaps ||
      affinityIntegrity.sessionsWithDuplicateActionIds ||
      affinityIntegrity.verifiedResults !== GAMES
    ) {
      throw new Error('Normal workload did not complete with the expected durable results');
    }
  } else {
    const race = await raceRun();
    const raceRows = await database.query(
      'SELECT seq, action_id FROM game_actions WHERE session_id = $1 ORDER BY seq',
      [race.sessionId],
    );
    const result = {
      measuredAt: new Date().toISOString(),
      instances: [instanceA, instanceB],
      affinity: { ...affinity, sessions: undefined, integrity: affinityIntegrity },
      race: { ...race, storedActions: raceRows.rows },
    };
    writeFileSync(resultPath, `${JSON.stringify(result, null, 2)}\n`);
    console.log(JSON.stringify(result, null, 2));
  }
} finally {
  await database.end();
}

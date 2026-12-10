/**
 * Conformance kit v0 (GAME_SDK.md §14). Framework-agnostic: it returns a report, and each game's
 * own test asserts that the report has no failures.
 */
import { canonicalJson } from '../json.js';
import { replayActions } from '../replay.js';
import { nextInt, rngFromSeed, type RngState } from '../rng.js';
import { validateSchema } from '../schema.js';
import { createSession, restoreSession, type GameSession } from '../session.js';
import { SDK_API_LEVEL } from '../types.js';
import type {
  GameDefinition,
  GameEvent,
  GamePlayer,
  JsonValue,
  RngSeed,
  SeatIndex,
  Viewer,
} from '../types.js';

export interface ConformanceOptions {
  /** Untrusted config to start sessions with. Default: `definition.config.defaults`. */
  readonly config?: unknown;
  /** Number of random playouts. Default 20. */
  readonly playouts?: number;
  /** Safety limit per playout. Default 1000. */
  readonly maxPlies?: number;
  /** Base seed for the playouts and the sessions. Default: a fixed test seed. */
  readonly seed?: RngSeed;
  /** Players to seat. Default: the minimum number of human players. */
  readonly players?: readonly GamePlayer[];
  /** Actions that are never valid; each must be rejected without changing the state. */
  readonly invalidActions?: readonly unknown[];
}

export interface ConformanceReport {
  readonly playouts: number;
  readonly plies: number;
  readonly failures: readonly string[];
}

const DEFAULT_SEED: RngSeed = 'c0ffee'.padEnd(64, '0');
const KEBAB = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const SEMVER = /^\d+\.\d+\.\d+$/;

export function runConformance<C, S, A, V, E extends GameEvent>(
  definition: GameDefinition<C, S, A, V, E>,
  options: ConformanceOptions = {},
): ConformanceReport {
  const failures: string[] = [];
  const fail = (message: string): void => {
    failures.push(message);
  };
  checkMetadata(definition, fail);

  const config = options.config ?? definition.config.defaults;
  if (!validateSchema(definition.config.schema, config).ok)
    fail('config: the default config does not validate');
  if (!definition.rules.legalActions) {
    fail('rules.legalActions is required for the conformance kit');
    return { playouts: 0, plies: 0, failures };
  }

  const players = options.players ?? defaultPlayers(definition.metadata.players.min);
  const seed = options.seed ?? DEFAULT_SEED;
  let choice = rngFromSeed(seed);
  let plies = 0;
  const playouts = options.playouts ?? 20;

  for (let index = 0; index < playouts; index += 1) {
    const sessionId = `conformance-${index}`;
    let session: GameSession<C, S, A, V, E>;
    try {
      session = createSession({ id: sessionId, definition, config, players, seed, now: 0 });
    } catch (error) {
      fail(`playout ${index}: createSession threw ${String(error)}`);
      break;
    }
    const outcome = playout(session, players, choice, options, (message) =>
      fail(`playout ${index}: ${message}`),
    );
    choice = outcome.rng;
    plies += outcome.plies;

    try {
      const replay = replayActions(definition, {
        sessionId,
        config: canonicalClone(config),
        players,
        seed,
        startedAt: 0,
        actions: session.actionLog,
      });
      if (replay.finalStateHash !== session.stateHash())
        fail(`playout ${index}: replay produced a different state`);
    } catch (error) {
      fail(`playout ${index}: replay failed: ${String(error)}`);
    }
  }
  return { playouts, plies, failures };
}

function playout<C, S, A, V, E extends GameEvent>(
  session: GameSession<C, S, A, V, E>,
  players: readonly GamePlayer[],
  rng: RngState,
  options: ConformanceOptions,
  fail: (message: string) => void,
): { rng: RngState; plies: number } {
  const { definition } = session;
  const maxPlies = options.maxPlies ?? 1000;
  let choice = rng;
  let plies = 0;
  let restoredOnce = false;

  while (session.status === 'active') {
    if (plies >= maxPlies) {
      fail(`did not finish within ${maxPlies} plies`);
      break;
    }
    checkSerialization(session, fail);
    checkViews(session, players, fail);

    const active = session.activeSeats();
    const seat = active[0];
    if (seat === undefined) {
      fail('session is active but no seat is active');
      break;
    }
    const legal = session.legalActions(seat);
    if (legal.length === 0) {
      fail(`active seat ${seat} has no legal actions`);
      break;
    }
    for (const action of legal) {
      const validation = definition.rules.validate(session.state, action, seat, { now: plies });
      if (!validation.ok)
        fail(`legal action ${canonicalJson(action as JsonValue)} failed validate: ${validation.code}`);
    }

    const hashBefore = session.stateHash();
    probeRejections(session, players, active, legal, options.invalidActions ?? [], plies, fail);
    if (session.stateHash() !== hashBefore) fail('a rejected action changed the state');

    const [pick, next] = nextInt(choice, legal.length);
    choice = next;
    const envelope = {
      sessionId: session.id,
      actionId: `ply-${plies.toString().padStart(6, '0')}`,
      baseSeq: session.seq,
      action: legal[pick],
    };
    if (!submitWithRetry(session, envelope, seat, plies, fail)) break;
    plies += 1;

    if (!restoredOnce && plies === 3) {
      restoredOnce = true;
      try {
        const restored = restoreSession(definition, session.snapshot());
        if (restored.stateHash() !== session.stateHash() || restored.seq !== session.seq) {
          fail('snapshot restore produced a different session');
        }
      } catch (error) {
        fail(`snapshot restore threw: ${String(error)}`);
      }
    }
  }

  if (session.status === 'finished') {
    const result = session.result;
    if (!result) {
      fail('finished session has no result');
    } else {
      const seats = result.placements.map((placement) => placement.seat).sort((a, b) => a - b);
      if (canonicalJson(seats) !== canonicalJson(players.map((player) => player.seat))) {
        fail('result placements must list every seat exactly once');
      }
      if (result.placements.some((placement) => placement.rank < 1)) fail('ranks start at 1');
    }
  }
  return { rng: choice, plies };
}

/** Submits a legal action, then retries it with the same id; returns true when it was accepted. */
function submitWithRetry<C, S, A, V, E extends GameEvent>(
  session: GameSession<C, S, A, V, E>,
  envelope: {
    readonly sessionId: string;
    readonly actionId: string;
    readonly baseSeq: number;
    readonly action: unknown;
  },
  seat: SeatIndex,
  ply: number,
  fail: (message: string) => void,
): boolean {
  const expectedSeq = session.seq + 1;
  try {
    const outcome = session.submit(envelope, seat, ply);
    if (outcome.status !== 'accepted' || outcome.seq !== expectedSeq) {
      fail(`legal action was not accepted (${outcome.status})`);
      return false;
    }
    const duplicate = session.submit(envelope, seat, ply);
    if (duplicate.status !== 'duplicate' || duplicate.seq !== expectedSeq)
      fail('a retried action was not reported as duplicate');
    return true;
  } catch (error) {
    fail(`submit threw (state mutation or non-total rules?): ${String(error)}`);
    return false;
  }
}

function probeRejections<C, S, A, V, E extends GameEvent>(
  session: GameSession<C, S, A, V, E>,
  players: readonly GamePlayer[],
  active: readonly SeatIndex[],
  legal: readonly A[],
  invalidActions: readonly unknown[],
  ply: number,
  fail: (message: string) => void,
): void {
  const inactive = players.find((player) => !active.includes(player.seat));
  if (inactive && legal[0] !== undefined) {
    const outcome = session.submit(
      { sessionId: session.id, actionId: `inactive-${ply}`, baseSeq: session.seq, action: legal[0] },
      inactive.seat,
      ply,
    );
    if (outcome.status !== 'rejected')
      fail(`an action from inactive seat ${inactive.seat} was ${outcome.status}`);
  }
  const probes: readonly unknown[] = [{ type: '__not-a-real-action__' }, ...invalidActions];
  probes.forEach((action, index) => {
    const outcome = session.submit(
      { sessionId: session.id, actionId: `invalid-${ply}-${index}`, baseSeq: session.seq, action },
      active[0] ?? 0,
      ply,
    );
    if (outcome.status !== 'rejected') fail(`invalid action ${index} was ${outcome.status}`);
  });
}

function checkSerialization<C, S, A, V, E extends GameEvent>(
  session: GameSession<C, S, A, V, E>,
  fail: (message: string) => void,
): void {
  const { serializer } = session.definition;
  try {
    const json = serializer.serialize(session.state);
    const text = canonicalJson(json);
    const parsed = JSON.parse(text) as JsonValue;
    const again = canonicalJson(
      serializer.serialize(serializer.deserialize(parsed, serializer.stateVersion)),
    );
    if (again !== text) fail('serialize → deserialize → serialize is not stable');
  } catch (error) {
    fail(`serialization failed: ${String(error)}`);
  }
}

function checkViews<C, S, A, V, E extends GameEvent>(
  session: GameSession<C, S, A, V, E>,
  players: readonly GamePlayer[],
  fail: (message: string) => void,
): void {
  const viewers: Viewer[] = [
    { kind: 'spectator' },
    ...players.map((player) => ({ kind: 'seat' as const, seat: player.seat })),
  ];
  for (const viewer of viewers) {
    try {
      canonicalJson(session.viewFor(viewer) as JsonValue);
    } catch (error) {
      fail(`view for ${JSON.stringify(viewer)} is not JSON-safe: ${String(error)}`);
    }
  }
}

function checkMetadata<C, S, A, V, E extends GameEvent>(
  definition: GameDefinition<C, S, A, V, E>,
  fail: (message: string) => void,
): void {
  const { metadata } = definition;
  if (!KEBAB.test(metadata.id)) fail(`metadata.id "${metadata.id}" is not kebab-case`);
  if (!SEMVER.test(metadata.engineVersion)) fail('metadata.engineVersion is not semver');
  if (metadata.sdkApi !== SDK_API_LEVEL) fail(`metadata.sdkApi ${metadata.sdkApi} is not ${SDK_API_LEVEL}`);
  if (metadata.players.min < 1 || metadata.players.min > metadata.players.max)
    fail('metadata.players range is invalid');
  if (metadata.estimatedMinutes.min > metadata.estimatedMinutes.max)
    fail('metadata.estimatedMinutes range is invalid');
  if (!Number.isInteger(definition.serializer.stateVersion) || definition.serializer.stateVersion < 1) {
    fail('serializer.stateVersion must be a positive integer');
  }
}

function defaultPlayers(count: number): readonly GamePlayer[] {
  return Array.from({ length: count }, (_, seat) => ({
    seat,
    ref: `test:${seat}`,
    kind: 'human' as const,
    displayName: `Player ${seat + 1}`,
  }));
}

function canonicalClone(value: unknown): JsonValue {
  return JSON.parse(JSON.stringify(value)) as JsonValue;
}

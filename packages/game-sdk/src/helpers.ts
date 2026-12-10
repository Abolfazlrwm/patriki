/**
 * Shared rule helpers for turn-based games (GAME_SDK.md §4). Engines use them instead of
 * re-implementing results, seat rotation and replay serialization in every game.
 */
import { SerializationError } from './errors.js';
import { rngFromSeed, type RngState } from './rng.js';
import { validateSchema } from './schema.js';
import type { GameResult, GameSerializer, JsonValue, RngSeed, Schema, SeatIndex } from './types.js';

/** The next seat in clockwise order. */
export const nextSeat = (seat: SeatIndex, seats: number): SeatIndex => (seat + 1) % seats;

/** A decisive result: `winner` ranks first, everyone else shares second place. */
export function winResult(
  winner: SeatIndex,
  seats: number,
  reasonKey: string,
  stats?: Readonly<Record<string, JsonValue>>,
): GameResult {
  return {
    outcome: 'decisive',
    placements: Array.from({ length: seats }, (_, seat) => ({ seat, rank: seat === winner ? 1 : 2 })),
    reasonKey,
    ...(stats === undefined ? {} : { stats }),
  };
}

/** A draw: every seat shares first place. */
export function drawResult(
  seats: number,
  reasonKey: string,
  stats?: Readonly<Record<string, JsonValue>>,
): GameResult {
  return {
    outcome: 'draw',
    placements: Array.from({ length: seats }, (_, seat) => ({ seat, rank: 1 })),
    reasonKey,
    ...(stats === undefined ? {} : { stats }),
  };
}

/**
 * Ranks seats by score (higher is better unless `lowerIsBetter`). Equal scores share a rank; when
 * every seat ties the outcome is a draw.
 */
export function scoreResult(
  scores: readonly number[],
  reasonKey: string,
  options: { readonly lowerIsBetter?: boolean; readonly stats?: Readonly<Record<string, JsonValue>> } = {},
): GameResult {
  const better = (a: number, b: number) => (options.lowerIsBetter ? a < b : a > b);
  const placements = scores.map((score, seat) => ({
    seat,
    rank: 1 + scores.filter((other) => better(other, score)).length,
    score,
  }));
  const draw = placements.every((placement) => placement.rank === 1);
  return {
    outcome: draw ? 'draw' : 'decisive',
    placements,
    reasonKey,
    ...(options.stats === undefined ? {} : { stats: options.stats }),
  };
}

/**
 * The result of a single-player game. There is no opponent to rank against, so the outcome is
 * carried in `stats.won` (and `stats.score` when the game keeps one); the UI and statistics read
 * these two fields for every solo game.
 */
export function soloResult(
  won: boolean,
  reasonKey: string,
  options: { readonly score?: number; readonly stats?: Readonly<Record<string, JsonValue>> } = {},
): GameResult {
  return {
    outcome: 'decisive',
    placements: [{ seat: 0, rank: 1, ...(options.score === undefined ? {} : { score: options.score }) }],
    reasonKey,
    stats: { ...options.stats, won, ...(options.score === undefined ? {} : { score: options.score }) },
  };
}

/** One recorded game action with the seat that made it. */
export interface LoggedAction<A> {
  readonly seat: SeatIndex;
  readonly action: A;
}

/** State shape required by {@link logSerializer}: the log plus the inputs needed to rebuild it. */
export interface ReplayableState<A> {
  readonly log: readonly LoggedAction<A>[];
  /** Setup parameters (config-derived) as plain JSON, for example `{ "piles": [3, 4, 5] }`. */
  readonly setup: JsonValue;
  /** Initial RNG state for games with chance; `null` for games without randomness. */
  readonly origin: RngState | null;
}

export interface LogSerializerOptions<S extends ReplayableState<A>, A> {
  readonly gameId: string;
  readonly actionSchema: Schema<A>;
  /** Rebuilds the initial state; must throw (or return null) for invalid setup parameters. */
  readonly initial: (setup: JsonValue, origin: RngState | null) => S | null;
  /** Validates and applies one action; returns null when the rules reject it. */
  readonly step: (state: S, seat: SeatIndex, action: A) => S | null;
  /** Upper bound on the log length accepted from storage or a peer. */
  readonly maxLog: number;
  readonly randomness: boolean;
}

const RNG_KEY = /^[0-9a-f]{64}$/;

/**
 * Serializes a state as its setup, initial RNG and action log, and deserializes by replaying the
 * log through the rules. A stored or received state can therefore never describe an impossible
 * position: every move is re-validated. The RNG key stays authority-only (it is never in a view).
 */
export function logSerializer<S extends ReplayableState<A>, A>(
  options: LogSerializerOptions<S, A>,
): GameSerializer<S> {
  const fail = (message: string): never => {
    throw new SerializationError(`Invalid ${options.gameId} state: ${message}`);
  };
  return {
    stateVersion: 1,
    serialize: (state) => ({
      v: 1,
      setup: state.setup,
      origin: state.origin === null ? null : { key: state.origin.key, counter: state.origin.counter },
      log: state.log.map((entry) => ({ s: entry.seat, a: entry.action as JsonValue })),
    }),
    deserialize: (json, fromVersion) => {
      if (fromVersion !== 1) fail(`unsupported state version ${fromVersion}`);
      if (typeof json !== 'object' || json === null || Array.isArray(json)) return fail('not an object');
      const record = json as Readonly<Record<string, JsonValue>>;
      if (record['v'] !== 1) fail('wrong format version');
      const rawOrigin = record['origin'];
      let origin: RngState | null = null;
      if (options.randomness) {
        if (typeof rawOrigin !== 'object' || rawOrigin === null || Array.isArray(rawOrigin))
          return fail('missing RNG origin');
        const { key, counter } = rawOrigin as Readonly<Record<string, JsonValue>>;
        if (typeof key !== 'string' || !RNG_KEY.test(key)) return fail('bad RNG key');
        if (typeof counter !== 'number' || !Number.isInteger(counter) || counter < 0)
          return fail('bad RNG counter');
        origin = { algorithm: 'chacha20', key, counter };
      } else if (rawOrigin !== null) {
        fail('unexpected RNG origin');
      }
      const log = record['log'];
      if (!Array.isArray(log)) return fail('missing log');
      if (log.length > options.maxLog) fail('log too long');
      let state: S | null;
      try {
        state = options.initial(record['setup'] ?? null, origin);
      } catch (error) {
        return fail(`bad setup (${error instanceof Error ? error.message : String(error)})`);
      }
      if (!state) return fail('bad setup');
      for (const [index, entry] of (log as readonly JsonValue[]).entries()) {
        if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) fail(`entry ${index}`);
        const { s, a } = entry as Readonly<Record<string, JsonValue>>;
        if (typeof s !== 'number' || !Number.isInteger(s) || s < 0) fail(`seat at ${index}`);
        const checked = validateSchema(options.actionSchema, a);
        if (!checked.ok) return fail(`action at ${index}`);
        const next = options.step(state, s as number, checked.value);
        if (!next) return fail(`illegal action at ${index}`);
        state = next;
      }
      return state;
    },
  };
}

/** The RNG origin for a game with chance, derived from the authority seed. */
export const rngOrigin = (seed: RngSeed): RngState => rngFromSeed(seed);

/** Small deterministic PRNG for AI variety and tie-breaking (never used for game rules). */
export function aiRandom(seed: number): () => number {
  // Mix the seed first (MurmurHash3 finalizer) so that small, consecutive seeds do not start
  // xorshift with nearly identical, tiny outputs.
  let x = Math.imul((seed >>> 0) ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0 || 0x9e3779b9;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x / 2 ** 32;
  };
}

/**
 * Public contracts of the patriki Game SDK (docs/GAME_SDK.md §4).
 *
 * Every game implements a {@link GameDefinition}. The same definition runs under the three
 * authorities (online server, LAN host, offline device) through the session runtime in
 * `session.ts`, so rules are written once and never depend on React, a transport or a platform.
 */
import type { StandardSchemaV1 } from '@standard-schema/spec';

// ---------------------------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------------------------

/** Kebab-case game identifier, for example `connect-four`. */
export type GameId = string;
/** Semantic version `major.minor.patch`. */
export type SemVer = `${number}.${number}.${number}`;
/** Player position in a game, `0 .. players.max - 1`. */
export type SeatIndex = number;
/** userId (online), local profile id (LAN/offline) or `ai:<seat>`. Display only for rules. */
export type PlayerRef = string;
/** Milliseconds since the Unix epoch, always supplied by the authority. */
export type EpochMs = number;
export type Locale = 'fa' | 'en';

export type JsonValue = null | boolean | number | string | readonly JsonValue[] | JsonObject;
export interface JsonObject {
  readonly [key: string]: JsonValue;
}

/** Standard Schema v1 (implemented by zod 4). Used for configuration and action validation. */
export type Schema<T> = StandardSchemaV1<unknown, T>;

/** 256-bit authority secret encoded as 64 lowercase hexadecimal characters (ADR-0009). */
export type RngSeed = string;

// ---------------------------------------------------------------------------------------------
// Metadata and configuration
// ---------------------------------------------------------------------------------------------

export type GameCategory = 'board' | 'card' | 'party' | 'word' | 'puzzle' | 'arcade';

/** Catalog shelves shown in the app. A game may appear on several. */
export type CatalogTag =
  'board' | 'strategy' | 'cards' | 'arcade' | 'sports' | 'party' | 'puzzle' | 'casual' | 'classic';
export const CATALOG_TAGS: readonly CatalogTag[] = [
  'board',
  'strategy',
  'cards',
  'arcade',
  'sports',
  'party',
  'puzzle',
  'casual',
  'classic',
];

export interface GameMetadata {
  readonly id: GameId;
  /** Engine version; replays and snapshots are compatible within one major version. */
  readonly engineVersion: SemVer;
  /** Game SDK contract level the engine targets ({@link SDK_API_LEVEL}). */
  readonly sdkApi: number;
  readonly nameKey: string;
  readonly descriptionKey: string;
  readonly rulesKey: string;
  readonly category: GameCategory;
  /** Catalog shelves (defaults to the category when absent). */
  readonly tags?: readonly CatalogTag[];
  readonly players: { readonly min: number; readonly max: number };
  readonly tempo: 'turn-based' | 'simultaneous' | 'real-time';
  readonly supportsAsync: boolean;
  readonly supportsDrawOffer: boolean;
  readonly hiddenInformation: boolean;
  readonly randomness: 'none' | 'seeded';
  readonly modes: {
    readonly online: boolean;
    readonly lan: boolean;
    readonly offlineAI: boolean;
    readonly localMultiplayer: boolean;
  };
  /** Eligible for rated online queues (ratings only ever come from verified server results). */
  readonly rankable: boolean;
  readonly estimatedMinutes: { readonly min: number; readonly max: number };
  readonly rendererKind: 'react' | 'phaser';
  readonly replayPolicy: 'actions' | 'actions+keyframes' | 'none';
}

export interface GameConfigSpec<C> {
  readonly schema: Schema<C>;
  readonly defaults: C;
  readonly presets?: Readonly<Record<string, Partial<C>>>;
}

// ---------------------------------------------------------------------------------------------
// Players, viewers and contexts
// ---------------------------------------------------------------------------------------------

export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';
/** Every AI-capable game implements all four levels (GAME_SDK.md §9). */
export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard', 'expert'];

export interface GamePlayer {
  readonly seat: SeatIndex;
  readonly ref: PlayerRef;
  readonly kind: 'human' | 'ai';
  /** Display only; never used by rules. */
  readonly displayName: string;
  readonly team?: number;
  readonly aiDifficulty?: Difficulty;
}

export type Viewer =
  | { readonly kind: 'seat'; readonly seat: SeatIndex }
  | { readonly kind: 'spectator' }
  /** Full state. Never sent to a client. */
  | { readonly kind: 'authority' };

export interface SetupContext<C> {
  readonly config: C;
  readonly players: readonly GamePlayer[];
  readonly seed: RngSeed;
  readonly now: EpochMs;
}

export interface RuleContext {
  /** Authority time. Engines never read the wall clock. */
  readonly now: EpochMs;
}

// ---------------------------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------------------------

export type Validation =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: string; readonly params?: Readonly<Record<string, JsonValue>> };

export interface Transition<S, E> {
  readonly state: S;
  readonly events: readonly E[];
}

export interface GameEvent {
  /** For example `disc.dropped` or `dice.rolled`. */
  readonly type: string;
  /** Default `'all'`. Seat-restricted events are removed from other viewers' feeds. */
  readonly visibility?: 'all' | { readonly seats: readonly SeatIndex[] };
  readonly data?: JsonValue;
}

export interface GameResult {
  readonly outcome: 'decisive' | 'draw' | 'aborted';
  /** One entry per seat. `rank` 1 is best; tied seats share a rank. */
  readonly placements: readonly {
    readonly seat: SeatIndex;
    readonly rank: number;
    readonly score?: number;
  }[];
  /** i18n key, for example `connect-four.result.four-in-a-row` or `core.resign`. */
  readonly reasonKey: string;
  readonly stats?: Readonly<Record<string, JsonValue>>;
}

export type GameStatus =
  { readonly phase: 'ongoing' } | { readonly phase: 'finished'; readonly result: GameResult };

export interface GameRules<C, S, A, V, E extends GameEvent> {
  /** Deterministic for a given (config, players, seed). */
  setup(ctx: SetupContext<C>): Transition<S, E>;
  /** Seats whose input is awaited. Empty when the game is finished. */
  activeSeats(state: S): readonly SeatIndex[];
  /** Pure check, no state change. Must be total: never throws for schema-valid input. */
  validate(state: S, action: A, actor: SeatIndex, ctx: RuleContext): Validation;
  /** Pure transition; called only after `validate` returned ok. Must not mutate `state`. */
  apply(state: S, action: A, actor: SeatIndex, ctx: RuleContext): Transition<S, E>;
  /** Projection for a viewer. Must not leak other seats' secrets. */
  view(state: S, viewer: Viewer): V;
  status(state: S): GameStatus;
  /** Used by AI, hints, UI highlighting and the conformance kit. */
  legalActions?(state: S, actor: SeatIndex): readonly A[];
}

export interface GameSerializer<S> {
  /** Bump on any change to the serialized shape. */
  readonly stateVersion: number;
  /** Canonical, JSON-safe representation of the state. */
  serialize(state: S): JsonValue;
  /** Must accept every older `stateVersion` still in use or throw {@link SerializationError}. */
  deserialize(json: JsonValue, fromVersion: number): S;
}

export interface GameDefinition<C, S, A, V, E extends GameEvent = GameEvent> {
  readonly metadata: GameMetadata;
  readonly config: GameConfigSpec<C>;
  /** Game-specific actions only; core actions are handled by the runtime. */
  readonly actionSchema: Schema<A>;
  readonly rules: GameRules<C, S, A, V, E>;
  readonly serializer: GameSerializer<S>;
}

/** A definition whose type parameters are erased, for registries and authorities. */
// The `any` parameters below are confined to this alias: registries hold games of different types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameDefinition = GameDefinition<any, any, any, any, any>;

// ---------------------------------------------------------------------------------------------
// Actions, events and session protocol values
// ---------------------------------------------------------------------------------------------

/** Actions handled by the runtime for every game. */
export type CoreAction = { readonly type: 'core.resign' };

export interface ActionEnvelope<A> {
  readonly sessionId: string;
  /** Client-generated unique id; the idempotency key for retries. */
  readonly actionId: string;
  /** Last `seq` the client had applied when it sent the action. */
  readonly baseSeq: number;
  readonly action: A | CoreAction;
}

export interface SequencedEvents<E> {
  /** Strictly increasing per session, without gaps. */
  readonly seq: number;
  readonly at: EpochMs;
  readonly events: readonly E[];
}

export type SubmitOutcome<E> =
  | { readonly status: 'accepted'; readonly seq: number; readonly batch: SequencedEvents<E> }
  | { readonly status: 'duplicate'; readonly seq: number }
  | {
      readonly status: 'rejected';
      readonly code: string;
      readonly params?: Readonly<Record<string, JsonValue>>;
    };

export type SessionStatus = 'active' | 'finished' | 'aborted';

export interface RecordedAction {
  readonly seq: number;
  readonly seat: SeatIndex;
  readonly at: EpochMs;
  readonly actionId: string;
  readonly action: JsonValue;
}

export interface SessionSnapshot {
  readonly sessionId: string;
  readonly gameId: GameId;
  readonly engineVersion: SemVer;
  readonly stateVersion: number;
  readonly config: JsonValue;
  readonly players: readonly GamePlayer[];
  readonly seq: number;
  readonly state: JsonValue;
  readonly stateHash: string;
  readonly status: SessionStatus;
  readonly result: GameResult | null;
  /** Idempotency window; survives restarts. */
  readonly recentActionIds: readonly (readonly [actionId: string, seq: number])[];
}

// ---------------------------------------------------------------------------------------------
// AI
// ---------------------------------------------------------------------------------------------

export interface AIRequest<V, A> {
  /** The AI seat's own view, never the authority state. */
  readonly observation: V;
  readonly seat: SeatIndex;
  readonly legalActions?: readonly A[];
  readonly budget: { readonly timeMs: number; readonly maxNodes?: number };
  /** Makes behavior reproducible in tests. */
  readonly seed: number;
  readonly signal?: AbortSignalLike;
}

/** The part of `AbortSignal` the SDK needs (keeps the SDK free of DOM and Node typings). */
export interface AbortSignalLike {
  readonly aborted: boolean;
}

export interface GameAI<V, A> {
  chooseAction(request: AIRequest<V, A>): Promise<A>;
}

export interface GameAIFactory<V, A> {
  readonly difficulties: readonly Difficulty[];
  create(difficulty: Difficulty): GameAI<V, A>;
}

/** An AI factory whose type parameters are erased, for the AI worker registry. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameAIFactory = GameAIFactory<any, any>;

// ---------------------------------------------------------------------------------------------
// Replays
// ---------------------------------------------------------------------------------------------

export interface GameReplay {
  readonly format: 'patriki-replay';
  readonly formatVersion: 1;
  readonly gameId: GameId;
  readonly engineVersion: SemVer;
  readonly stateVersion: number;
  readonly sessionId: string;
  readonly mode: 'online' | 'lan' | 'offline';
  /** True only for server-authoritative online sessions. */
  readonly verified: boolean;
  readonly config: JsonValue;
  readonly players: readonly GamePlayer[];
  readonly seedCommitment?: string;
  readonly seed?: RngSeed;
  readonly startedAt: EpochMs;
  readonly actions: readonly RecordedAction[];
  readonly finalStateHash: string;
  readonly result: GameResult | null;
}

/** The SDK contract level implemented by this package. */
export const SDK_API_LEVEL = 1;

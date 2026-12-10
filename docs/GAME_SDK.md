# patriki Game SDK — Design Proposal

| | |
|---|---|
| **Status** | Phase 0 proposal. **No implementation yet.** Interfaces below are design proposals to be implemented and refined in Phase 1. |
| **Package** | `packages/game-sdk` (`@patriki/game-sdk`) |
| **Related** | [HYBRID_NETWORKING.md](HYBRID_NETWORKING.md), [ARCHITECTURE.md §7–8](ARCHITECTURE.md#7-monorepo-structure--evaluation-of-the-proposal), [TESTING_STRATEGY.md](TESTING_STRATEGY.md), [ADR-0003](adr/ADR-0003-shared-session-runtime-and-three-authorities.md), [ADR-0009](adr/ADR-0009-deterministic-cryptographic-randomness.md) |
| **Verification** | All TypeScript blocks in §4 compile together under TypeScript 6.0.3 with `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` (checked during the Phase 0 review in a scratch project; nothing is implemented) |

> **Labels:** **Verified** · **Recommended** · **Assumption** · **Open Question** · **Risk**.

---

## 1. Goals and non-goals

**Goals**

- One deterministic rules engine per game, used unchanged by the **server authority**, the **LAN host authority** and the **offline local authority**.
- Adding a game means adding a package under `games/<id>`, **without modifying core application code**.
- Hidden information is protected by construction: per-viewer projections and event visibility.
- Versioned engines, serializers and replays.
- AI plugs in as just another player controller and never sees more than a human in the same seat.

**Non-goals (for the SDK)**

- Networking, persistence, authentication and UI chrome. These belong to `net`, `apps/server` and `apps/web`.
- Physics or continuous simulation for arcade games. A `tick`-based extension will be designed when the first arcade game is scheduled (D-21).

## 2. Concept map and boundaries

```mermaid
flowchart LR
    subgraph sdk["@patriki/game-sdk (shared)"]
        contracts["Contracts: GameDefinition, GameRules, GameSerializer, GameAI, GameRenderer types"]
        runtime["Session runtime: GameSession (seq, clocks, idempotency, event filtering)"]
        rng["Deterministic RNG + commit-reveal helpers"]
        testkit["Conformance test kit"]
    end
    subgraph game["games/{game-id} (per game)"]
        engine["engine: rules + serializer + action schema"]
        ai["ai: GameAI factory"]
        renderer["renderer: React or Phaser"]
        i18n["i18n: fa/en strings"]
        manifest["manifest: GameMetadata + config schema"]
    end
    subgraph authorities["Authorities (outside the SDK)"]
        server["Server authority (apps/server)"]
        lanhost["LAN host authority (packages/net)"]
        local["Local authority (packages/net, offline)"]
    end
    engine --> contracts
    ai --> contracts
    renderer --> contracts
    server --> runtime
    lanhost --> runtime
    local --> runtime
    runtime --> engine
```

| Concept | Lives in SDK (shared) | Implemented per game |
|---|---|---|
| `GameDefinition` | Interface and registry types | The game's definition object |
| `GameMetadata` | Interface | Values (players, modes, tempo, …) |
| `GameConfig` | Schema contract (Standard Schema) | Concrete config type, defaults and presets |
| `GameRules` | Interface | `setup`, `validate`, `apply`, `view`, `status`, … |
| `GameState` | Constraints (JSON-safe, immutable) | Concrete state type |
| `GameAction` | Envelope, core actions (resign, draw) | Game-specific action union and schema |
| `GameEvent` | Base shape and visibility model | Game-specific event union |
| `GamePlayer` | Interface | — |
| `GameResult` | Interface and validation | Produced by `status()` |
| `GameSession` | **Runtime implementation** (seq, clocks, idempotency, filtering, snapshots) | — |
| `GameRenderer` | Props contract (`/react` subpath) | Components |
| `GameAI` | Interface + Web Worker host | Strategy implementations |
| `GameReplay` | Format, recorder and player | Optional replay policy |
| `GameSerializer` | Interface + canonical JSON and hash helpers | `serialize`/`deserialize`/migrations |

## 3. Package layout (proposal)

```text
packages/game-sdk/
  src/contracts/   GameDefinition, GameRules, GameMetadata, GameAI, GameSerializer, GameReplay types
  src/runtime/     createSession, restoreSession, clocks, idempotency window, event filtering
  src/rng/         seeded PRNG (pure functional), seed commitment helpers
  src/serial/      canonical JSON, state hashing
  src/ai/          (Phase 2) generic search helpers shared by several games
  src/testing/     conformance test kit (Vitest + fast-check helpers)
  src/react/       renderer props types (React as a type-only peer dependency)
```

Subpath exports: `@patriki/game-sdk`, `/runtime`, `/rng`, `/testing`, `/react`. The root entry has **zero runtime dependencies**. `@standard-schema/spec` is used for types only.

## 4. TypeScript interface proposals

> These are design proposals for review. Names may change during Phase 1, but the responsibilities and boundaries are binding.

### 4.1 Primitives

```ts
export type GameId = string;                       // kebab-case, e.g. "chess"
export type SemVer = `${number}.${number}.${number}`;
export type SeatIndex = number;                    // 0 .. players.max - 1
export type PlayerRef = string;                    // userId (online) | localProfileId (LAN/offline) | "ai:<seat>"
export type EpochMs = number;
export type Locale = 'fa' | 'en';
export type JsonValue =
  | null | boolean | number | string
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

/** Standard Schema v1 (implemented by zod 4). Type-only import from @standard-schema/spec. */
export type Schema<T> = import('@standard-schema/spec').StandardSchemaV1<unknown, T>;

/** 256-bit authority secret encoded as 64 hexadecimal characters (see §4.11 and §6). */
export type RngSeed = string;
```

### 4.2 GameMetadata and GameConfig

```ts
export interface GameMetadata {
  readonly id: GameId;
  readonly engineVersion: SemVer;          // see §8 for the compatibility policy
  readonly sdkApi: number;                 // game-sdk contract level the engine targets
  readonly nameKey: string;                // i18n keys, resolved by the app
  readonly descriptionKey: string;
  readonly rulesKey: string;
  readonly category: 'board' | 'card' | 'party' | 'word' | 'puzzle' | 'arcade';
  readonly players: { readonly min: number; readonly max: number };
  readonly teams?: { readonly count: number; readonly size: number };
  readonly tempo: 'turn-based' | 'simultaneous' | 'real-time';
  readonly supportsAsync: boolean;         // correspondence play is possible
  readonly supportsDrawOffer: boolean;
  readonly hiddenInformation: boolean;
  readonly randomness: 'none' | 'seeded';
  readonly modes: {
    readonly online: boolean;
    readonly lan: boolean;
    readonly offlineAI: boolean;
    readonly localMultiplayer: boolean;    // hot-seat or one-device party mode
  };
  readonly rankable: boolean;              // eligible for rated online queues
  readonly estimatedMinutes: { readonly min: number; readonly max: number };
  readonly rendererKind: 'react' | 'phaser';
  readonly replayPolicy: 'actions' | 'actions+keyframes' | 'none';
}

export interface GameConfigSpec<C> {
  readonly schema: Schema<C>;              // validated by every authority before setup
  readonly defaults: C;
  readonly presets?: Readonly<Record<string, Partial<C>>>; // e.g. chess "blitz-3+2"
}
```

### 4.3 GameDefinition (server-safe engine entry)

```ts
export interface GameDefinition<C, S, A, V, E extends GameEvent = GameEvent> {
  readonly metadata: GameMetadata;
  readonly config: GameConfigSpec<C>;
  readonly actionSchema: Schema<A>;        // game-specific actions only
  readonly rules: GameRules<C, S, A, V, E>;
  readonly serializer: GameSerializer<S>;
}
```

The client registry composes lazily loaded entrypoints:

```ts
export interface GameModule {
  readonly manifest: { metadata: GameMetadata; config: GameConfigSpec<unknown> }; // light
  loadEngine(): Promise<GameDefinition<unknown, unknown, unknown, unknown>>;
  loadAI?(): Promise<GameAIFactory<unknown, unknown>>;
  loadRenderer(): Promise<GameRendererModule<unknown, unknown>>;
  loadMessages(locale: Locale): Promise<Readonly<Record<string, string>>>;
}
```

### 4.4 GameRules

```ts
export interface GamePlayer {
  readonly seat: SeatIndex;
  readonly ref: PlayerRef;
  readonly kind: 'human' | 'ai';
  readonly displayName: string;            // display only; never used for rules
  readonly team?: number;
  readonly aiDifficulty?: Difficulty;
}

export type Viewer =
  | { readonly kind: 'seat'; readonly seat: SeatIndex }
  | { readonly kind: 'spectator' }
  | { readonly kind: 'authority' };        // full state; never sent to clients

export interface SetupContext<C> {
  readonly config: C;
  readonly players: readonly GamePlayer[];
  readonly seed: RngSeed;                  // supplied by the authority
  readonly now: EpochMs;                   // authority time
}

export interface RuleContext {
  readonly now: EpochMs;                   // engines never read wall-clock time
}

export type Validation =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: string; readonly params?: Readonly<Record<string, JsonValue>> };

export interface Transition<S, E> {
  readonly state: S;                       // new immutable state
  readonly events: readonly E[];           // describe what happened (for UI/animation/replay)
}

export interface GameRules<C, S, A, V, E extends GameEvent> {
  /** Deterministic for a given (config, players, seed). */
  setup(ctx: SetupContext<C>): Transition<S, E>;
  /** Seats whose input is currently awaited (turn order, simultaneous phases). */
  activeSeats(state: S): readonly SeatIndex[];
  /** Pure check; no state change. Must be total: never throws for schema-valid input. */
  validate(state: S, action: A, actor: SeatIndex, ctx: RuleContext): Validation;
  /** Pure transition; called only after validate() returned ok. */
  apply(state: S, action: A, actor: SeatIndex, ctx: RuleContext): Transition<S, E>;
  /** Hidden-information projection. MUST NOT leak other seats' secrets. */
  view(state: S, viewer: Viewer): V;
  status(state: S): GameStatus;
  /** Optional: used by AI, hints, UI highlighting and conformance tests. */
  legalActions?(state: S, actor: SeatIndex): readonly A[];
  /** Rule-level deadlines (e.g. Draw & Guess round end). Clocks are handled by the runtime. */
  nextDeadline?(state: S): { readonly at: EpochMs; readonly seat: SeatIndex | null } | null;
  onDeadline?(state: S, ctx: RuleContext): Transition<S, E>;
  /** Clock expiry for a seat (chess flag fall, turn timeout in party games). */
  onTimeout?(state: S, seat: SeatIndex, ctx: RuleContext): Transition<S, E>;
  /** A seat left permanently (after grace). Return a forfeit, skip or replacement transition. */
  onSeatVacated?(state: S, seat: SeatIndex, ctx: RuleContext): Transition<S, E>;
}
```

### 4.5 GameState, GameAction, GameEvent, GameResult

```ts
/**
 * GameState S (per game) MUST be:
 *  - plain JSON-compatible data (no classes, Map/Set, Date, functions, undefined holes)
 *  - treated as immutable (the runtime deep-freezes states in development and tests)
 *  - self-contained: includes the RNG state when randomness === 'seeded'
 */

/** Actions are a discriminated union on `type`, validated by the game's actionSchema. */
export interface GameActionBase { readonly type: string }

/** Core actions handled by the runtime for every game (when supported by metadata). */
export type CoreAction =
  | { readonly type: 'core.resign' }
  | { readonly type: 'core.offerDraw' }
  | { readonly type: 'core.respondDraw'; readonly accept: boolean };

export interface GameEvent {
  readonly type: string;                                   // e.g. 'dice.rolled', 'piece.moved'
  readonly visibility?: 'all' | { readonly seats: readonly SeatIndex[] }; // default 'all'
  readonly data?: JsonValue;
}

export type GameStatus =
  | { readonly phase: 'ongoing' }
  | { readonly phase: 'finished'; readonly result: GameResult };

export interface GameResult {
  readonly outcome: 'decisive' | 'draw' | 'aborted';
  readonly placements: readonly {
    readonly seat: SeatIndex;
    readonly rank: number;                 // 1 = best; tied seats share a rank
    readonly score?: number;
  }[];
  readonly reasonKey: string;              // e.g. 'chess.checkmate', 'core.resign', 'core.timeout'
  readonly stats?: Readonly<Record<string, JsonValue>>;
}
```

### 4.6 GameSession (runtime provided by the SDK)

```ts
export interface ActionEnvelope<A> {
  readonly sessionId: string;
  readonly actionId: string;               // client-generated ULID/UUIDv7; idempotency key
  readonly baseSeq: number;                // last seq the client had applied
  readonly action: A | CoreAction;
}

export interface SequencedEvents<E> {
  readonly seq: number;                    // strictly increasing per session, no gaps
  readonly at: EpochMs;
  readonly events: readonly E[];           // already filtered for the receiving viewer
}

export type SubmitOutcome<E> =
  | { readonly status: 'accepted'; readonly seq: number; readonly published: readonly SequencedEvents<E>[] }
  | { readonly status: 'duplicate'; readonly seq: number }       // same actionId seen before
  | { readonly status: 'rejected'; readonly code: string; readonly params?: Readonly<Record<string, JsonValue>> };

export type SessionStatus = 'waiting' | 'active' | 'paused' | 'finished' | 'aborted';

export interface ClockConfig { readonly baseMs: number; readonly incrementMs: number; readonly mode: 'realtime' | 'correspondence' }

export interface GameSession<C, S, A, V, E extends GameEvent> {
  readonly id: string;
  readonly definition: GameDefinition<C, S, A, V, E>;
  readonly seq: number;
  readonly status: SessionStatus;
  /** Validate → apply → record. The actor seat is derived by the authority from the connection. */
  submit(envelope: ActionEnvelope<A>, actor: SeatIndex, now: EpochMs): SubmitOutcome<E>;
  /** Advance clocks and rule deadlines. */
  tick(now: EpochMs): readonly SequencedEvents<E>[];
  seatDisconnected(seat: SeatIndex, now: EpochMs): void;  // starts grace timer
  seatReconnected(seat: SeatIndex, now: EpochMs): void;
  viewFor(viewer: Viewer): V;
  /** Missed events for resync, or 'snapshot' if outside the retained window. */
  eventsSince(viewer: Viewer, seq: number): readonly SequencedEvents<E>[] | 'snapshot';
  snapshot(): SessionSnapshot;
}

export interface SessionSnapshot {
  readonly sessionId: string;
  readonly gameId: GameId;
  readonly engineVersion: SemVer;
  readonly stateVersion: number;
  readonly config: JsonValue;
  readonly players: readonly GamePlayer[];
  readonly seq: number;
  readonly state: JsonValue;               // serializer output
  readonly stateHash: string;
  readonly clocks?: JsonValue;
  readonly status: SessionStatus;
  readonly recentActionIds: readonly string[];   // idempotency window survives restarts
}

export declare function createSession<C, S, A, V, E extends GameEvent>(input: {
  id: string;
  definition: GameDefinition<C, S, A, V, E>;
  config: unknown;                         // validated with definition.config.schema
  players: readonly GamePlayer[];
  seed: RngSeed;
  clock?: ClockConfig;
  now: EpochMs;
}): GameSession<C, S, A, V, E>;

export declare function restoreSession<C, S, A, V, E extends GameEvent>(
  definition: GameDefinition<C, S, A, V, E>,
  snapshot: SessionSnapshot,
): GameSession<C, S, A, V, E>;
```

Session lifecycle (identical under every authority):

```mermaid
stateDiagram-v2
    [*] --> waiting
    waiting --> active: all seats filled and start requested
    waiting --> aborted: lobby timeout or host cancels
    active --> paused: LAN host pauses or every human seat disconnected
    paused --> active: resume or reconnect within grace
    active --> finished: rules end, resignation, timeout or agreed draw
    active --> aborted: abandoned before the minimum number of moves
    paused --> aborted: grace expired with no human seat left
    finished --> [*]
    aborted --> [*]
```

### 4.7 GameSerializer

```ts
export interface GameSerializer<S> {
  readonly stateVersion: number;           // bump on any change to the serialized shape
  serialize(state: S): JsonValue;          // canonical, JSON-safe
  /** Must accept every older stateVersion still in use (migrations) or throw a typed error. */
  deserialize(json: JsonValue, fromVersion: number): S;
}

/** Provided by the SDK. */
export declare function canonicalJson(value: JsonValue): string;   // sorted keys, no whitespace
export declare function stateHash(value: JsonValue): string;       // fast 64-bit hash for desync checks
```

### 4.8 GameAI

```ts
export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';

export interface AIRequest<V, A> {
  readonly observation: V;                 // the AI seat's view — never the authority state
  readonly seat: SeatIndex;
  readonly legalActions?: readonly A[];    // supplied by the authority when rules.legalActions exists
  readonly budget: { readonly timeMs: number; readonly maxNodes?: number };
  readonly seed: number;                   // reproducible behavior in tests
  readonly signal: AbortSignal;            // cancelled on undo, resign or timeout
}

export interface GameAI<V, A> {
  chooseAction(request: AIRequest<V, A>): Promise<A>;
}

export interface GameAIFactory<V, A> {
  readonly difficulties: readonly Difficulty[];
  create(difficulty: Difficulty): GameAI<V, A>;
}
```

### 4.9 GameRenderer (`@patriki/game-sdk/react`, types only)

```ts
export interface GameRendererProps<V, A, E extends GameEvent = GameEvent> {
  readonly view: V;
  readonly seat: SeatIndex | null;         // null = spectator or replay viewer
  readonly players: readonly GamePlayer[];
  readonly canAct: boolean;
  readonly pendingActionId: string | null; // action sent, awaiting ack
  readonly recent: readonly SequencedEvents<E>[]; // for animations
  dispatch(action: A | CoreAction): void;
  readonly locale: Locale;
  readonly direction: 'rtl' | 'ltr';       // UI chrome direction; boards stay direction-neutral
  readonly theme: 'light' | 'dark';
  readonly reducedMotion: boolean;
  t(key: string, params?: Readonly<Record<string, unknown>>): string;
}

export type GameRendererModule<V, A> =
  | { readonly kind: 'react'; readonly Component: import('react').ComponentType<GameRendererProps<V, A>> }
  | { readonly kind: 'phaser'; readonly mount: (host: HTMLElement, props: GameRendererProps<V, A>) => { update(p: GameRendererProps<V, A>): void; destroy(): void } };
```

### 4.10 GameReplay

```ts
export interface GameReplay {
  readonly format: 'patriki-replay';
  readonly formatVersion: 1;
  readonly gameId: GameId;
  readonly engineVersion: SemVer;
  readonly stateVersion: number;
  readonly sessionId: string;
  readonly mode: 'online' | 'lan' | 'offline';
  readonly verified: boolean;              // true only for server-authoritative online sessions
  readonly config: JsonValue;
  readonly players: readonly { seat: SeatIndex; displayName: string; kind: 'human' | 'ai' }[];
  readonly seedCommitment?: string;        // published at session start (online)
  readonly seed?: string;                  // revealed after the session ends
  readonly actions: readonly { seq: number; seat: SeatIndex; at: EpochMs; action: JsonValue }[];
  readonly keyframes: readonly { seq: number; stateHash: string; state?: JsonValue }[];
  readonly result: GameResult;
}
```

### 4.11 Randomness (`@patriki/game-sdk/rng`)

```ts
/**
 * Deterministic, cryptographically strong random stream (ChaCha20 keystream, ADR-0009).
 * Lives inside the game state, is advanced purely, and MUST be excluded from every view.
 */
export interface RngState {
  readonly algorithm: 'chacha20';
  readonly key: string;     // 32-byte key derived from the RngSeed, base64url
  readonly counter: number; // number of 32-bit words consumed so far
}

/** Derives the stream key from the authority secret: key = SHA-256("patriki-rng" ‖ seed). */
export declare function rngFromSeed(seed: RngSeed): RngState;

/** Pure step: returns the next 32-bit unsigned value and the advanced state. */
export declare function nextUint32(rng: RngState): readonly [value: number, next: RngState];

/** Unbiased integer in [0, maxExclusive) using rejection sampling (e.g. a die: maxExclusive = 6). */
export declare function nextInt(rng: RngState, maxExclusive: number): readonly [value: number, next: RngState];

/** Commitment published when an online session starts: hex(SHA-256(sessionId ‖ seed)). */
export declare function seedCommitment(sessionId: string, seed: RngSeed): string;
```

The implementation uses `@noble/ciphers` (ChaCha20) and `@noble/hashes` (SHA-256), both MIT and synchronous. Engines therefore stay pure and do not need the asynchronous WebCrypto API.

## 5. Action validation pipeline

Every authority runs the same steps; steps 3–10 live in the shared runtime.

```mermaid
flowchart TD
    a["1. Transport limits: max frame size, rate limit (authority-specific)"] --> b["2. Envelope schema (packages/protocol, zod)"]
    b --> c["3. Actor resolution: connection identity to seat (never from payload)"]
    c --> d["4. Idempotency: actionId already accepted?"]
    d -->|"yes"| dup["Return duplicate with original seq"]
    d -->|"no"| e["5. Session status active, actor in activeSeats (or core action allowed)"]
    e --> f["6. Game action schema (definition.actionSchema)"]
    f --> g["7. rules.validate(state, action, seat, ctx)"]
    g -->|"rejected"| rej["Reject with stable code (no state change)"]
    g -->|"ok"| h["8. rules.apply gives new state and events"]
    h --> i["9. Persist (authority-specific) then commit seq + 1"]
    i --> j["10. Filter events per viewer and publish"]
```

- **Stale intents:** `baseSeq` is informational by default. Rules decide validity against the current state. A game may set strict mode (reject if `baseSeq < seq`) for simultaneous-choice phases.
- **Rejections never change state or seq.** Rejection codes are namespaced (`core.not_your_turn`, `chess.illegal_move`) and localized on the client.
- **Optimistic UI:** clients may *preview* an intent (highlight a move) but never advance confirmed state before the authority's event arrives. This means there is no client-side prediction rollback in turn-based games.

## 6. Determinism and randomness

1. Engines are **pure functions** of `(state, action, actor, ctx)`:
   - no I/O, timers, global mutable state or locale-dependent operations;
   - no `Date.now()`, `Math.random()` or `crypto` (enforced by lint rules on `games/*/src/engine/**`).
2. Integer arithmetic is preferred; floating-point results must not affect control flow unless rounded deterministically.
3. Iteration order must be explicit (arrays; never rely on object-key order for logic).
4. **Outcome-affecting randomness** (dice, shuffles, word choices) uses the deterministic **ChaCha20** stream of §4.11 ([ADR-0009](adr/ADR-0009-deterministic-cryptographic-randomness.md)):
   - the stream state lives **inside the game state** and advances purely: `nextInt(rng, 6) → [die, nextRng]`;
   - the authority supplies the seed in `setup`;
   - a non-cryptographic PRNG such as `sfc32` is **not** acceptable here, because observed outputs could in principle reveal its state and let a player predict future dice;
   - non-cryptographic PRNGs remain allowed for AI search noise and test-data generation.
5. **Fair randomness online (Recommended):**
   - the server generates a 256-bit seed with a CSPRNG and publishes `seedCommitment = SHA-256(sessionId ‖ seed)` when the session starts;
   - dice are revealed only through events;
   - the seed is revealed when the session ends, so anyone can replay and verify every roll.

   The seed and the RNG state are never sent to clients during play; `view()` must exclude them, and the conformance **leak test** enforces it. Offline and LAN use locally generated seeds (trusted host).
6. **Desync detection:** authorities attach `stateHash` to keyframes. Conformance tests replay action logs and compare hashes.

## 7. Serialization

- States serialize to canonical JSON (sorted keys). Snapshot size is reviewed per game: chess ≈ 0.2 KB, backgammon ≈ 0.3 KB; for Draw & Guess the stroke data dominates and is kept outside the state ([GAME_CATALOG.md](GAME_CATALOG.md)).
- `stateVersion` increments on any serialized-shape change. `deserialize` migrates older versions still referenced by active sessions or stored snapshots.
- Snapshots are validated after deserialization: schema check plus `stateHash` recomputation. Corrupt or tampered local snapshots are discarded, never "repaired".

## 8. Versioning policy

| Version | Scope | Rule |
|---|---|---|
| `engineVersion` MAJOR | Any change that can alter the outcome of applying the same action sequence, or that breaks the serialized state | Active sessions finish on the previous major (server keeps it loaded until drained) or are migrated explicitly. LAN peers and online clients must match the major |
| `engineVersion` MINOR | Backward-compatible additions (new optional config with defaults, new events ignored by old renderers) | Mixed minors allowed |
| `engineVersion` PATCH | Fixes without observable rule or state changes | — |
| `stateVersion` | Serialized state shape | Migrations in `deserialize` |
| `sdkApi` | game-sdk contract level | The app refuses to load games requiring a newer `sdkApi` |
| `protocolVersion` | Wire envelope ([HYBRID_NETWORKING.md](HYBRID_NETWORKING.md)) | Negotiated at handshake; the server announces `minClientVersion` |

The online catalog publishes the engine version per game. A client with a different major shows "Update required" for that game only. The LAN host advertises `gameId@engineMajor` in its discovery record.

## 9. AI integration

- **AI is a player controller.** The authority asks the AI for an action when an AI seat is active, then submits it through the **same** `submit()` path as humans. AI actions are therefore validated, logged and replayable.
- **Fairness:** the AI receives its seat's **observation** (`view`), never the authority state. For hidden-information games it must reason over sampled possibilities (determinization or Monte Carlo), as PlotaGame's Spades AI does.
- **Where it runs:**
  - offline and LAN: a Web Worker through the SDK worker host (`runAIInWorker`), with time budget and `AbortSignal`;
  - online bot seats (future): Node `worker_threads` on the server.
- **Difficulty model (Recommended, concept from PlotaGame):** search depth, time budget, root score noise and blunder probability, all driven by a seed. Each game defines its four levels and documents them.
- **Licensing:** no GPL engines (Stockfish, GNU Backgammon) in the MVP ([LICENSE_AUDIT.md](LICENSE_AUDIT.md)).

## 10. Hidden information

- `view(state, {kind: 'seat', seat})` returns only what that seat may know. `view(state, {kind: 'spectator'})` returns public information only; spectators never see hands or the secret word.
- Event `visibility` restricts events to seats (for example, a drawn card goes only to the drawer, and other seats receive a redacted event).
- Live spectating of hidden-information games may use a configurable delay (future).
- The conformance kit includes a **leak test**: the game supplies `secretsOf(state, seat)`, and the test asserts that no secret of seat *j* appears in any view or event delivered to seat *i ≠ j*.

## 11. Replays

- **Recorder:** the runtime appends every accepted action with `seq`, `seat` and `at`, plus keyframes per `replayPolicy` (for example every 20 actions and at the end).
- **Online replays** are `verified: true` and served by the `history` module after the session ends, when the seed is also revealed. **LAN and offline replays** are stored locally and marked `verified: false`.
- **Playback** re-applies actions with the matching engine major. If the engine major differs, the player falls back to keyframes (reduced fidelity) and shows a notice.
- **Privacy:** Draw & Guess replays (drawings and chat) are not stored by default ([DATABASE_SCHEMA.md §5](DATABASE_SCHEMA.md#5-data-retention)).

## 12. Time, clocks and timeouts

- **The runtime owns clocks:**
  - `realtime` mode uses a base plus increment per seat;
  - `correspondence` mode uses a per-move deadline in hours or days (future async play).
- **Rules own rule-level deadlines** (`nextDeadline`/`onDeadline`), such as a Draw & Guess round timer.
- **The authority calls `tick(now)`** at the earliest pending deadline: a server scheduler online, `setTimeout` on the LAN host or offline.
- **Disconnect grace:**
  - `seatDisconnected` starts a grace timer (default 60 s for real-time play, configurable per game and queue);
  - when it expires, the runtime calls `onSeatVacated`, which forfeits in 1v1 or skips/replaces in party games.

## 13. Adding a new game (no core changes)

1. `pnpm gen game <id>` scaffolds `games/<id>` from a template. The generator is a Phase 1 tooling task.
2. Implement `engine` (rules, serializer, action and config schemas) and pass the **conformance kit** (§14).
3. Optionally implement `ai` and pass the AI checks.
4. Implement `renderer` (React/SVG/Canvas) using `@patriki/ui` primitives and logical layout.
5. Add `i18n/fa.json` and `i18n/en.json`. The CI key check enforces parity.
6. Set `"patriki": { "game": true }` in `package.json`. The registry generator (`tools/gen-registry`) discovers games and writes `apps/web/src/games/registry.generated.ts` and `apps/server/src/modules/sessions/registry.generated.ts`.
7. Online exposure is controlled by a `Game` catalog row (feature flag) plus `minClientVersion`.

No edits to `apps/*` source code, `net` or `protocol` are required.

## 14. Conformance test kit (`@patriki/game-sdk/testing`)

| Check | Description |
|---|---|
| Determinism | Same seed and action log produce identical `stateHash` sequences across two runs |
| Purity | Inputs are deep-frozen; `apply` must not mutate them or throw |
| Serializer round-trip | `deserialize(serialize(s))` deep-equals `s` for generated states (fast-check) |
| Validate/apply consistency | Every `legalActions` element validates ok and applies without throwing; random malformed actions are rejected |
| Random playouts | N seeded random games terminate with a valid `GameResult` (placements cover all seats) |
| Leak test | No cross-seat secrets in views or events (hands, the Draw & Guess word); the RNG seed and stream state never appear in any view or event |
| Golden logs | Hand-verified action logs (e.g. chess perft positions, scholar's mate, backgammon bear-off) yield expected states and results |
| AI contract | Returns a legal action within budget; deterministic for a fixed seed; respects `AbortSignal` |

## Phase 1 implementation status

The SDK in `packages/game-sdk` implements these contracts with the following recorded differences ([DECISION_LOG.md](phase-1/DECISION_LOG.md)):

- **Registry:** `tools/gen-registry` discovers games by `"patriki": { "game": true }` and writes three files: the UI registry (`GameModule`: metadata eagerly; engine, renderer and strings lazily), an AI registry imported only by the AI Web Worker, and the server registry (P1-15). A game's strings load with both locales at once.
- **Entry-point names** checked by the generated code: `definition` (package root), `metadata` (`./manifest`), `renderer` (`./renderer`), `messages` (`./i18n`) and `aiFactory` (`./ai`).
- **Session messages carry `activeSeats`**, so an app can show whose turn it is without game-specific code (P1-14); `DIFFICULTIES` lists the four standard AI levels.
- **AI failures** in offline games are reported as `ai.failed` and a seeded legal move is played instead (P1-16); the connect-four AI honors both the node and the time budget (P1-17).

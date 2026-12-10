import { SerializationError, SessionSetupError } from './errors.js';
import { deepFreeze, stateHash as hashJson } from './json.js';
import { assertSeed } from './rng.js';
import { validateSchema } from './schema.js';
import type {
  EpochMs,
  GameDefinition,
  GameEvent,
  GamePlayer,
  GameResult,
  JsonValue,
  RecordedAction,
  RngSeed,
  SeatIndex,
  SequencedEvents,
  SessionSnapshot,
  SessionStatus,
  SubmitOutcome,
  Viewer,
} from './types.js';

/** Events emitted by the runtime itself, in addition to the game's own events. */
export type CoreEvent = { readonly type: 'core.resigned'; readonly data: { readonly seat: SeatIndex } };
export type SessionEvent<E extends GameEvent> = E | CoreEvent;

export interface SessionOptions {
  /** Event batches kept for resync (HYBRID_NETWORKING.md §3.1). Default 256. */
  readonly retainedBatches?: number;
  /** Action ids remembered for duplicate detection. Default 256. */
  readonly idempotencyWindow?: number;
  /** Deep-freeze every state so accidental mutation throws. Default true. */
  readonly freezeStates?: boolean;
}

export interface CreateSessionInput<C, S, A, V, E extends GameEvent> {
  readonly id: string;
  readonly definition: GameDefinition<C, S, A, V, E>;
  /** Untrusted; validated with `definition.config.schema`. */
  readonly config: unknown;
  readonly players: readonly GamePlayer[];
  readonly seed: RngSeed;
  readonly now: EpochMs;
  readonly options?: SessionOptions;
}

/**
 * One game from setup to result, owned by exactly one authority (server, LAN host or device).
 * The actor seat passed to {@link GameSession.submit} is always derived by the authority from the
 * connection, never taken from the message.
 */
export interface GameSession<C, S, A, V, E extends GameEvent> {
  readonly id: string;
  readonly definition: GameDefinition<C, S, A, V, E>;
  readonly config: C;
  readonly players: readonly GamePlayer[];
  readonly seq: number;
  readonly status: SessionStatus;
  readonly result: GameResult | null;
  /** Full authority state. Never send it to a client; use {@link GameSession.viewFor}. */
  readonly state: S;
  readonly actionLog: readonly RecordedAction[];
  submit(envelope: unknown, actor: SeatIndex, now: EpochMs): SubmitOutcome<SessionEvent<E>>;
  activeSeats(): readonly SeatIndex[];
  legalActions(seat: SeatIndex): readonly A[];
  viewFor(viewer: Viewer): V;
  filterBatch(batch: SequencedEvents<SessionEvent<E>>, viewer: Viewer): SequencedEvents<SessionEvent<E>>;
  /** Missed batches for a resync, or `'snapshot'` when `seq` is outside the retained window. */
  eventsSince(viewer: Viewer, seq: number): readonly SequencedEvents<SessionEvent<E>>[] | 'snapshot';
  stateHash(): string;
  snapshot(): SessionSnapshot;
}

const ACTION_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

export function createSession<C, S, A, V, E extends GameEvent>(
  input: CreateSessionInput<C, S, A, V, E>,
): GameSession<C, S, A, V, E> {
  const { definition } = input;
  assertSeed(input.seed);
  const config = validateConfig(definition, input.config);
  const players = validatePlayers(definition, input.players);
  const setup = definition.rules.setup({ config, players, seed: input.seed, now: input.now });
  return new Session(input.id, definition, config, players, setup.state, 0, null, [], input.options ?? {});
}

export function restoreSession<C, S, A, V, E extends GameEvent>(
  definition: GameDefinition<C, S, A, V, E>,
  snapshot: SessionSnapshot,
  options: SessionOptions = {},
): GameSession<C, S, A, V, E> {
  if (snapshot.gameId !== definition.metadata.id) {
    throw new SerializationError(`Snapshot is for ${snapshot.gameId}, not ${definition.metadata.id}`);
  }
  if (major(snapshot.engineVersion) !== major(definition.metadata.engineVersion)) {
    throw new SerializationError(
      `Snapshot engine ${snapshot.engineVersion} is incompatible with ${definition.metadata.engineVersion}`,
    );
  }
  const config = validateConfig(definition, snapshot.config);
  const players = validatePlayers(definition, snapshot.players);
  const state = definition.serializer.deserialize(snapshot.state, snapshot.stateVersion);
  if (hashJson(definition.serializer.serialize(state)) !== snapshot.stateHash) {
    throw new SerializationError('Snapshot state hash does not match its state');
  }
  const session = new Session(
    snapshot.sessionId,
    definition,
    config,
    players,
    state,
    snapshot.seq,
    snapshot.result,
    snapshot.recentActionIds,
    options,
  );
  if (snapshot.status !== 'active') session.forceStatus(snapshot.status, snapshot.result);
  return session;
}

function major(version: string): string {
  return version.split('.')[0] ?? version;
}

function validateConfig<C>(
  definition: GameDefinition<C, unknown, unknown, unknown, GameEvent>,
  raw: unknown,
): C {
  const result = validateSchema(definition.config.schema, raw);
  if (!result.ok) {
    throw new SessionSetupError('session.invalid-config', `Invalid game config: ${result.issues.join('; ')}`);
  }
  return result.value;
}

function validatePlayers(
  definition: GameDefinition<unknown, unknown, unknown, unknown, GameEvent>,
  players: readonly GamePlayer[],
): readonly GamePlayer[] {
  const { min, max } = definition.metadata.players;
  if (players.length < min || players.length > max) {
    throw new SessionSetupError(
      'session.invalid-players',
      `${definition.metadata.id} needs ${min}–${max} players`,
    );
  }
  players.forEach((player, index) => {
    if (player.seat !== index) {
      throw new SessionSetupError('session.invalid-players', 'Seats must be numbered 0..n-1 in order');
    }
  });
  return players;
}

class Session<C, S, A, V, E extends GameEvent> implements GameSession<C, S, A, V, E> {
  #state: S;
  #seq: number;
  #status: SessionStatus = 'active';
  #result: GameResult | null;
  readonly #recentActions = new Map<string, number>();
  readonly #batches: SequencedEvents<SessionEvent<E>>[] = [];
  readonly #log: RecordedAction[] = [];
  readonly #retained: number;
  readonly #window: number;
  readonly #freeze: boolean;

  constructor(
    readonly id: string,
    readonly definition: GameDefinition<C, S, A, V, E>,
    readonly config: C,
    readonly players: readonly GamePlayer[],
    state: S,
    seq: number,
    result: GameResult | null,
    recentActionIds: SessionSnapshot['recentActionIds'],
    options: SessionOptions,
  ) {
    this.#retained = options.retainedBatches ?? 256;
    this.#window = options.idempotencyWindow ?? 256;
    this.#freeze = options.freezeStates ?? true;
    this.#state = this.#freeze ? deepFreeze(state) : state;
    this.#seq = seq;
    this.#result = result;
    for (const [actionId, actionSeq] of recentActionIds) this.#remember(actionId, actionSeq);
    this.#refreshStatus();
  }

  get seq(): number {
    return this.#seq;
  }
  get status(): SessionStatus {
    return this.#status;
  }
  get result(): GameResult | null {
    return this.#result;
  }
  get state(): S {
    return this.#state;
  }
  get actionLog(): readonly RecordedAction[] {
    return this.#log;
  }

  /** Used by `restoreSession` for sessions that already ended. */
  forceStatus(status: SessionStatus, result: GameResult | null): void {
    this.#status = status;
    this.#result = result;
  }

  activeSeats(): readonly SeatIndex[] {
    return this.#status === 'active' ? this.definition.rules.activeSeats(this.#state) : [];
  }

  legalActions(seat: SeatIndex): readonly A[] {
    if (this.#status !== 'active' || !this.definition.rules.legalActions) return [];
    return this.definition.rules.legalActions(this.#state, seat);
  }

  submit(envelope: unknown, actor: SeatIndex, now: EpochMs): SubmitOutcome<SessionEvent<E>> {
    const parsed = this.#parseEnvelope(envelope);
    if ('code' in parsed) return { status: 'rejected', code: parsed.code };
    const { actionId, baseSeq, action } = parsed;

    const previous = this.#recentActions.get(actionId);
    if (previous !== undefined) return { status: 'duplicate', seq: previous };
    if (this.#status !== 'active') return { status: 'rejected', code: 'session.not-active' };
    if (!Number.isInteger(actor) || actor < 0 || actor >= this.players.length) {
      return { status: 'rejected', code: 'session.not-seated' };
    }
    if (baseSeq > this.#seq) return { status: 'rejected', code: 'session.seq-ahead' };

    if (isResign(action)) return this.#resign(actionId, actor, now);

    const checked = validateSchema(this.definition.actionSchema, action);
    if (!checked.ok)
      return { status: 'rejected', code: 'action.invalid', params: { issues: [...checked.issues] } };
    if (!this.definition.rules.activeSeats(this.#state).includes(actor)) {
      return { status: 'rejected', code: 'turn.not-yours' };
    }
    const ctx = { now };
    const validation = this.definition.rules.validate(this.#state, checked.value, actor, ctx);
    if (!validation.ok) {
      return validation.params
        ? { status: 'rejected', code: validation.code, params: validation.params }
        : { status: 'rejected', code: validation.code };
    }
    const transition = this.definition.rules.apply(this.#state, checked.value, actor, ctx);
    this.#state = this.#freeze ? deepFreeze(transition.state) : transition.state;
    const batch = this.#record(actionId, actor, now, toJson(checked.value), transition.events);
    this.#refreshStatus();
    return { status: 'accepted', seq: batch.seq, batch };
  }

  viewFor(viewer: Viewer): V {
    return this.definition.rules.view(this.#state, viewer);
  }

  filterBatch(batch: SequencedEvents<SessionEvent<E>>, viewer: Viewer): SequencedEvents<SessionEvent<E>> {
    return { ...batch, events: batch.events.filter((event) => isVisible(event, viewer)) };
  }

  eventsSince(viewer: Viewer, seq: number): readonly SequencedEvents<SessionEvent<E>>[] | 'snapshot' {
    if (!Number.isInteger(seq) || seq < 0 || seq > this.#seq) return 'snapshot';
    if (seq === this.#seq) return [];
    const oldest = this.#batches[0];
    if (!oldest || oldest.seq > seq + 1) return 'snapshot';
    return this.#batches.filter((batch) => batch.seq > seq).map((batch) => this.filterBatch(batch, viewer));
  }

  stateHash(): string {
    return hashJson(this.definition.serializer.serialize(this.#state));
  }

  snapshot(): SessionSnapshot {
    const { metadata, serializer } = this.definition;
    const serialized = serializer.serialize(this.#state);
    return {
      sessionId: this.id,
      gameId: metadata.id,
      engineVersion: metadata.engineVersion,
      stateVersion: serializer.stateVersion,
      config: toJson(this.config),
      players: this.players,
      seq: this.#seq,
      state: serialized,
      stateHash: hashJson(serialized),
      status: this.#status,
      result: this.#result,
      recentActionIds: [...this.#recentActions.entries()],
    };
  }

  #resign(actionId: string, actor: SeatIndex, now: EpochMs): SubmitOutcome<SessionEvent<E>> {
    if (this.players.length !== 2) return { status: 'rejected', code: 'core.unsupported' };
    const winner = actor === 0 ? 1 : 0;
    const batch = this.#record(actionId, actor, now, { type: 'core.resign' }, [
      { type: 'core.resigned', data: { seat: actor } },
    ]);
    this.#status = 'finished';
    this.#result = {
      outcome: 'decisive',
      placements: [
        { seat: winner, rank: 1 },
        { seat: actor, rank: 2 },
      ].sort((a, b) => a.seat - b.seat),
      reasonKey: 'core.resign',
    };
    return { status: 'accepted', seq: batch.seq, batch };
  }

  #record(
    actionId: string,
    seat: SeatIndex,
    at: EpochMs,
    action: JsonValue,
    events: readonly SessionEvent<E>[],
  ): SequencedEvents<SessionEvent<E>> {
    this.#seq += 1;
    const batch: SequencedEvents<SessionEvent<E>> = { seq: this.#seq, at, events };
    this.#batches.push(batch);
    if (this.#batches.length > this.#retained) this.#batches.shift();
    this.#log.push({ seq: this.#seq, seat, at, actionId, action });
    this.#remember(actionId, this.#seq);
    return batch;
  }

  #remember(actionId: string, seq: number): void {
    this.#recentActions.set(actionId, seq);
    while (this.#recentActions.size > this.#window) {
      const oldest = this.#recentActions.keys().next();
      if (oldest.done) break;
      this.#recentActions.delete(oldest.value);
    }
  }

  #refreshStatus(): void {
    if (this.#status !== 'active') return;
    const status = this.definition.rules.status(this.#state);
    if (status.phase === 'finished') {
      this.#status = 'finished';
      this.#result = status.result;
    }
  }

  #parseEnvelope(
    envelope: unknown,
  ): { actionId: string; baseSeq: number; action: unknown } | { code: string } {
    if (typeof envelope !== 'object' || envelope === null) return { code: 'envelope.invalid' };
    const record = envelope as Record<string, unknown>;
    if (record['sessionId'] !== this.id) return { code: 'envelope.wrong-session' };
    const actionId = record['actionId'];
    if (typeof actionId !== 'string' || !ACTION_ID_PATTERN.test(actionId))
      return { code: 'envelope.invalid-action-id' };
    const baseSeq = record['baseSeq'];
    if (typeof baseSeq !== 'number' || !Number.isInteger(baseSeq) || baseSeq < 0)
      return { code: 'envelope.invalid-seq' };
    const action = record['action'];
    if (typeof action !== 'object' || action === null) return { code: 'envelope.invalid-action' };
    return { actionId, baseSeq, action };
  }
}

function isResign(action: unknown): boolean {
  return (action as { type?: unknown }).type === 'core.resign';
}

function isVisible(event: GameEvent, viewer: Viewer): boolean {
  if (event.visibility === undefined || event.visibility === 'all' || viewer.kind === 'authority')
    return true;
  return viewer.kind === 'seat' && event.visibility.seats.includes(viewer.seat);
}

/** Validated actions and configs are plain JSON data by contract (GAME_SDK.md §4.5). */
function toJson(value: unknown): JsonValue {
  return value as JsonValue;
}

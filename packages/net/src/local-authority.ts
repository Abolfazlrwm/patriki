/**
 * Offline authority (HYBRID_NETWORKING.md §4): the device itself runs the session. Local human
 * seats share one UI connection (pass-and-play); AI seats are played through an injected runner,
 * normally a Web Worker. AI moves are validated by the session like any other action.
 */
import {
  createSession,
  randomId,
  randomSeed,
  type Difficulty,
  type GameDefinition,
  type GameEvent,
  type GamePlayer,
  type RngSeed,
  type SeatIndex,
} from '@patriki/game-sdk';
import {
  ERROR_CODES,
  validateClientMessage,
  type ClientMessage,
  type ServerMessage,
} from '@patriki/protocol';
import { SessionHost, type Delivery } from './authority/session-host.js';
import { deliverLater, systemScheduler, type Scheduler } from './scheduler.js';
import { Listeners, type ClientTransport } from './transport.js';

export interface AIRunner<V, A> {
  choose(request: {
    readonly seat: SeatIndex;
    readonly view: V;
    readonly difficulty: Difficulty;
    readonly seed: number;
  }): Promise<A>;
}

export interface LocalAuthorityOptions<C, S, A, V, E extends GameEvent> {
  readonly definition: GameDefinition<C, S, A, V, E>;
  readonly players: readonly GamePlayer[];
  readonly config?: unknown;
  readonly seed?: RngSeed;
  readonly sessionId?: string;
  readonly ai?: AIRunner<V, A>;
  readonly scheduler?: Scheduler;
  /** Pause before each AI move so it does not appear instantly. Default 0. */
  readonly aiDelayMs?: number;
  /** Called when the AI crashed or proposed an illegal move (a legal fallback move is played). */
  readonly onAIFailure?: (error: unknown) => void;
}

const UI_CONNECTION = 'local-ui';

export class LocalAuthority<C, S, A, V, E extends GameEvent> {
  readonly host: SessionHost<C, S, A, V, E>;
  readonly #options: LocalAuthorityOptions<C, S, A, V, E>;
  readonly #scheduler: Scheduler;
  readonly #humanSeats: readonly SeatIndex[];
  /** Message listeners per connection: the shared UI connection and any per-seat connections. */
  readonly #outbox = new Map<string, Listeners<ServerMessage>>();
  readonly #closed = new Listeners<string>();
  #aiTask: Promise<void> | null = null;
  #disposed = false;

  constructor(options: LocalAuthorityOptions<C, S, A, V, E>) {
    this.#options = options;
    this.#scheduler = options.scheduler ?? systemScheduler;
    this.#humanSeats = options.players
      .filter((player) => player.kind === 'human')
      .map((player) => player.seat);
    if (options.players.some((player) => player.kind === 'ai') && !options.ai) {
      throw new Error('An AI runner is required when a seat is played by the AI');
    }
    const session = createSession({
      id: options.sessionId ?? randomId(),
      definition: options.definition,
      config: options.config ?? options.definition.config.defaults,
      players: options.players,
      seed: options.seed ?? randomSeed(),
      now: this.#scheduler.now(),
    });
    this.host = new SessionHost(session, { mode: 'offline', verified: false });
  }

  get sessionId(): string {
    return this.host.session.id;
  }

  /** The device UI's connection. Messages travel asynchronously, like a network hop. */
  connect(): ClientTransport {
    return this.#transport(UI_CONNECTION, null);
  }

  /**
   * A connection that sees exactly what `seat` may see (hidden-information pass-and-play: own
   * ships, own tiles, own secret). It may act only while that seat is active. The UI shows one
   * seat's connection at a time behind a hand-over screen.
   */
  connectSeat(seat: SeatIndex): ClientTransport {
    if (!this.#humanSeats.includes(seat)) throw new Error(`Seat ${seat} is not a local human seat`);
    return this.#transport(`local-seat-${seat}`, seat);
  }

  /**
   * Closing the shared UI connection ends the local game. Closing a seat connection only detaches
   * that seat's view (for example when the hand-over screen replaces it); the owner of the
   * authority calls {@link dispose} when the game is left.
   */
  #transport(connectionId: string, seat: SeatIndex | null): ClientTransport {
    const listeners = new Listeners<ServerMessage>();
    this.#outbox.set(connectionId, listeners);
    return {
      send: (message) => {
        deliverLater(() => {
          this.#receive(message, connectionId, seat);
        });
      },
      onMessage: (handler) => listeners.add(handler),
      onClose: (handler) => this.#closed.add(handler),
      close: () => {
        if (seat === null) {
          this.dispose();
          return;
        }
        if (this.#outbox.get(connectionId) !== listeners) return;
        this.#outbox.delete(connectionId);
        listeners.clear();
        this.#deliver(this.host.leave(connectionId));
      },
    };
  }

  /** Resolves once no AI move is in progress (used by tests and replays). */
  async idle(): Promise<void> {
    while (this.#aiTask) await this.#aiTask;
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#closed.emit('disposed');
    for (const listeners of this.#outbox.values()) listeners.clear();
    this.#outbox.clear();
  }

  #receive(raw: ClientMessage, connectionId: string, ownSeat: SeatIndex | null): void {
    if (this.#disposed) return;
    const checked = validateClientMessage(raw);
    if (!checked.ok) {
      this.#deliver([{ connectionId, message: { t: 'error', d: { code: checked.code, retryable: false } } }]);
      return;
    }
    const message = checked.message;
    const now = this.#scheduler.now();
    switch (message.t) {
      case 'session.join': {
        const onlyHuman = this.#humanSeats.length === 1 ? this.#humanSeats[0] : undefined;
        const seat = ownSeat ?? onlyHuman;
        const viewer = seat === undefined ? { kind: 'spectator' as const } : { kind: 'seat' as const, seat };
        this.#deliver(this.host.join({ connectionId, viewer }));
        this.#maybePlayAI();
        return;
      }
      case 'session.action': {
        const active = this.host.session.activeSeats();
        const actor =
          ownSeat === null
            ? active.find((seat) => this.#humanSeats.includes(seat))
            : active.includes(ownSeat)
              ? ownSeat
              : undefined;
        if (actor === undefined) {
          this.#deliver([
            {
              connectionId,
              message: { t: 'session.reject', d: { actionId: message.d.actionId, code: 'turn.not-yours' } },
            },
          ]);
          return;
        }
        this.#deliver(this.host.submitForSeat(actor, message.d, now, connectionId));
        this.#maybePlayAI();
        return;
      }
      case 'session.resync':
        this.#deliver(this.host.handleResync(connectionId, message.d.lastSeq));
        return;
      case 'hello':
      case 'ping':
        return;
    }
  }

  #maybePlayAI(): void {
    if (this.#aiTask || this.#disposed) return;
    const { session } = this.host;
    const seat = session.activeSeats().find((candidate) => !this.#humanSeats.includes(candidate));
    const player = seat === undefined ? undefined : session.players[seat];
    const ai = this.#options.ai;
    if (seat === undefined || !player || !ai) return;
    this.#aiTask = this.#playAI(ai, seat, player.aiDifficulty ?? 'medium')
      .then(
        () => true,
        (error: unknown) => {
          // No legal move could be played for the AI: stop instead of retrying forever.
          this.#options.onAIFailure?.(error);
          this.#broadcast({ t: 'error', d: { code: ERROR_CODES.internal, retryable: false } });
          return false;
        },
      )
      .then((keepPlaying) => {
        this.#aiTask = null;
        if (keepPlaying) this.#maybePlayAI();
      });
  }

  async #playAI(ai: AIRunner<V, A>, seat: SeatIndex, difficulty: Difficulty): Promise<void> {
    const { session } = this.host;
    const delay = this.#options.aiDelayMs ?? 0;
    if (delay > 0) await new Promise<void>((resolve) => this.#scheduler.setTimeout(resolve, delay));
    if (this.#disposed || session.status !== 'active') return;
    const seed = (Math.imul(session.seq + 1, 2654435761) ^ seat) >>> 0;
    let proposal: A | undefined;
    let failure: unknown = null;
    try {
      proposal = await ai.choose({ seat, view: session.viewFor({ kind: 'seat', seat }), difficulty, seed });
    } catch (error) {
      failure = error;
    }
    if (this.#disposed || session.status !== 'active') return;
    if (proposal !== undefined && this.#submitAI(seat, proposal)) return;

    // The AI crashed or proposed a move the rules rejected. Never let the game stall: report the
    // failure to the UI and play a seeded legal move instead (when the game lists legal actions).
    this.#options.onAIFailure?.(failure ?? new Error('The AI proposed an action that the rules rejected'));
    this.#broadcast({ t: 'error', d: { code: ERROR_CODES.aiFailed, retryable: false } });
    const legal = session.legalActions(seat);
    const fallback = legal[seed % Math.max(1, legal.length)];
    if (fallback === undefined || !this.#submitAI(seat, fallback)) {
      throw new Error('The AI failed and no legal fallback action is available');
    }
  }

  /** Submits an AI action; returns false when the rules rejected it. */
  #submitAI(seat: SeatIndex, action: A): boolean {
    const { session } = this.host;
    // Game actions are objects with a string `type` (GAME_SDK.md §4.5); the session validates the rest.
    const payload = action as { type: string };
    const seqBefore = session.seq;
    const envelope = { sessionId: session.id, actionId: randomId(), baseSeq: seqBefore, action: payload };
    const deliveries = this.host.submitForSeat(seat, envelope, this.#scheduler.now());
    if (session.seq !== seqBefore + 1) return false;
    this.#deliver(deliveries);
    return true;
  }

  #deliver(deliveries: readonly Delivery[]): void {
    for (const delivery of deliveries) {
      const listeners = this.#outbox.get(delivery.connectionId);
      if (!listeners) continue;
      deliverLater(() => {
        listeners.emit(delivery.message);
      });
    }
  }

  #broadcast(message: ServerMessage): void {
    this.#deliver([...this.#outbox.keys()].map((connectionId) => ({ connectionId, message })));
  }
}

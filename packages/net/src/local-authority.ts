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
import { validateClientMessage, type ClientMessage, type ServerMessage } from '@patriki/protocol';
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
}

const UI_CONNECTION = 'local-ui';

export class LocalAuthority<C, S, A, V, E extends GameEvent> {
  readonly host: SessionHost<C, S, A, V, E>;
  readonly #options: LocalAuthorityOptions<C, S, A, V, E>;
  readonly #scheduler: Scheduler;
  readonly #humanSeats: readonly SeatIndex[];
  readonly #toClient = new Listeners<ServerMessage>();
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
    return {
      send: (message) => {
        deliverLater(() => {
          this.#receive(message);
        });
      },
      onMessage: (handler) => this.#toClient.add(handler),
      onClose: (handler) => this.#closed.add(handler),
      close: () => {
        this.dispose();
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
    this.#toClient.clear();
  }

  #receive(raw: ClientMessage): void {
    if (this.#disposed) return;
    const checked = validateClientMessage(raw);
    if (!checked.ok) {
      this.#deliver([
        { connectionId: UI_CONNECTION, message: { t: 'error', d: { code: checked.code, retryable: false } } },
      ]);
      return;
    }
    const message = checked.message;
    const now = this.#scheduler.now();
    switch (message.t) {
      case 'session.join': {
        const viewer =
          this.#humanSeats.length === 1 && this.#humanSeats[0] !== undefined
            ? { kind: 'seat' as const, seat: this.#humanSeats[0] }
            : { kind: 'spectator' as const };
        this.#deliver(this.host.join({ connectionId: UI_CONNECTION, viewer }));
        this.#maybePlayAI();
        return;
      }
      case 'session.action': {
        const actor = this.host.session.activeSeats().find((seat) => this.#humanSeats.includes(seat));
        if (actor === undefined) {
          this.#deliver([
            {
              connectionId: UI_CONNECTION,
              message: { t: 'session.reject', d: { actionId: message.d.actionId, code: 'turn.not-yours' } },
            },
          ]);
          return;
        }
        this.#deliver(this.host.submitForSeat(actor, message.d, now, UI_CONNECTION));
        this.#maybePlayAI();
        return;
      }
      case 'session.resync':
        this.#deliver(this.host.handleResync(UI_CONNECTION, message.d.lastSeq));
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
    this.#aiTask = this.#playAI(ai, seat, player.aiDifficulty ?? 'medium').finally(() => {
      this.#aiTask = null;
      this.#maybePlayAI();
    });
  }

  async #playAI(ai: AIRunner<V, A>, seat: SeatIndex, difficulty: Difficulty): Promise<void> {
    const { session } = this.host;
    const delay = this.#options.aiDelayMs ?? 0;
    if (delay > 0) await new Promise<void>((resolve) => this.#scheduler.setTimeout(resolve, delay));
    if (this.#disposed || session.status !== 'active') return;
    const seed = (Math.imul(session.seq + 1, 2654435761) ^ seat) >>> 0;
    const action = await ai.choose({ seat, view: session.viewFor({ kind: 'seat', seat }), difficulty, seed });
    if (this.#disposed) return;
    // Game actions are objects with a string `type` (GAME_SDK.md §4.5); the session validates the rest.
    const payload = action as { type: string };
    const seqBefore = session.seq;
    const envelope = { sessionId: session.id, actionId: randomId(), baseSeq: seqBefore, action: payload };
    const deliveries = this.host.submitForSeat(seat, envelope, this.#scheduler.now());
    if (session.seq !== seqBefore + 1) throw new Error('The AI proposed an action that the rules rejected');
    this.#deliver(deliveries);
  }

  #deliver(deliveries: readonly Delivery[]): void {
    for (const delivery of deliveries) {
      if (delivery.connectionId !== UI_CONNECTION) continue;
      deliverLater(() => {
        this.#toClient.emit(delivery.message);
      });
    }
  }
}

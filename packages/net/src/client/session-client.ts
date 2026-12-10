/**
 * Client-side session state (HYBRID_NETWORKING.md §3, ordering and delivery rules): applies event
 * batches strictly in order, drops duplicates, asks for a resync on gaps and retries
 * unacknowledged actions with the same actionId. The client never decides game outcomes; it
 * only displays the views and results sent by the authority.
 */
import { randomId } from '@patriki/game-sdk';
import { TIMING, type PlayerInfo, type ResultMessage, type ServerMessage } from '@patriki/protocol';
import { systemScheduler, type Scheduler } from '../scheduler.js';
import { Listeners, type ClientTransport, type Unsubscribe } from '../transport.js';

export interface EventBatch {
  readonly seq: number;
  readonly at: number;
  readonly events: readonly ({ readonly type: string } & Readonly<Record<string, unknown>>)[];
}

export interface SessionClientState<V> {
  readonly phase: 'joining' | 'joined' | 'closed';
  readonly sessionId: string;
  readonly seq: number;
  readonly view: V | null;
  readonly players: readonly PlayerInfo[];
  readonly yourSeat: number | null;
  readonly status: 'active' | 'finished' | 'aborted';
  /** Seats the authority is waiting for; empty when the game is over. */
  readonly activeSeats: readonly number[];
  readonly result: ResultMessage | null;
  readonly verified: boolean;
  readonly pendingActionId: string | null;
  readonly lastRejection: { readonly actionId: string; readonly code: string } | null;
  readonly lastError: string | null;
  /** Most recent batches (for animations and announcements), newest last. */
  readonly recent: readonly EventBatch[];
  readonly disconnectedSeats: readonly number[];
}

export interface SessionClientOptions {
  readonly scheduler?: Scheduler;
  readonly newActionId?: () => string;
  readonly ackTimeoutMs?: number;
  readonly ackRetries?: number;
}

type GameAction = { readonly type: string } & Readonly<Record<string, unknown>>;

export class SessionClient<V> {
  #state: SessionClientState<V>;
  readonly #listeners = new Listeners<SessionClientState<V>>();
  readonly #scheduler: Scheduler;
  readonly #newActionId: () => string;
  readonly #ackTimeoutMs: number;
  readonly #ackRetries: number;
  readonly #unsubscribe: Unsubscribe[] = [];
  #pending: {
    actionId: string;
    action: GameAction;
    baseSeq: number;
    attempts: number;
    timer: unknown;
  } | null = null;

  constructor(
    private readonly transport: ClientTransport,
    sessionId: string,
    options: SessionClientOptions = {},
  ) {
    this.#scheduler = options.scheduler ?? systemScheduler;
    this.#newActionId = options.newActionId ?? randomId;
    this.#ackTimeoutMs = options.ackTimeoutMs ?? TIMING.ackTimeoutMs;
    this.#ackRetries = options.ackRetries ?? TIMING.ackRetries;
    this.#state = {
      phase: 'joining',
      sessionId,
      seq: 0,
      view: null,
      players: [],
      yourSeat: null,
      status: 'active',
      activeSeats: [],
      result: null,
      verified: false,
      pendingActionId: null,
      lastRejection: null,
      lastError: null,
      recent: [],
      disconnectedSeats: [],
    };
    this.#unsubscribe.push(
      transport.onMessage((message) => {
        this.#receive(message);
      }),
      transport.onClose((reason) => {
        this.#update({ phase: 'closed', lastError: reason });
      }),
    );
  }

  get state(): SessionClientState<V> {
    return this.#state;
  }

  subscribe(listener: (state: SessionClientState<V>) => void): Unsubscribe {
    return this.#listeners.add(listener);
  }

  join(): void {
    this.transport.send({
      t: 'session.join',
      d: { sessionId: this.#state.sessionId, lastSeq: this.#state.seq },
    });
  }

  /** Sends an action; returns its id, or null when another action is still awaiting its ack. */
  dispatch(action: GameAction): string | null {
    if (this.#pending || this.#state.status !== 'active') return null;
    const actionId = this.#newActionId();
    this.#pending = { actionId, action, baseSeq: this.#state.seq, attempts: 0, timer: undefined };
    this.#update({ pendingActionId: actionId, lastRejection: null });
    this.#sendPending();
    return actionId;
  }

  close(): void {
    this.#clearPending();
    for (const unsubscribe of this.#unsubscribe) unsubscribe();
    this.transport.close();
    this.#update({ phase: 'closed' });
    this.#listeners.clear();
  }

  #sendPending(): void {
    const pending = this.#pending;
    if (!pending) return;
    pending.attempts += 1;
    this.transport.send({
      t: 'session.action',
      d: {
        sessionId: this.#state.sessionId,
        actionId: pending.actionId,
        baseSeq: pending.baseSeq,
        action: pending.action,
      },
    });
    pending.timer = this.#scheduler.setTimeout(() => {
      if (this.#pending?.actionId !== pending.actionId) return;
      if (pending.attempts > this.#ackRetries) {
        this.#clearPending();
        this.#update({
          pendingActionId: null,
          lastRejection: { actionId: pending.actionId, code: 'client.ack-timeout' },
        });
        return;
      }
      this.#sendPending();
    }, this.#ackTimeoutMs);
  }

  #clearPending(): void {
    if (this.#pending) this.#scheduler.clearTimeout(this.#pending.timer);
    this.#pending = null;
  }

  #receive(message: ServerMessage): void {
    switch (message.t) {
      case 'session.snapshot': {
        const d = message.d;
        if (d.sessionId !== this.#state.sessionId) return;
        this.#update({
          phase: 'joined',
          seq: d.seq,
          view: d.view as V,
          players: d.players,
          yourSeat: d.yourSeat,
          status: d.status,
          activeSeats: d.activeSeats,
          result: d.result,
        });
        return;
      }
      case 'session.events': {
        const d = message.d;
        if (d.sessionId !== this.#state.sessionId) return;
        let seq = this.#state.seq;
        const applied: EventBatch[] = [];
        for (const batch of d.batches) {
          if (batch.seq <= seq) continue;
          if (batch.seq > seq + 1) {
            this.transport.send({
              t: 'session.resync',
              d: { sessionId: this.#state.sessionId, lastSeq: seq },
            });
            break;
          }
          seq = batch.seq;
          applied.push(batch);
        }
        if (applied.length === 0) return;
        const last = d.batches.at(-1);
        // The attached view describes the state after the last batch; only use it if we reached it.
        const reachedLast = last !== undefined && last.seq === seq;
        const view = reachedLast ? (d.view as V) : this.#state.view;
        const activeSeats = reachedLast ? d.activeSeats : this.#state.activeSeats;
        this.#update({ seq, view, activeSeats, recent: [...this.#state.recent, ...applied].slice(-8) });
        return;
      }
      case 'session.ack':
        if (this.#pending?.actionId === message.d.actionId) {
          this.#clearPending();
          this.#update({ pendingActionId: null });
        }
        return;
      case 'session.reject':
        if (this.#pending?.actionId === message.d.actionId) {
          this.#clearPending();
          this.#update({
            pendingActionId: null,
            lastRejection: { actionId: message.d.actionId, code: message.d.code },
          });
        }
        return;
      case 'session.ended':
        if (message.d.sessionId !== this.#state.sessionId) return;
        this.#clearPending();
        this.#update({
          status: 'finished',
          activeSeats: [],
          result: message.d.result,
          verified: message.d.verified,
          pendingActionId: null,
        });
        return;
      case 'session.presence': {
        const seats = new Set(this.#state.disconnectedSeats);
        if (message.d.status === 'connected') seats.delete(message.d.seat);
        else seats.add(message.d.seat);
        this.#update({ disconnectedSeats: [...seats].sort((a, b) => a - b) });
        return;
      }
      case 'error':
        this.#update({ lastError: message.d.code });
        return;
      case 'welcome':
      case 'pong':
        return;
    }
  }

  #update(patch: Partial<SessionClientState<V>>): void {
    this.#state = { ...this.#state, ...patch };
    this.#listeners.emit(this.#state);
  }
}

/**
 * The online authority: one in-memory SessionHost per active session (the same core that the LAN
 * host and the offline device use), with all work for a session serialized. An accepted action is
 * committed to PostgreSQL before anyone is told about it; if the write fails, the in-memory state
 * is discarded and rebuilt from the database so memory never runs ahead of durable storage.
 */
import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { restoreSession, type GameSession, type RngSeed } from '@patriki/game-sdk';
import { SessionHost, type Delivery } from '@patriki/net/authority';
import { ERROR_CODES, type ActionEnvelopeMessage } from '@patriki/protocol';
import { GamesService } from './games.service.js';
import { SessionStore, type Checkpoint } from './session-store.js';

// Sessions of different games live side by side, so their type parameters are erased here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySession = GameSession<any, any, any, any, any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyHost = SessionHost<any, any, any, any, any>;

interface HostedSession {
  host: AnyHost;
  readonly seed: RngSeed;
  readonly startedAt: Date;
  queue: Promise<unknown>;
}

export class SessionUnavailableError extends Error {
  override readonly name = 'SessionUnavailableError';
}

const errorTo = (connectionId: string, code: string, retryable: boolean): Delivery => ({
  connectionId,
  message: { t: 'error', d: { code, retryable } },
});

@Injectable()
export class AuthorityService {
  readonly #logger = new Logger('Authority');
  readonly #sessions = new Map<string, HostedSession>();
  readonly #loading = new Map<string, Promise<HostedSession | null>>();

  constructor(
    private readonly store: SessionStore,
    private readonly games: GamesService,
  ) {}

  /** Number of sessions currently held in memory (for tests and diagnostics). */
  get loadedSessions(): number {
    return this.#sessions.size;
  }

  async join(sessionId: string, connectionId: string, userId: string): Promise<Delivery[]> {
    // Membership is checked in the database before anything is loaded into memory.
    const seat = await this.store.seatOf(sessionId, userId);
    if (seat === null) return [errorTo(connectionId, ERROR_CODES.notMember, false)];
    const result = await this.#run(sessionId, (hosted) =>
      Promise.resolve(hosted.host.join({ connectionId, viewer: { kind: 'seat', seat } })),
    );
    return result ?? [errorTo(connectionId, ERROR_CODES.sessionNotFound, false)];
  }

  /**
   * Where deliveries produced outside a socket message go (for example a forfeit requested over
   * HTTP when a player leaves the room). Set by the gateway; deliveries are dropped until then.
   */
  #sink: (deliveries: readonly Delivery[]) => void = () => undefined;

  setDeliverySink(sink: (deliveries: readonly Delivery[]) => void): void {
    this.#sink = sink;
  }

  async action(
    sessionId: string,
    connectionId: string,
    envelope: ActionEnvelopeMessage,
    now: number,
  ): Promise<Delivery[]> {
    const result = await this.#run(sessionId, async (hosted) => {
      const seqBefore = hosted.host.session.seq;
      const deliveries = hosted.host.handleAction(connectionId, envelope, now);
      return this.#commit(hosted, seqBefore, deliveries, connectionId);
    });
    return result ?? [errorTo(connectionId, ERROR_CODES.notMember, false)];
  }

  /**
   * The player in `seat` left the room during the game: the authority resigns for them (the same
   * core action a player can send), stores it and tells the connected players. Returns whether the
   * game ended because of it. Sessions whose rules do not support resigning are left untouched.
   */
  async forfeit(sessionId: string, seat: number, now: number): Promise<boolean> {
    const result = await this.#run(sessionId, async (hosted) => {
      const { session } = hosted.host;
      if (session.status !== 'active') return false;
      const seqBefore = session.seq;
      const envelope = {
        sessionId,
        actionId: randomUUID(),
        baseSeq: seqBefore,
        action: { type: 'core.resign' },
      };
      const deliveries = await this.#commit(
        hosted,
        seqBefore,
        hosted.host.submitForSeat(seat, envelope, now),
      );
      this.#sink(deliveries);
      if (hosted.host.members.length === 0) this.#sessions.delete(sessionId);
      return session.seq > seqBefore;
    });
    return result ?? false;
  }

  /** Persists the action just accepted (if any) before its deliveries are released. */
  async #commit(
    hosted: HostedSession,
    seqBefore: number,
    deliveries: Delivery[],
    replyTo?: string,
  ): Promise<Delivery[]> {
    const { session } = hosted.host;
    if (session.seq === seqBefore) return deliveries; // rejected or duplicate: nothing new to store
    const recorded = session.actionLog.at(-1);
    try {
      if (!recorded || recorded.seq !== seqBefore + 1)
        throw new Error('Action log out of step with the session');
      await this.store.appendAction(session.id, recorded);
      const checkpoint = this.#checkpoint(hosted);
      if (session.status !== 'active') await this.store.finish(session, checkpoint, hosted.startedAt);
      await this.store.cacheSnapshot(checkpoint);
      return deliveries;
    } catch (error) {
      this.#logger.error(
        `Could not persist seq ${seqBefore + 1} of ${session.id}; rebuilding from the database`,
        error instanceof Error ? error.stack : String(error),
      );
      const rebuilt = await this.#rebuild(hosted, session.id);
      return replyTo === undefined ? rebuilt : [errorTo(replyTo, ERROR_CODES.internal, true), ...rebuilt];
    }
  }

  async resync(sessionId: string, connectionId: string, lastSeq: number): Promise<Delivery[]> {
    const result = await this.#run(sessionId, (hosted) =>
      Promise.resolve(hosted.host.handleResync(connectionId, lastSeq)),
    );
    return result ?? [errorTo(connectionId, ERROR_CODES.notMember, false)];
  }

  /** A connection left. Sessions without connections are unloaded; they reload on the next join. */
  async leave(sessionId: string, connectionId: string): Promise<Delivery[]> {
    if (!this.#sessions.has(sessionId)) return [];
    const result = await this.#run(sessionId, (hosted) => {
      const deliveries = hosted.host.leave(connectionId);
      if (hosted.host.members.length === 0) this.#sessions.delete(sessionId);
      return Promise.resolve(deliveries);
    });
    return result ?? [];
  }

  /** Runs `task` after every earlier task of the same session; null when the session does not exist. */
  async #run<T>(sessionId: string, task: (hosted: HostedSession) => Promise<T>): Promise<T | null> {
    const hosted = await this.#get(sessionId);
    if (!hosted) return null;
    const run = hosted.queue.then(() => task(hosted));
    hosted.queue = run.catch(() => undefined);
    return run;
  }

  async #get(sessionId: string): Promise<HostedSession | null> {
    const loaded = this.#sessions.get(sessionId);
    if (loaded) return loaded;
    let loading = this.#loading.get(sessionId);
    if (!loading) {
      loading = this.#load(sessionId).finally(() => this.#loading.delete(sessionId));
      this.#loading.set(sessionId, loading);
    }
    return loading;
  }

  /** Restores from the Redis snapshot when it is current, otherwise from the PostgreSQL checkpoint and log. */
  async #load(sessionId: string): Promise<HostedSession | null> {
    const stored = await this.store.load(sessionId);
    if (!stored) return null;
    const definition = this.games.definition(stored.gameId);
    if (!definition) throw new SessionUnavailableError(`No engine registered for ${stored.gameId}`);
    const cached = stored.status === 'active' ? await this.store.cachedSnapshot(sessionId) : null;
    const base: Checkpoint = cached && cached.snapshot.seq === stored.lastSeq ? cached : stored.checkpoint;
    const session: AnySession = restoreSession(definition, base.snapshot);
    for (const action of stored.actionsAfterCheckpoint) {
      if (action.seq <= session.seq) continue;
      const envelope = {
        sessionId,
        actionId: action.actionId,
        baseSeq: action.seq - 1,
        action: action.action,
      };
      const outcome = session.submit(envelope, action.seat, action.at);
      if (outcome.status !== 'accepted' || outcome.seq !== action.seq) {
        throw new SessionUnavailableError(`Stored action ${action.seq} of ${sessionId} does not replay`);
      }
    }
    if (session.seq !== stored.lastSeq)
      throw new SessionUnavailableError(`Session ${sessionId} replayed to the wrong seq`);
    const startedAt = await this.store.startedAt(sessionId);
    const hosted: HostedSession = {
      host: new SessionHost(session, { mode: 'online', verified: true }),
      seed: base.seed,
      startedAt,
      queue: Promise.resolve(),
    };
    // A crash between the last action and its result leaves a finished game without a result row.
    if (session.status !== 'active' && stored.status === 'active') {
      await this.store.finish(session, this.#checkpoint(hosted), startedAt);
    }
    this.#sessions.set(sessionId, hosted);
    return hosted;
  }

  /** Replaces a session whose memory got ahead of the database, keeping its connections. */
  async #rebuild(hosted: HostedSession, sessionId: string): Promise<Delivery[]> {
    this.#sessions.delete(sessionId);
    const members = hosted.host.members;
    try {
      const fresh = await this.#load(sessionId);
      if (!fresh) return [];
      hosted.host = fresh.host;
      this.#sessions.set(sessionId, hosted);
      return members.flatMap((member) => fresh.host.join(member));
    } catch (error) {
      this.#logger.error(
        `Could not reload ${sessionId}`,
        error instanceof Error ? error.stack : String(error),
      );
      return members.map((member) => errorTo(member.connectionId, ERROR_CODES.internal, true));
    }
  }

  #checkpoint(hosted: HostedSession): Checkpoint {
    return { snapshot: hosted.host.session.snapshot(), seed: hosted.seed };
  }
}

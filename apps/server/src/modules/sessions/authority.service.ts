/**
 * The online authority: one in-memory SessionHost per active session (the same core that the LAN
 * host and the offline device use), with all work for a session serialized. An accepted action is
 * committed to PostgreSQL before anyone is told about it; if the write fails, the in-memory state
 * is discarded and rebuilt from the database so memory never runs ahead of durable storage.
 */
import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type OnModuleInit, type OnModuleDestroy } from '@nestjs/common';
import { restoreSession, type GameSession, type RngSeed } from '@patriki/game-sdk';
import { SessionHost, type Delivery } from '@patriki/net/authority';
import { ERROR_CODES, type ActionEnvelopeMessage } from '@patriki/protocol';
import { GamesService } from './games.service.js';
import { SessionFanout } from './session-fanout.js';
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
export class AuthorityService implements OnModuleInit, OnModuleDestroy {
  private clock?: ReturnType<typeof setInterval>;
  private sweep: Promise<void> | null = null;

  onModuleInit() {
    this.fanout.listen((event) => this.reconcile(event.sessionId, event.seq, event.terminal));
    this.clock = setInterval(() => {
      if (!this.sweep) {
        this.sweep = this.resolveTimeouts()
          .catch(() => this.#logger.error('Timeout sweep failed'))
          .finally(() => {
            this.sweep = null;
          });
      }
    }, 15_000);
    this.clock.unref();
  }
  async onModuleDestroy() {
    clearInterval(this.clock);
    await this.sweep;
  }

  async heartbeat(userId: string, sessions: string[]) {
    await this.store.heartbeat(userId, sessions);
    for (const row of await this.store.versions(sessions)) {
      await this.reconcile(row.id, row.lastSeq, row.status !== 'active');
    }
  }
  private async reconcile(id: string, seq: number, terminal: boolean) {
    // Do not load a session just because another node hosts it.
    const hosted = this.#sessions.get(id);
    if (!hosted) return;
    const run = hosted.queue.then(async () => {
      if (this.#sessions.get(id) !== hosted) return;
      const local = hosted.host.session;
      if (local.seq < seq || (terminal && local.status === 'active')) {
        this.#sink(await this.#rebuild(hosted, id));
      }
    });
    hosted.queue = run.catch(() => undefined);
    await run;
  }

  async resolveTimeouts() {
    const now = new Date();
    for (const row of await this.store.dueSessions(now)) {
      const claim = await this.store.claimTimeout(row.id, now);
      if (!claim) continue;
      if (claim.seat >= 0) {
        await this.forfeit(row.id, claim.seat, now.getTime(), true);
        continue;
      }
      await this.#run(row.id, async (hosted) => {
        if (hosted.host.session.seq !== claim.seq) this.#sink(await this.#rebuild(hosted, row.id));
        const session = hosted.host.session;
        if (session.status !== 'active' || session.seq !== claim.seq) return;
        const result = {
          outcome: 'aborted' as const,
          placements: session.players.map((p) => ({ seat: p.seat, rank: 1 })),
          reasonKey: 'core.abandoned',
        };
        const snapshot = { ...session.snapshot(), result, status: 'aborted' as const };
        const ended = restoreSession(session.definition, snapshot);
        await this.store.finish(ended, { seed: hosted.seed, snapshot }, hosted.startedAt);
        await this.fanout.announce(row.id, ended.seq, true);
        this.#sink(await this.#rebuild(hosted, row.id));
        if (!hosted.host.members.length) this.#sessions.delete(row.id);
      });
    }
  }

  readonly #logger = new Logger('Authority');
  readonly #sessions = new Map<string, HostedSession>();
  readonly #loading = new Map<string, Promise<HostedSession | null>>();

  constructor(
    private readonly store: SessionStore,
    private readonly games: GamesService,
    private readonly fanout: SessionFanout,
  ) {}

  /** Number of sessions currently held in memory (for tests and diagnostics). */
  get loadedSessions(): number {
    return this.#sessions.size;
  }

  async spectatorView(sessionId: string) {
    return this.#run(sessionId, async (hosted) => {
      const session = hosted.host.session;
      if (session.definition.metadata.id !== 'connect-four' || session.status !== 'active') return null;
      const view: unknown = session.viewFor({ kind: 'spectator' });
      const result = {
        view,
        seq: session.seq,
        players: session.players.map((p) => ({ seat: p.seat, displayName: p.displayName })),
      };
      if (!hosted.host.members.length) this.#sessions.delete(sessionId);
      return result;
    });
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
  async forfeit(sessionId: string, seat: number, now: number, timedOut = false): Promise<boolean> {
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
        undefined,
        timedOut ? seat : null,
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
    timeoutSeat: number | null = null,
  ): Promise<Delivery[]> {
    const { session } = hosted.host;
    if (session.seq === seqBefore) return deliveries; // rejected or duplicate: nothing new to store
    const recorded = session.actionLog.at(-1);
    try {
      if (!recorded || recorded.seq !== seqBefore + 1)
        throw new Error('Action log out of step with the session');
      await this.store.appendAction(session.id, recorded, timeoutSeat);
      const checkpoint = this.#checkpoint(hosted);
      if (session.status !== 'active') await this.store.finish(session, checkpoint, hosted.startedAt);
      await this.store.cacheSnapshot(checkpoint);
      await this.fanout.announce(session.id, session.seq, session.status !== 'active');
      return deliveries;
    } catch {
      this.#logger.error('Action persistence failed; rebuilding the authoritative view');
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
  async #load(sessionId: string, cache = true): Promise<HostedSession | null> {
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
    if (cache) this.#sessions.set(sessionId, hosted);
    return hosted;
  }

  /** Replaces a session whose memory got ahead of the database, keeping its connections. */
  async #rebuild(hosted: HostedSession, sessionId: string): Promise<Delivery[]> {
    // Keep this queue in the map while reloading. Concurrent requests must not create another host.
    const members = hosted.host.members;
    try {
      const fresh = await this.#load(sessionId, false);
      if (!fresh) return [];
      hosted.host = fresh.host;
      this.#sessions.set(sessionId, hosted);
      return members.flatMap((member) => fresh.host.join(member));
    } catch {
      this.#logger.error('Authoritative session reload failed');
      return members.map((member) => errorTo(member.connectionId, ERROR_CODES.internal, true));
    }
  }

  #checkpoint(hosted: HostedSession): Checkpoint {
    return { snapshot: hosted.host.session.snapshot(), seed: hosted.seed };
  }
}

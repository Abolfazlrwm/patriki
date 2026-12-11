/**
 * Persistence for online sessions. PostgreSQL is the source of truth: every accepted action is
 * committed before it is acknowledged, with (session_id, seq) as the ordering guarantee and
 * (session_id, action_id) as the idempotency guarantee. Redis only caches the latest snapshot.
 */
import { Injectable, Logger } from '@nestjs/common';
import type {
  GameSession,
  GameResult,
  JsonValue,
  RecordedAction,
  RngSeed,
  SessionSnapshot,
} from '@patriki/game-sdk';
import { PrismaService } from '../../database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { GLICKO2_DEFAULT, updateGlicko2 } from '../leaderboards/glicko2.js';
import { RedisService } from '../../redis/redis.service.js';

/** Server-only checkpoint: the session snapshot plus the secret seed, revealed after the end (ADR-0009). */
export interface Checkpoint {
  readonly snapshot: SessionSnapshot;
  readonly seed: RngSeed;
}

export interface StoredSession {
  readonly id: string;
  readonly gameId: string;
  readonly status: 'waiting' | 'active' | 'paused' | 'finished' | 'aborted';
  readonly lastSeq: number;
  readonly checkpoint: Checkpoint;
  readonly actionsAfterCheckpoint: readonly RecordedAction[];
  readonly players: readonly { readonly seat: number; readonly userId: string | null }[];
}

// A session game type is erased here: the store only moves JSON values around.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySession = GameSession<any, any, any, any, any>;

const SNAPSHOT_TTL_SECONDS = 24 * 60 * 60;
/** Waits for a pooled connection and bounds the transaction (Prisma's defaults are 2 s and 5 s). */
export const TRANSACTION_OPTIONS = { maxWait: 5_000, timeout: 10_000 } as const;
const snapshotKey = (sessionId: string) => `patriki:session:${sessionId}:snapshot`;

export class SessionConflictError extends Error {
  override readonly name = 'SessionConflictError';
}

const asJson = (value: unknown): Prisma.InputJsonValue => value as Prisma.InputJsonValue;

@Injectable()
export class SessionStore {
  readonly #logger = new Logger('SessionStore');

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /**
   * Appends one accepted action in a single statement: `last_seq` advances only from `seq - 1`, and
   * the action row is inserted only if that update happened. Two writers for the same turn (for
   * example two server instances) cannot both succeed, and no gap can appear. No interactive
   * transaction is used, so no pooled connection is held while application code runs (SP-07).
   */
  async appendAction(
    sessionId: string,
    action: RecordedAction,
    timeoutSeat: number | null = null,
  ): Promise<void> {
    const payload = action.action as { readonly type?: unknown };
    const type = typeof payload.type === 'string' ? payload.type.slice(0, 64) : 'unknown';
    const inserted = await this.prisma.$queryRaw<{ seq: number }[]>`
      WITH advanced AS (
        UPDATE game_sessions
           SET last_seq = ${action.seq}, updated_at = now()
         WHERE id = ${sessionId}::uuid AND last_seq = ${action.seq - 1} AND status = 'active'
           AND timeout_seat IS NOT DISTINCT FROM ${timeoutSeat}::smallint
        RETURNING id
      )
      INSERT INTO game_actions (session_id, seq, action_id, seat, type, payload, at)
      SELECT id, ${action.seq}, ${action.actionId}, ${action.seat}, ${type}, ${JSON.stringify(action.action)}::jsonb, ${BigInt(action.at)}
        FROM advanced
      RETURNING seq`;
    if (inserted.length !== 1)
      throw new SessionConflictError(`Session ${sessionId} is not at seq ${action.seq - 1}`);
  }

  /**
   * Records the verified result and closes the session in one transaction. The match_results
   * primary key makes this idempotent. Ratings change only for eligible, server-created queue matches in this transaction.
   */
  async finish(session: AnySession, checkpoint: Checkpoint, startedAt: Date): Promise<void> {
    const result: GameResult | null = session.result;
    const outcome = result?.outcome ?? 'aborted';
    const endedAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM game_sessions WHERE id = ${session.id}::uuid FOR UPDATE`;
      const existing = await tx.matchResult.findUnique({
        where: { sessionId: session.id },
        select: { sessionId: true },
      });
      if (existing) return;
      const match = await tx.gameSession.findUniqueOrThrow({
        where: { id: session.id },
        select: {
          gameId: true,
          rated: true,
          source: true,
          players: { select: { seat: true, userId: true }, orderBy: { seat: 'asc' } },
        },
      });
      // The in-memory log is only a tail after checkpoint recovery. Use durable actions and
      // the authoritative sequence for statistics and anti-farming eligibility.
      const candidate =
        match.rated &&
        match.gameId === 'connect-four' &&
        match.source === 'matchmaking' &&
        outcome !== 'aborted' &&
        match.players.length === 2 &&
        match.players.every((p) => p.userId);
      const played = candidate
        ? await tx.gameAction.groupBy({
            by: ['seat'],
            where: { sessionId: session.id, type: 'drop' },
          })
        : [];
      const rated = candidate && played.length === 2;
      await tx.matchResult.create({
        data: {
          sessionId: session.id,
          outcome,
          placements: asJson(result?.placements ?? []),
          reasonKey: result?.reasonKey ?? 'core.aborted',
          rated,
          durationMs: Math.max(0, endedAt.getTime() - startedAt.getTime()),
          moveCount: session.seq,
        },
      });
      for (const placement of result?.placements ?? []) {
        await tx.gamePlayer.update({
          where: { sessionId_seat: { sessionId: session.id, seat: placement.seat } },
          data: {
            rank: placement.rank,
            outcome:
              outcome === 'draw'
                ? 'draw'
                : outcome === 'aborted'
                  ? 'aborted'
                  : placement.rank === 1
                    ? 'win'
                    : 'loss',
          },
        });
      }
      if (rated && result) {
        const [one, two] = match.players;
        if (!one?.userId || !two?.userId) throw new Error('Rated match without two players');
        await tx.$queryRaw`SELECT id FROM users WHERE id IN (${one.userId}::uuid,${two.userId}::uuid) ORDER BY id FOR UPDATE`;
        const prior = await tx.rating.findMany({
          where: { pool: match.gameId, userId: { in: [one.userId, two.userId] } },
        });
        const before = (id: string) => prior.find((r) => r.userId === id) ?? GLICKO2_DEFAULT;
        for (const player of [one, two]) {
          const id = player.userId;
          if (!id) throw new Error('Missing rated participant');
          const rank = result.placements.find((p) => p.seat === player.seat)?.rank;
          if (!rank) throw new Error('Missing server placement');
          const b = before(id);
          const after = updateGlicko2(b, [
            {
              opponent: before(id === one.userId ? two.userId : one.userId),
              score: outcome === 'draw' ? 0.5 : rank === 1 ? 1 : 0,
            },
          ]);
          const key = { userId: id, pool: match.gameId };
          await tx.rating.upsert({
            where: { userId_pool: key },
            create: { ...key, ...after, gamesPlayed: 1, lastRatedAt: endedAt },
            update: { ...after, gamesPlayed: { increment: 1 }, lastRatedAt: endedAt },
          });
          await tx.ratingHistory.create({
            data: {
              ...key,
              sessionId: session.id,
              ratingBefore: b.rating,
              ratingAfter: after.rating,
              rdBefore: b.rd,
              rdAfter: after.rd,
              volBefore: b.volatility,
              volAfter: after.volatility,
            },
          });
        }
      }
      await tx.notification.createMany({
        data: match.players.flatMap((p) =>
          p.userId ? [{ ownerId: p.userId, kind: 'match.result', subjectId: session.id }] : [],
        ),
      });
      const ended = await tx.gameSession.update({
        where: { id: session.id },
        data: {
          status: outcome === 'aborted' ? 'aborted' : 'finished',
          endedAt,
          seedRevealed: checkpoint.seed,
          checkpoint: asJson(checkpoint),
          checkpointSeq: checkpoint.snapshot.seq,
        },
        select: { roomId: true },
      });
      // A room hosts one game: once it is over, the room code stops working.
      if (ended.roomId) {
        await tx.room.update({ where: { id: ended.roomId }, data: { status: 'closed', closedAt: endedAt } });
      }
      await tx.auditLog.create({
        data: {
          action: 'session.finished',
          targetType: 'session',
          targetId: session.id,
          metadata: {
            outcome,
            reasonKey: result?.reasonKey ?? 'core.aborted',
            moves: session.seq,
          },
        },
      });
    }, TRANSACTION_OPTIONS);
  }

  async load(sessionId: string): Promise<StoredSession | null> {
    const row = await this.prisma.gameSession.findUnique({
      where: { id: sessionId },
      include: { players: { select: { seat: true, userId: true }, orderBy: { seat: 'asc' } } },
    });
    if (!row) return null;
    const checkpoint = row.checkpoint as unknown as Checkpoint;
    const actions = await this.prisma.gameAction.findMany({
      where: { sessionId, seq: { gt: row.checkpointSeq } },
      orderBy: { seq: 'asc' },
    });
    return {
      id: row.id,
      gameId: row.gameId,
      status: row.status,
      lastSeq: row.lastSeq,
      checkpoint,
      players: row.players,
      actionsAfterCheckpoint: actions.map((action) => ({
        seq: action.seq,
        seat: action.seat,
        at: Number(action.at),
        actionId: action.actionId,
        action: action.payload as JsonValue,
      })),
    };
  }

  async seatOf(sessionId: string, userId: string): Promise<number | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM game_sessions WHERE id=${sessionId}::uuid FOR SHARE`;
      const player = await tx.gamePlayer.findUnique({
        where: { sessionId_userId: { sessionId, userId } },
        select: {
          seat: true,
          reconnectUntil: true,
          session: { select: { status: true, timeoutSeat: true } },
        },
      });
      if (!player) return null;
      if (player.session.status === 'active' && player.reconnectUntil !== null) {
        const now = new Date();
        if (player.session.timeoutSeat !== null || player.reconnectUntil <= now) return null;
        await tx.gamePlayer.update({
          where: { sessionId_seat: { sessionId, seat: player.seat } },
          data: { reconnectUntil: new Date(now.getTime() + 120_000) },
        });
      }
      return player.seat;
    });
  }

  async heartbeat(userId: string, sessions: string[]) {
    const now = new Date();
    if (!sessions.length) return;
    await this.prisma.gamePlayer.updateMany({
      where: {
        userId,
        sessionId: { in: sessions },
        reconnectUntil: { gt: now },
        session: { status: 'active', timeoutSeat: null },
      },
      data: { reconnectUntil: new Date(now.getTime() + 120_000) },
    });
  }

  versions(ids: string[]) {
    return this.prisma.gameSession.findMany({
      where: { id: { in: ids } },
      select: { id: true, lastSeq: true, status: true },
    });
  }
  async dueSessions(now: Date) {
    return this.prisma.gameSession.findMany({
      where: { status: 'active', players: { some: { reconnectUntil: { lte: now } } } },
      select: { id: true },
      orderBy: { id: 'asc' },
      take: 32,
    });
  }

  /** Once claimed, normal moves and renewed leases cannot reverse an expiry decision. A worker
   * dying after this commit leaves a recoverable claim; duplicate resolvers cannot commit two results. */
  async claimTimeout(sessionId: string, now: Date) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM game_sessions WHERE id=${sessionId}::uuid FOR UPDATE`;
      const session = await tx.gameSession.findUnique({
        where: { id: sessionId },
        select: {
          status: true,
          lastSeq: true,
          timeoutSeat: true,
          players: { select: { seat: true, reconnectUntil: true } },
        },
      });
      if (session?.status !== 'active') return null;
      if (session.timeoutSeat !== null) return { seat: session.timeoutSeat, seq: session.lastSeq };
      const expired = session.players.filter((p) => p.reconnectUntil && p.reconnectUntil <= now);
      if (!expired.length) return null;
      const seat = expired.length === session.players.length ? -1 : expired[0]?.seat;
      if (seat === undefined) return null;
      await tx.gameSession.update({ where: { id: sessionId }, data: { timeoutSeat: seat } });
      await tx.auditLog.create({
        data: { action: 'session.timeout', targetType: 'session', targetId: sessionId, metadata: { seat } },
      });
      return { seat, seq: session.lastSeq };
    });
  }

  async startedAt(sessionId: string): Promise<Date> {
    const row = await this.prisma.gameSession.findUniqueOrThrow({
      where: { id: sessionId },
      select: { startedAt: true },
    });
    return row.startedAt;
  }

  /** Best-effort cache; a failure only costs a slower reload from PostgreSQL. */
  async cacheSnapshot(checkpoint: Checkpoint): Promise<void> {
    try {
      await this.redis.client.set(snapshotKey(checkpoint.snapshot.sessionId), JSON.stringify(checkpoint), {
        expiration: { type: 'EX', value: SNAPSHOT_TTL_SECONDS },
      });
    } catch (error) {
      this.#logger.warn(
        `Snapshot cache write failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async cachedSnapshot(sessionId: string): Promise<Checkpoint | null> {
    try {
      const raw = await this.redis.client.get(snapshotKey(sessionId));
      return raw ? (JSON.parse(raw) as Checkpoint) : null;
    } catch (error) {
      this.#logger.warn(
        `Snapshot cache read failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }
}

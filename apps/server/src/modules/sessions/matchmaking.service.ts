import { Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import type { AuthenticatedUser } from '../../auth/auth.guard.js';
import { ApiError } from '../../common/errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import { RedisService } from '../../redis/redis.service.js';
import type { Prisma, QueueTicket } from '../../generated/prisma/client.js';
import { GamesService } from './games.service.js';
import { RoomsService } from './rooms.service.js';
import { TRANSACTION_OPTIONS } from './session-store.js';
import { blockedPair } from '../social/social.service.js';

const TTL = 120_000;
const pool = (t: Pick<QueueTicket, 'gameId' | 'rated'>) =>
  `patriki:queue:${t.gameId}:${t.rated ? 'rated' : 'casual'}`;
const unavailable = () => new ApiError(409, 'queue.unavailable');
const busyWhere = (id: string) => ({
  userId: id,
  leftAt: null,
  room: { OR: [{ status: 'in_game' as const }, { status: 'open' as const, expiresAt: { gt: new Date() } }] },
});
const liveSession = (now: Date) => ({
  revokedAt: null,
  expiresAt: { gt: now },
  user: { status: 'active' as const, deletedAt: null },
});
@Injectable()
export class MatchmakingService {
  constructor(
    private readonly db: PrismaService,
    private readonly redis: RedisService,
    private readonly games: GamesService,
    private readonly rooms: RoomsService,
  ) {}

  async enter(user: AuthenticatedUser, gameId: string, rated: boolean) {
    const sessionId = user.sessionId;
    if (!sessionId) throw new ApiError(403, 'forbidden');
    const game = await this.games.playable(gameId);
    if (game.metadata.players.max !== 2 || (rated && (gameId !== 'connect-four' || !game.metadata.rankable)))
      throw unavailable();
    const ticket = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id=${user.id}::uuid FOR UPDATE`;
      if (
        rated &&
        !(await tx.emailCredential.findFirst({
          where: { userId: user.id, emailVerifiedAt: { not: null } },
          select: { userId: true },
        }))
      )
        throw new ApiError(403, 'queue.verification-required');
      const existing = await tx.queueTicket.findUnique({ where: { userId: user.id } });
      if (existing && !existing.roomId && existing.expiresAt > new Date()) {
        if (existing.gameId !== gameId || existing.rated !== rated || existing.sessionId !== sessionId)
          throw unavailable();
        return existing;
      }
      if (await tx.roomMember.findFirst({ where: busyWhere(user.id) })) throw unavailable();
      if (existing) await tx.queueTicket.delete({ where: { userId: user.id } });
      return tx.queueTicket.create({
        data: { userId: user.id, sessionId, gameId, rated, expiresAt: new Date(Date.now() + TTL) },
      });
    }, TRANSACTION_OPTIONS);
    return this.advance(ticket);
  }
  async status(user: AuthenticatedUser) {
    if (!user.sessionId) throw new ApiError(403, 'forbidden');
    const ticket = await this.db.queueTicket.findUnique({ where: { userId: user.id } });
    if (!ticket || ticket.expiresAt <= new Date() || (!ticket.roomId && ticket.sessionId !== user.sessionId))
      return { state: 'idle' };
    return ticket.roomId ? this.receipt(user.id) : this.advance(ticket);
  }
  async cancel(user: AuthenticatedUser) {
    if (!user.sessionId) throw new ApiError(403, 'forbidden');
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id=${user.id}::uuid FOR UPDATE`;
      await tx.queueTicket.deleteMany({ where: { userId: user.id, roomId: null } });
    });
    return this.receipt(user.id); // Cancellation never forfeits an already matched game.
  }
  private async receipt(userId: string) {
    const t = await this.db.queueTicket.findUnique({
      where: { userId },
      include: {
        room: {
          select: {
            id: true,
            code: true,
            status: true,
            members: { where: { userId }, select: { seat: true } },
            sessions: { select: { id: true }, take: 1 },
          },
        },
      },
    });
    if (!t || t.expiresAt <= new Date() || t.room?.status === 'closed') return { state: 'idle' };
    if (t.room)
      return {
        state: 'matched',
        room: {
          roomId: t.room.id,
          code: t.room.code,
          seat: t.room.members[0]?.seat,
          sessionId: t.room.sessions[0]?.id,
        },
      };
    return { state: 'waiting', gameId: t.gameId, rated: t.rated, expiresAt: t.expiresAt };
  }
  private async advance(t: QueueTicket) {
    const key = pool(t);
    const now = Date.now();
    // Redis is only a bounded, expiring FIFO index. A stale member can never authorize a match.
    await this.redis.client
      .multi()
      .zRemRangeByScore(key, '-inf', now - TTL)
      .zAdd(key, { score: t.createdAt.getTime(), value: t.id })
      .expire(key, 125)
      .exec();
    const ids = (await this.redis.client.zRange(key, 0, 127)).filter((id) => id !== t.id);
    if (!ids.length) return this.receipt(t.userId);
    await this.db.$transaction(async (tx) => {
      // Only this game/mode serializes. Account locks are taken in UUID order across all pools.
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${key}))`;
      const now = new Date();
      const live = {
        gameId: t.gameId,
        rated: t.rated,
        roomId: null,
        expiresAt: { gt: now },
        session: liveSession(now),
      };
      const candidates = await tx.queueTicket.findMany({
        where: {
          ...live,
          id: { in: ids },
          user: {
            blockedBy: { none: { blockerId: t.userId } },
            blockedUsers: { none: { blockedId: t.userId } },
          },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      for (const peer of candidates) {
        if (t.rated && !(await this.compatible(tx, t, peer, now.getTime()))) continue;
        await tx.$queryRaw`SELECT id FROM users WHERE id IN (${t.userId}::uuid, ${peer.userId}::uuid) ORDER BY id FOR UPDATE`;
        const eligible = await tx.queueTicket.count({
          where: {
            ...live,
            id: { in: [t.id, peer.id] },
            session: liveSession(new Date()),
            user: {
              status: 'active',
              deletedAt: null,
              ...(t.rated ? { credential: { emailVerifiedAt: { not: null } } } : {}),
            },
          },
        });
        if (
          eligible !== 2 ||
          (await tx.userBlock.findFirst({ where: blockedPair(t.userId, peer.userId) })) ||
          (await tx.roomMember.findFirst({ where: { OR: [busyWhere(t.userId), busyWhere(peer.userId)] } }))
        )
          return;
        const [first, second] = randomInt(2)
          ? ([t.userId, peer.userId] as const)
          : ([peer.userId, t.userId] as const);
        const roomId = await this.rooms.matchPair(tx, t.gameId, first, second, t.rated);
        await tx.queueTicket.updateMany({
          where: { id: { in: [t.id, peer.id] } },
          data: { roomId, expiresAt: new Date(Date.now() + TTL) },
        });
        return;
      }
    }, TRANSACTION_OPTIONS);
    return this.receipt(t.userId);
  }
  private async compatible(tx: Prisma.TransactionClient, t: QueueTicket, p: QueueTicket, now: number) {
    const ratings = await tx.rating.findMany({
      where: { userId: { in: [t.userId, p.userId] }, pool: t.gameId },
      select: { userId: true, rating: true },
    });
    const rating = (id: string) => ratings.find((r) => r.userId === id)?.rating ?? 1500;
    // Both players must have waited long enough before widening the rating window.
    const waited = Math.max(0, now - Math.max(t.createdAt.getTime(), p.createdAt.getTime()));
    return Math.abs(rating(t.userId) - rating(p.userId)) <= 200 + 5 * Math.floor(waited / 1000);
  }
}

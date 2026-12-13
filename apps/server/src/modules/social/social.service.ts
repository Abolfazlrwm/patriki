import { Injectable, type OnModuleDestroy, type OnModuleInit, Logger } from '@nestjs/common';
import { ApiError } from '../../common/errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { RedisService } from '../../redis/redis.service.js';
import { serverGames } from '../sessions/registry.generated.js';

const active = { status: 'active', deletedAt: null, kind: 'registered' } as const;
const summary = { userId: true, username: true, displayName: true, avatar: true } as const;
export const orderedPair = (a: string, b: string) =>
  a < b ? { lowId: a, highId: b } : { lowId: b, highId: a };
export const blockedPair = (a: string, b: string) => ({
  OR: [
    { blockerId: a, blockedId: b },
    { blockerId: b, blockedId: a },
  ],
});
export type FriendAction = 'request' | 'accept' | 'reject' | 'cancel' | 'remove' | 'block' | 'unblock';
const notFound = () => new ApiError(404, 'social.not-found');
const conflict = () => new ApiError(409, 'social.conflict');
const retention = 30 * 86_400_000;

@Injectable()
export class SocialService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private readonly logger = new Logger('Social');
  constructor(
    private readonly db: PrismaService,
    private readonly redis: RedisService,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      void this.db.notification
        .deleteMany({ where: { createdAt: { lt: new Date(Date.now() - retention) } } })
        .catch(() => this.logger.error('Notification cleanup failed'));
    }, 3600_000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async save(
    id: string,
    data: {
      username?: string | undefined;
      displayName?: string | undefined;
      avatar?: string | undefined;
      bio?: string | undefined;
      favorites?: string[] | undefined;
      discoverable?: boolean | undefined;
      sharePresence?: boolean | undefined;
    },
  ) {
    if (data.favorites?.some((game) => !serverGames.has(game))) throw new ApiError(400, 'request.invalid');
    try {
      return await this.db.userProfile.update({
        where: { userId: id },
        data: {
          ...(data.username !== undefined ? { username: data.username } : {}),
          ...(data.displayName !== undefined ? { displayName: data.displayName } : {}),
          ...(data.avatar !== undefined ? { avatar: data.avatar } : {}),
          ...(data.bio !== undefined ? { bio: data.bio } : {}),
          ...(data.favorites !== undefined ? { favorites: [...new Set(data.favorites)] } : {}),
          ...(data.discoverable !== undefined ? { discoverable: data.discoverable } : {}),
          ...(data.sharePresence !== undefined ? { sharePresence: data.sharePresence } : {}),
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        throw new ApiError(409, 'social.username-taken');
      throw error;
    }
  }

  async find(viewer: string, username: string) {
    const profile = await this.db.userProfile.findFirst({
      where: { username, user: active },
      select: {
        ...summary,
        bio: true,
        discoverable: true,
        sharePresence: true,
        user: { select: { createdAt: true } },
      },
    });
    if (!profile || (await this.db.userBlock.findFirst({ where: blockedPair(viewer, profile.userId) })))
      throw notFound();
    const pair = await this.db.friendship.findUnique({
      where: { lowId_highId: orderedPair(viewer, profile.userId) },
    });
    const self = viewer === profile.userId;
    if (!profile.discoverable && !pair?.acceptedAt && !self) throw notFound();
    return {
      userId: profile.userId,
      username: profile.username,
      displayName: profile.displayName,
      avatar: profile.avatar,
      bio: profile.bio,
      createdAt: profile.user.createdAt,
      presence:
        self || (pair?.acceptedAt && profile.sharePresence) ? await this.presence(profile.userId) : null,
    };
  }

  async change(id: string, peer: string, action: FriendAction) {
    if (id === peer) throw new ApiError(400, 'social.self');
    const pair = orderedPair(id, peer);
    await this.db.$transaction(async (tx) => {
      // Serialize transitions and blocks, even when no relationship exists yet.
      await tx.$queryRaw`SELECT id FROM users WHERE id IN (${id}::uuid, ${peer}::uuid) ORDER BY id FOR UPDATE`;
      if (!(await tx.user.count({ where: { id, ...active } }))) throw new ApiError(401, 'auth.invalid');
      const target = await tx.user.findFirst({
        where: { id: peer, ...active },
        select: { profile: { select: { discoverable: true } } },
      });
      if (!target) throw notFound();
      const edge = await tx.friendship.findUnique({ where: { lowId_highId: pair } });
      if (action === 'unblock') {
        await tx.userBlock.deleteMany({ where: { blockerId: id, blockedId: peer } });
        return;
      }
      if (action === 'block') {
        await tx.userBlock.upsert({
          where: { blockerId_blockedId: { blockerId: id, blockedId: peer } },
          create: { blockerId: id, blockedId: peer },
          update: {},
        });
        await tx.friendship.deleteMany({ where: pair });
        await tx.roomPermission.deleteMany({
          where: {
            invited: true,
            OR: [
              { userId: id, room: { hostUserId: peer } },
              { userId: peer, room: { hostUserId: id } },
            ],
          },
        });
        await tx.notification.deleteMany({
          where: {
            OR: [
              { ownerId: id, actorId: peer },
              { ownerId: peer, actorId: id },
            ],
          },
        });
        return;
      }
      if (await tx.userBlock.findFirst({ where: blockedPair(id, peer) })) throw notFound();
      if (action === 'request') {
        if (!target.profile?.discoverable) throw notFound();
        if (edge?.requesterId === id && !edge.acceptedAt) return;
        if (edge) throw conflict();
        const full = async (member: string) =>
          (await tx.friendship.count({ where: { OR: [{ lowId: member }, { highId: member }] } })) >= 250;
        if ((await full(id)) || (await full(peer))) throw new ApiError(429, 'rate-limited');
        await tx.friendship.create({ data: { ...pair, requesterId: id } });
        await tx.notification.create({ data: { ownerId: peer, actorId: id, kind: 'friend.request' } });
        return;
      }
      if (!edge) throw notFound();
      if (action === 'accept') {
        if (edge.requesterId === id) throw new ApiError(403, 'forbidden');
        if (edge.acceptedAt) return;
        await tx.friendship.update({ where: { lowId_highId: pair }, data: { acceptedAt: new Date() } });
        await tx.notification.create({ data: { ownerId: peer, actorId: id, kind: 'friend.accept' } });
      } else {
        if (
          action === 'remove'
            ? !edge.acceptedAt
            : edge.acceptedAt || (action === 'cancel') !== (edge.requesterId === id)
        )
          throw new ApiError(403, 'forbidden');
        await tx.friendship.delete({ where: { lowId_highId: pair } });
      }
    });
  }

  async heartbeat(id: string, sessionId: string) {
    // No client-supplied state or clock. One revocable marker per authenticated session.
    await this.redis.client.set(`patriki:presence:${id}:${sessionId}`, String(Date.now()), { EX: 90 });
  }
  private async presence(id: string) {
    const live = await this.db.authSession.findMany({
      where: { userId: id, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true },
    });
    if (!live.length) return 'offline';
    const times = await this.redis.client.mGet(live.map((s) => `patriki:presence:${id}:${s.id}`));
    const seen = times.reduce((last, t) => Math.max(last, Number(t) || 0), 0);
    if (!seen || Date.now() - seen >= 90_000) return 'offline';
    if (Date.now() - seen > 45_000) return 'away';
    const match = await this.db.gamePlayer.findFirst({
      where: { userId: id, session: { status: 'active' } },
      select: { sessionId: true },
    });
    return match ? 'in_game' : 'online';
  }

  async connections(id: string) {
    const [edges, blocks] = await Promise.all([
      this.db.friendship.findMany({
        where: { OR: [{ lowId: id }, { highId: id }], low: active, high: active },
        orderBy: { createdAt: 'desc' },
        include: {
          low: { select: { profile: { select: summary } } },
          high: { select: { profile: { select: summary } } },
        },
      }),
      this.db.userBlock.findMany({
        where: { blockerId: id },
        select: { blocked: { select: { profile: { select: summary } } } },
      }),
    ]);
    return {
      friends: edges.map((e) => ({
        profile: (e.lowId === id ? e.high : e.low).profile,
        state: e.acceptedAt ? 'friends' : e.requesterId === id ? 'outgoing' : 'incoming',
      })),
      blocks: blocks.map((b) => b.blocked.profile),
    };
  }

  async notices(id: string, before?: string) {
    return this.db.notification.findMany({
      where: {
        ownerId: id,
        createdAt: { gte: new Date(Date.now() - retention) },
        ...(before ? { id: { lt: before } } : {}),
      },
      take: 50,
      orderBy: { id: 'desc' },
      select: { id: true, kind: true, actorId: true, subjectId: true, createdAt: true, readAt: true },
    });
  }
  async readNotice(id: string, noticeId: string) {
    const notice = await this.db.notification.updateMany({
      where: { id: noticeId, ownerId: id, createdAt: { gte: new Date(Date.now() - retention) } },
      data: { readAt: new Date() },
    });
    if (!notice.count) throw notFound();
  }
  async dashboard(id: string) {
    const [profile, stats, recent] = await Promise.all([
      this.db.userProfile.findUniqueOrThrow({ where: { userId: id } }),
      this.db.gamePlayer.groupBy({
        by: ['outcome'],
        where: { userId: id, outcome: { not: null } },
        _count: { _all: true },
      }),
      this.db.gamePlayer.findMany({
        where: { userId: id, session: { result: { isNot: null } } },
        orderBy: { session: { endedAt: 'desc' } },
        take: 25,
        select: {
          outcome: true,
          sessionId: true,
          session: { select: { gameId: true, endedAt: true, rated: true } },
        },
      }),
    ]);
    return { profile, stats, recent };
  }
}

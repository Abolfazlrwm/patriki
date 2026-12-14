import { Injectable, type OnModuleDestroy, type OnModuleInit, Logger } from '@nestjs/common';
import { encodeExpression, parseExpression } from '@patriki/protocol';
import { ApiError } from '../../common/errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { blockedPair, orderedPair } from '../social/social.service.js';

const active = { status: 'active', deletedAt: null } as const;
const summary = { userId: true, username: true, displayName: true, avatar: true } as const;
const page = 50;
/** Chat history shares the 30-day notification retention window. */
const retention = 30 * 86_400_000;
const notFound = () => new ApiError(404, 'social.not-found');

// Reactions form a set: one per sender, expression, original message and conversation.
// Ordinary text and standalone expressions are still append-only, including intentional repeats.
function reactionOf(body: string) {
  const parsed = parseExpression(body);
  if (!parsed?.target) return null;
  const target = parsed.target.toLowerCase();
  return { target, canonical: encodeExpression(parsed.id, target) };
}

interface DirectRow {
  readonly peer_id: string;
  readonly id: string;
  readonly sender_id: string;
  readonly body: string;
  readonly created_at: Date;
}

/**
 * Private messages between accepted friends and lobby messages inside one room. Every write is
 * gated on the same relationship checks as the social module; blocking removes visibility in
 * both directions. Text is NFC-normalized and free of control or direction-changing characters.
 */
@Injectable()
export class ChatService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private readonly logger = new Logger('Chat');
  constructor(private readonly db: PrismaService) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      const cutoff = { lt: new Date(Date.now() - retention) };
      void Promise.all([
        this.db.directMessage.deleteMany({ where: { createdAt: cutoff } }),
        this.db.roomMessage.deleteMany({ where: { createdAt: cutoff } }),
      ]).catch(() => this.logger.error('Chat cleanup failed'));
    }, 3600_000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** Accepted friendship of two active accounts, or null. Both users are locked for the write path. */
  private async acceptedEdge(tx: Prisma.TransactionClient, id: string, peer: string) {
    if (!(await tx.user.findFirst({ where: { id: peer, ...active }, select: { id: true } }))) return null;
    const edge = await tx.friendship.findUnique({ where: { lowId_highId: orderedPair(id, peer) } });
    return edge?.acceptedAt && !(await tx.userBlock.findFirst({ where: blockedPair(id, peer) }))
      ? edge
      : null;
  }

  async sendDirect(id: string, peer: string, body: string) {
    if (id === peer) throw new ApiError(400, 'chat.self');
    const message = await this.db.$transaction(async (tx) => {
      // Serialize against friendship changes and blocks, exactly like the social module.
      await tx.$queryRaw`SELECT id FROM users WHERE id IN (${id}::uuid, ${peer}::uuid) ORDER BY id FOR UPDATE`;
      if (!(await this.acceptedEdge(tx, id, peer))) throw notFound();
      const reaction = reactionOf(body);
      const pair = { senderId: id, recipientId: peer };
      if (reaction) {
        // Take the same existing row locks on every server *before* membership and lookup.
        const original = await tx.directMessage.findFirst({
          where: { id: reaction.target, OR: [pair, { senderId: peer, recipientId: id }] },
          select: { body: true },
        });
        if (!original || reactionOf(original.body)) throw notFound();
        const existing = await tx.directMessage.findFirst({
          where: { ...pair, body: reaction.canonical },
          select: { id: true, createdAt: true },
          orderBy: { id: 'asc' },
        });
        if (existing) return existing;
      }
      return tx.directMessage.create({ data: { ...pair, body: reaction?.canonical ?? body } });
    });
    return { id: message.id, createdAt: message.createdAt };
  }

  async directHistory(id: string, peer: string, before?: string) {
    const edge = await this.acceptedEdge(this.db, id, peer);
    if (!edge) throw notFound();
    return this.db.directMessage.findMany({
      where: {
        OR: [
          { senderId: id, recipientId: peer },
          { senderId: peer, recipientId: id },
        ],
        ...(before ? { id: { lt: before } } : {}),
      },
      orderBy: { id: 'desc' },
      take: page,
      select: { id: true, senderId: true, body: true, createdAt: true, readAt: true },
    });
  }

  async readDirect(id: string, peer: string) {
    await this.db.directMessage.updateMany({
      where: { recipientId: id, senderId: peer, readAt: null },
      data: { readAt: new Date() },
    });
  }

  /** One entry per accepted friend with messages: the newest message and the unread count. */
  async conversations(id: string) {
    const edges = await this.db.friendship.findMany({
      where: {
        OR: [{ lowId: id }, { highId: id }],
        low: active,
        high: active,
        acceptedAt: { not: null },
      },
      select: { lowId: true, highId: true },
    });
    const peers = [...new Set(edges.map((edge) => (edge.lowId === id ? edge.highId : edge.lowId)))];
    if (!peers.length) return [];
    const latest = await this.db.$queryRaw<DirectRow[]>`
      SELECT DISTINCT ON (peer_id) peer_id, id, sender_id, body, created_at
      FROM (
        SELECT id, sender_id, recipient_id, body, created_at,
               CASE WHEN sender_id = ${id}::uuid THEN recipient_id ELSE sender_id END AS peer_id
        FROM direct_messages
        WHERE sender_id = ${id}::uuid OR recipient_id = ${id}::uuid
      ) pair
      ORDER BY peer_id, id DESC`;
    const known = latest.filter((row) => peers.includes(row.peer_id));
    if (!known.length) return [];
    const [profiles, unread] = await Promise.all([
      this.db.userProfile.findMany({
        where: { userId: { in: known.map((row) => row.peer_id) } },
        select: summary,
      }),
      this.db.directMessage.groupBy({
        by: ['senderId'],
        where: { recipientId: id, senderId: { in: known.map((row) => row.peer_id) }, readAt: null },
        _count: { _all: true },
      }),
    ]);
    const names = new Map(profiles.map((profile) => [profile.userId, profile]));
    const counts = new Map(unread.map((row) => [row.senderId, row._count._all]));
    return known
      .filter((row) => names.has(row.peer_id))
      .map((row) => ({
        profile: names.get(row.peer_id),
        unread: counts.get(row.peer_id) ?? 0,
        last: { body: row.body, mine: row.sender_id === id, at: row.created_at },
      }))
      .sort((a, b) => (a.last.at < b.last.at ? 1 : -1));
  }

  async sendRoom(id: string, roomId: string, body: string) {
    const message = await this.db.$transaction(async (tx) => {
      // Serialize against membership changes on this room (join, leave, kick, close).
      await tx.$queryRaw`SELECT id FROM rooms WHERE id = ${roomId}::uuid FOR UPDATE`;
      const room = await tx.room.findFirst({
        where: { id: roomId, closedAt: null, status: { not: 'closed' } },
        select: { id: true },
      });
      if (!room) throw notFound();
      if (
        !(await tx.roomMember.findFirst({
          where: { roomId, userId: id, leftAt: null },
          select: { seat: true },
        }))
      )
        throw new ApiError(403, 'forbidden');
      const reaction = reactionOf(body);
      if (reaction) {
        // The room row above serializes this decision with other writers, kicks and closures.
        const original = await tx.roomMessage.findFirst({
          where: { id: reaction.target, roomId },
          select: { body: true },
        });
        if (!original || reactionOf(original.body)) throw notFound();
        const existing = await tx.roomMessage.findFirst({
          where: { roomId, senderId: id, body: reaction.canonical },
          select: { id: true, createdAt: true },
          orderBy: { id: 'asc' },
        });
        if (existing) return existing;
      }
      return tx.roomMessage.create({ data: { roomId, senderId: id, body: reaction?.canonical ?? body } });
    });
    return { id: message.id, createdAt: message.createdAt };
  }

  async roomHistory(id: string, roomId: string, before?: string) {
    if (!(await this.db.room.findFirst({ where: { id: roomId }, select: { id: true } }))) throw notFound();
    if (
      !(await this.db.roomMember.findFirst({
        where: { roomId, userId: id, leftAt: null },
        select: { seat: true },
      }))
    )
      throw new ApiError(403, 'forbidden');
    return this.db.roomMessage.findMany({
      where: { roomId, ...(before ? { id: { lt: before } } : {}) },
      orderBy: { id: 'desc' },
      take: page,
      select: {
        id: true,
        body: true,
        createdAt: true,
        sender: { select: { profile: { select: summary } } },
      },
    });
  }
}

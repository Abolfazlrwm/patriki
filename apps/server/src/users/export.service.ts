import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/errors.js';
import { PrismaService } from '../database/prisma.service.js';

export const exportSections = [
  'profile',
  'devices',
  'matches',
  'contacts',
  'blocks',
  'notifications',
  'messages',
  'rooms',
  'ratings',
  'rating-history',
  'audit',
] as const;
export type ExportSection = (typeof exportSections)[number];
const limit = 100;
function page<T>(rows: T[], id: (row: T) => string) {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return { items, next: rows.length > limit && last ? id(last) : null };
}

/** Explicit allowlists: never serialize a credential, refresh grant, checkpoint or private opponent action. */
@Injectable()
export class ExportService {
  constructor(private readonly db: PrismaService) {}
  async export(userId: string, section: ExportSection, after?: string) {
    const range = after ? { gt: after } : undefined;
    const idRange = range ? { id: range } : {};
    const batch = { take: limit + 1, orderBy: { id: 'asc' as const } };
    switch (section) {
      case 'profile': {
        const user = await this.db.user.findUniqueOrThrow({
          where: { id: userId },
          select: {
            id: true,
            createdAt: true,
            profile: true,
            credential: { select: { email: true, emailVerifiedAt: true } },
          },
        });
        return { items: [user], next: null };
      }
      case 'devices':
        return page(
          await this.db.authSession.findMany({
            ...batch,
            where: { userId, ...idRange },
            select: { id: true, createdAt: true, expiresAt: true, revokedAt: true },
          }),
          (row) => row.id,
        );
      case 'notifications':
        return page(
          await this.db.notification.findMany({
            ...batch,
            where: { ownerId: userId, ...idRange },
            select: { id: true, kind: true, subjectId: true, createdAt: true, readAt: true },
          }),
          (row) => row.id,
        );
      case 'messages': {
        const direct = await this.db.directMessage.findMany({
          ...batch,
          where: { OR: [{ senderId: userId }, { recipientId: userId }], ...idRange },
          select: { id: true, senderId: true, recipientId: true, body: true, createdAt: true, readAt: true },
        });
        const rooms = await this.db.roomMessage.findMany({
          take: limit + 1,
          orderBy: { id: 'asc' },
          where: { senderId: userId, ...(range ? { id: range } : {}) },
          select: { id: true, roomId: true, body: true, createdAt: true },
        });
        const rows = [
          ...direct.map((row) => ({ ...row, kind: 'direct' as const })),
          ...rooms.map((row) => ({ ...row, kind: 'room' as const })),
        ]
          .sort((a, b) => (a.id < b.id ? -1 : 1))
          .filter((row) => !after || row.id > after);
        return page(rows, (row) => row.id);
      }
      case 'matches':
        return page(
          await this.db.gamePlayer.findMany({
            take: limit + 1,
            orderBy: { sessionId: 'asc' },
            where: { userId, ...(range ? { sessionId: range } : {}) },
            select: {
              sessionId: true,
              seat: true,
              outcome: true,
              rank: true,
              session: {
                select: {
                  gameId: true,
                  startedAt: true,
                  endedAt: true,
                  result: { select: { rated: true, reasonKey: true } },
                },
              },
            },
          }),
          (row) => row.sessionId,
        );
      case 'contacts': {
        const rows = await this.db.friendship.findMany({
          where: { OR: [{ lowId: userId }, { highId: userId }] },
        });
        const peers = rows
          .map((r) => ({
            peer: r.lowId === userId ? r.highId : r.lowId,
            requestedByMe: r.requesterId === userId,
            acceptedAt: r.acceptedAt,
            createdAt: r.createdAt,
          }))
          .filter((r) => !after || r.peer > after)
          .sort((a, b) => a.peer.localeCompare(b.peer));
        return page(peers, (row) => row.peer);
      }
      case 'blocks':
        return page(
          await this.db.userBlock.findMany({
            take: limit + 1,
            orderBy: { blockedId: 'asc' },
            where: { blockerId: userId, ...(range ? { blockedId: range } : {}) },
            select: { blockedId: true },
          }),
          (row) => row.blockedId,
        );
      case 'rooms':
        return page(
          await this.db.roomMember.findMany({
            take: limit + 1,
            orderBy: { roomId: 'asc' },
            where: { userId, ...(range ? { roomId: range } : {}) },
            select: {
              roomId: true,
              seat: true,
              joinedAt: true,
              leftAt: true,
              room: { select: { gameId: true, status: true } },
            },
          }),
          (row) => row.roomId,
        );
      case 'ratings':
        return page(
          await this.db.rating.findMany({
            take: limit + 1,
            orderBy: { pool: 'asc' },
            where: { userId, ...(range ? { pool: range } : {}) },
          }),
          (row) => row.pool,
        );
      case 'rating-history':
        return page(
          await this.db.ratingHistory.findMany({ ...batch, where: { userId, ...idRange } }),
          (row) => row.id,
        );
      case 'audit':
        return page(
          await this.db.auditLog.findMany({
            ...batch,
            where: { actorUserId: userId, ...idRange },
            select: { id: true, action: true, createdAt: true, targetType: true, targetId: true },
          }),
          (row) => row.id,
        );
    }
    throw new ApiError(400, 'request.invalid');
  }
}

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';

export interface UserSummary {
  readonly id: string;
  readonly displayName: string;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** `displayName` must already be validated with the protocol's displayNameSchema. */
  async createGuest(displayName: string): Promise<UserSummary> {
    const user = await this.prisma.user.create({
      data: { kind: 'guest', lastSeenAt: new Date(), profile: { create: { displayName } } },
      select: { id: true, profile: { select: { displayName: true } } },
    });
    return { id: user.id, displayName: user.profile?.displayName ?? displayName };
  }

  /** The account if it exists and is active (suspended, banned and deleted users are refused). */
  async findActive(id: string): Promise<UserSummary | null> {
    const user = await this.prisma.user.findFirst({
      where: { id, status: 'active', deletedAt: null },
      select: { id: true, profile: { select: { displayName: true } } },
    });
    return user?.profile ? { id: user.id, displayName: user.profile.displayName } : null;
  }

  async profile(id: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id },
      select: { id: true, kind: true, createdAt: true, profile: { select: { displayName: true } } },
    });
  }
}

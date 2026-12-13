import { randomUUID } from 'node:crypto';
import { HttpStatus, Injectable, Logger, type OnModuleInit, type OnModuleDestroy } from '@nestjs/common';
import { createSession, randomSeed, seedCommitment, type GamePlayer } from '@patriki/game-sdk';
import { generateRoomCode, normalizeRoomCode } from '@patriki/protocol';
import { AccountLimits } from '../../auth/account-limits.js';
import type { AuthenticatedUser } from '../../auth/auth.guard.js';
import { ApiError } from '../../common/errors.js';
import { AuditService } from '../../database/audit.service.js';
import { PrismaService } from '../../database/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { RoomControl } from './room-commands.js';
import { blockedPair, orderedPair } from '../social/social.service.js';
import type { RoomVisibility } from '../../generated/prisma/client.js';
import { AuthorityService } from './authority.service.js';
import { GamesService } from './games.service.js';
import { TRANSACTION_OPTIONS, type Checkpoint } from './session-store.js';

export interface RoomJoinResult {
  readonly roomId: string;
  readonly code: string;
  readonly seat: number;
  /** Set once every seat is taken and the authoritative session has started. */
  readonly sessionId: string | null;
}

const CODE_ATTEMPTS = 5;
const allowsSpectators = (config: Prisma.JsonValue) =>
  config !== null && typeof config === 'object' && !Array.isArray(config) && config['spectators'] === true;

/**
 * Private rooms joined with a room code. When the last seat is taken, the server creates the
 * authoritative session in the same transaction, so a room never starts twice.
 */
@Injectable()
export class RoomsService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private readonly logger = new Logger('RoomExpiry');
  onModuleInit() {
    this.timer = setInterval(() => {
      void this.expire().catch(() => this.logger.error('Room expiry failed'));
    }, 60_000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
  async expire() {
    const now = new Date();
    await this.prisma.room.updateMany({
      where: { status: 'open', expiresAt: { lte: now } },
      data: { status: 'closed', closedAt: now },
    });
    await this.prisma.queueTicket.deleteMany({ where: { expiresAt: { lte: now } } });
    await this.prisma.roomPermission.deleteMany({ where: { expiresAt: { lte: now } } });
  }
  constructor(
    private readonly prisma: PrismaService,
    private readonly games: GamesService,
    private readonly audit: AuditService,
    private readonly authority: AuthorityService,
    private readonly limits: AccountLimits,
  ) {}

  async create(
    user: AuthenticatedUser,
    gameId: string,
    visibility: RoomVisibility = 'private',
    manualStart = false,
    spectators = false,
  ): Promise<RoomJoinResult> {
    const definition = await this.games.playable(gameId);
    if (spectators && (visibility !== 'public' || gameId !== 'connect-four' || !user.sessionId)) {
      throw new ApiError(400, 'room.spectators-unavailable');
    }
    for (let attempt = 1; attempt <= CODE_ATTEMPTS; attempt += 1) {
      const code = generateRoomCode();
      try {
        const room = await this.prisma.$transaction(async (tx) => {
          const actors = await tx.$queryRaw<
            { id: string }[]
          >`SELECT id FROM users WHERE id = ${user.id}::uuid AND status='active' FOR UPDATE`;
          if (!actors.length) throw new ApiError(401, 'auth.invalid');
          await this.clearWaitingTicket(tx, user.id);
          if (
            (await tx.room.count({
              where: { hostUserId: user.id, status: 'open', expiresAt: { gt: new Date() } },
            })) >= 8
          )
            throw new ApiError(429, 'rate-limited');
          const created = await tx.room.create({
            data: {
              code,
              gameId,
              visibility,
              manualStart,
              config: { spectators },
              hostUserId: user.id,
              maxPlayers: definition.metadata.players.max,
              members: { create: { userId: user.id, seat: 0 } },
            },
          });
          await this.audit.record(
            {
              action: 'room.created',
              actorUserId: user.id,
              targetType: 'room',
              targetId: created.id,
              metadata: { gameId },
            },
            tx,
          );
          return created;
        }, TRANSACTION_OPTIONS);
        return { roomId: room.id, code: room.code, seat: 0, sessionId: null };
      } catch (error) {
        const codeTaken = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
        if (!codeTaken || attempt === CODE_ATTEMPTS) throw error;
      }
    }
    throw new ApiError(HttpStatus.SERVICE_UNAVAILABLE, 'room.code-unavailable');
  }

  async join(user: AuthenticatedUser, rawCode: string, spectators = false): Promise<RoomJoinResult> {
    const code = normalizeRoomCode(rawCode);
    if (!code) throw new ApiError(HttpStatus.BAD_REQUEST, 'room.code-invalid');
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.room.findUnique({ where: { code }, select: { id: true } });
      if (!found) throw new ApiError(HttpStatus.NOT_FOUND, 'room.not-found');
      // Serialize joins of the same room: concurrent requests wait here for the row lock.
      await tx.$queryRaw`SELECT id FROM rooms WHERE id = ${found.id}::uuid FOR UPDATE`;
      const room = await tx.room.findUniqueOrThrow({
        where: { id: found.id },
        include: {
          members: { where: { leftAt: null }, orderBy: { seat: 'asc' } },
          sessions: { select: { id: true }, orderBy: { createdAt: 'desc' }, take: 1 },
        },
      });
      const sessionId = room.sessions[0]?.id ?? null;
      const existing = room.members.find((member) => member.userId === user.id);
      if (room.status === 'closed' || (room.status === 'open' && room.expiresAt <= new Date()))
        throw new ApiError(404, 'room.not-found');
      if (existing) return { roomId: room.id, code: room.code, seat: existing.seat, sessionId };
      // The code may have changed while a concurrent host operation held the room lock.
      if (room.code !== code) throw new ApiError(404, 'room.not-found');
      if (allowsSpectators(room.config) && (!user.sessionId || !spectators)) {
        throw new ApiError(409, 'room.watch-consent');
      }
      const ids = room.members.map((m) => m.userId);
      await tx.$queryRaw`SELECT id FROM users WHERE id IN (${Prisma.join([...ids, user.id].map((id) => Prisma.sql`${id}::uuid`))}) ORDER BY id FOR UPDATE`;
      if (
        await tx.userBlock.findFirst({
          where: {
            OR: [
              { blockerId: user.id, blockedId: { in: ids } },
              { blockedId: user.id, blockerId: { in: ids } },
            ],
          },
        })
      )
        throw new ApiError(404, 'room.not-found');
      if (!(await tx.user.count({ where: { id: user.id, status: 'active', deletedAt: null } })))
        throw new ApiError(401, 'auth.invalid');
      const permission = await tx.roomPermission.findUnique({
        where: { roomId_userId: { roomId: room.id, userId: user.id } },
      });
      const effective = permission && permission.expiresAt > new Date() ? permission : null;
      if (
        effective?.invited === false ||
        (room.visibility === 'invite' &&
          (!effective?.invited ||
            !(await tx.friendship.findFirst({
              where: { ...orderedPair(room.hostUserId, user.id), acceptedAt: { not: null } },
            }))))
      )
        throw new ApiError(404, 'room.not-found');
      if (room.status !== 'open' || room.members.length >= room.maxPlayers)
        throw new ApiError(HttpStatus.CONFLICT, 'room.full');

      await this.clearWaitingTicket(tx, user.id);
      const taken = new Set(room.members.map((member) => member.seat));
      let seat = 0;
      while (taken.has(seat)) seat += 1;
      await tx.roomMember.create({ data: { roomId: room.id, userId: user.id, seat } });
      await this.audit.record(
        {
          action: 'room.joined',
          actorUserId: user.id,
          targetType: 'room',
          targetId: room.id,
          metadata: { seat },
        },
        tx,
      );

      if (room.manualStart || room.members.length + 1 < room.maxPlayers)
        return { roomId: room.id, code: room.code, seat, sessionId: null };
      const started = await this.#startSession(tx, room.id, room.gameId);
      return { roomId: room.id, code: room.code, seat, sessionId: started };
    }, TRANSACTION_OPTIONS);
  }

  /**
   * A member leaves. In a waiting room the seat is freed (the room closes when it empties and the
   * host role passes to the next member). During a game the authority resigns for the leaver, which
   * ends the game and closes the room. Leaving twice, or a room you are not in, is a 404.
   */
  async leave(
    user: AuthenticatedUser,
    roomId: string,
  ): Promise<{ readonly left: true; readonly forfeited: boolean }> {
    const outcome = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM rooms WHERE id = ${roomId}::uuid FOR UPDATE`;
      const room = await tx.room.findUnique({
        where: { id: roomId },
        include: {
          members: { where: { leftAt: null }, orderBy: { seat: 'asc' } },
          sessions: { select: { id: true, status: true }, orderBy: { createdAt: 'desc' }, take: 1 },
        },
      });
      const member = room?.members.find((candidate) => candidate.userId === user.id);
      if (!room || !member) throw new ApiError(HttpStatus.NOT_FOUND, 'room.not-found');
      const now = new Date();
      const membership = { roomId_userId: { roomId, userId: user.id } };
      if (room.status === 'open') await tx.roomMember.delete({ where: membership });
      else await tx.roomMember.update({ where: membership, data: { leftAt: now } });
      const remaining = room.members.filter((candidate) => candidate.userId !== user.id);
      if (room.status === 'open') {
        if (remaining.length === 0) {
          await tx.room.update({ where: { id: roomId }, data: { status: 'closed', closedAt: now } });
        } else if (room.hostUserId === user.id) {
          await tx.room.update({
            where: { id: roomId },
            data: { hostUserId: remaining[0]?.userId ?? user.id },
          });
        }
      }
      await this.audit.record(
        {
          action: 'room.left',
          actorUserId: user.id,
          targetType: 'room',
          targetId: roomId,
          metadata: { seat: member.seat },
        },
        tx,
      );
      const session = room.sessions[0];
      return room.status === 'in_game' && session?.status === 'active'
        ? { sessionId: session.id, seat: member.seat }
        : null;
    }, TRANSACTION_OPTIONS);
    // Outside the room transaction: the authority serializes work per session and writes its own.
    const forfeited = outcome
      ? await this.authority.forfeit(outcome.sessionId, outcome.seat, Date.now())
      : false;
    return { left: true, forfeited };
  }

  /** Room state for one of its members. */
  async view(user: AuthenticatedUser, roomId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      include: {
        members: {
          where: { leftAt: null },
          orderBy: { seat: 'asc' },
          include: { user: { select: { profile: { select: { displayName: true } } } } },
        },
        sessions: { select: { id: true, status: true }, orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    // Non-members get the same answer as for a missing room: room ids must not be probeable.
    if (!room?.members.some((member) => member.userId === user.id))
      throw new ApiError(HttpStatus.NOT_FOUND, 'room.not-found');
    return {
      roomId: room.id,
      code: room.code,
      gameId: room.gameId,
      status: room.status === 'open' && room.expiresAt <= new Date() ? 'closed' : room.status,
      isHost: room.hostUserId === user.id,
      manualStart: room.manualStart,
      visibility: room.visibility,
      expiresAt: room.expiresAt,
      maxPlayers: room.maxPlayers,
      members: room.members.map((member) => ({
        seat: member.seat,
        userId: member.userId,
        ready: member.ready,
        self: member.userId === user.id,
        displayName: member.user.profile?.displayName ?? '',
      })),
      session: room.sessions[0] ?? null,
    };
  }

  async discover(
    userId: string,
    page: { gameId?: string | undefined; after?: string | undefined; limit: number },
  ) {
    const rows = await this.prisma.room.findMany({
      where: {
        visibility: 'public',
        status: 'open',
        expiresAt: { gt: new Date() },
        game: { enabled: true },
        ...(page.gameId ? { gameId: page.gameId } : {}),
        ...(page.after ? { id: { gt: page.after } } : {}),
        permissions: { none: { userId, invited: false, expiresAt: { gt: new Date() } } },
        members: {
          none: {
            leftAt: null,
            user: {
              OR: [
                { blockedUsers: { some: { blockedId: userId } } },
                { blockedBy: { some: { blockerId: userId } } },
              ],
            },
          },
        },
      },
      orderBy: { id: 'asc' },
      take: page.limit + 1,
      select: {
        id: true,
        gameId: true,
        config: true,
        code: true,
        maxPlayers: true,
        expiresAt: true,
        _count: { select: { members: { where: { leftAt: null } } } },
      },
    });
    const rooms = rows.slice(0, page.limit).map((r) => ({
      roomId: r.id,
      spectators: allowsSpectators(r.config),
      gameId: r.gameId,
      code: r.code,
      maxPlayers: r.maxPlayers,
      players: r._count.members,
      expiresAt: r.expiresAt,
    }));
    return { rooms, next: rows.length > page.limit ? rooms.at(-1)?.roomId : null };
  }
  private spectatorFilter(user: AuthenticatedUser): Prisma.RoomWhereInput {
    if (!user.sessionId) throw new ApiError(403, 'forbidden');
    return {
      status: 'in_game',
      visibility: 'public',
      gameId: 'connect-four',
      config: { path: ['spectators'], equals: true },
      members: {
        none: {
          user: {
            OR: [
              { blockedUsers: { some: { blockedId: user.id } } },
              { blockedBy: { some: { blockerId: user.id } } },
            ],
          },
        },
      },
    };
  }
  async watchable(user: AuthenticatedUser) {
    return this.prisma.room.findMany({
      where: this.spectatorFilter(user),
      take: 25,
      orderBy: { id: 'desc' },
      select: { id: true, gameId: true },
    });
  }
  async watch(user: AuthenticatedUser, roomId: string) {
    await this.limits.take('watch:refresh', user.id, 75, 60);
    // Polling rechecks membership blocks, consent and room visibility on every view. A watcher
    // gets no socket membership, seat, legal actions, secret seed or write capability.
    const room = await this.prisma.room.findFirst({
      where: { ...this.spectatorFilter(user), id: roomId },
      select: { sessions: { where: { status: 'active', rated: false }, take: 1, select: { id: true } } },
    });
    const id = room?.sessions[0]?.id;
    if (!id) throw new ApiError(404, 'room.not-found');
    const snapshot = await this.authority.spectatorView(id);
    if (!snapshot) throw new ApiError(404, 'room.not-found');
    return snapshot;
  }
  async mine(userId: string) {
    const members = await this.prisma.roomMember.findMany({
      where: {
        userId,
        leftAt: null,
        room: { OR: [{ status: 'in_game' }, { status: 'open', expiresAt: { gt: new Date() } }] },
      },
      orderBy: { joinedAt: 'desc' },
      take: 50,
      select: {
        seat: true,
        room: { select: { id: true, code: true, gameId: true, sessions: { select: { id: true }, take: 1 } } },
      },
    });
    const grants = await this.prisma.roomPermission.findMany({
      where: {
        userId,
        invited: true,
        expiresAt: { gt: new Date() },
        room: {
          status: 'open',
          expiresAt: { gt: new Date() },
          members: { none: { userId, leftAt: null } },
          host: {
            OR: [
              { lowFriendships: { some: { highId: userId, acceptedAt: { not: null } } } },
              { highFriendships: { some: { lowId: userId, acceptedAt: { not: null } } } },
            ],
          },
        },
      },
      take: 50,
      orderBy: { expiresAt: 'asc' },
      select: { room: { select: { id: true, gameId: true, code: true } } },
    });
    return {
      rooms: members.map(({ room, seat }) => ({
        roomId: room.id,
        code: room.code,
        gameId: room.gameId,
        seat,
        sessionId: room.sessions[0]?.id ?? null,
      })),
      invites: grants.map((g) => g.room),
    };
  }
  async control(user: AuthenticatedUser, roomId: string, cmd: RoomControl) {
    if (cmd.type === 'invite') await this.limits.take('room:invite', user.id, 20, 600);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM rooms WHERE id = ${roomId}::uuid FOR UPDATE`;
      const room = await tx.room.findUnique({
        where: { id: roomId },
        include: { members: { where: { leftAt: null } } },
      });
      if (
        !room ||
        room.status !== 'open' ||
        room.expiresAt <= new Date() ||
        !room.members.some((m) => m.userId === user.id)
      )
        throw new ApiError(404, 'room.not-found');
      if (cmd.type === 'ready') {
        if (!room.manualStart) throw new ApiError(409, 'room.state');
        await tx.roomMember.update({
          where: { roomId_userId: { roomId, userId: user.id } },
          data: { ready: cmd.ready },
        });
        return;
      }
      if (room.hostUserId !== user.id) throw new ApiError(403, 'forbidden');
      if (cmd.type === 'start') {
        if (room.members.length !== room.maxPlayers || !room.members.every((m) => m.ready))
          throw new ApiError(409, 'room.not-ready');
        const ids = room.members.map((member) => member.userId);
        await tx.$queryRaw`SELECT id FROM users WHERE id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))}) ORDER BY id FOR UPDATE`;
        if (await tx.userBlock.count({ where: { blockerId: { in: ids }, blockedId: { in: ids } } })) {
          throw new ApiError(409, 'room.state');
        }
        await this.#startSession(tx, roomId, room.gameId);
      } else if (cmd.type === 'visibility') {
        if (cmd.visibility !== room.visibility)
          await tx.room.update({
            where: { id: roomId },
            data: { visibility: cmd.visibility, config: { spectators: false }, code: generateRoomCode() },
          });
      } else {
        const peer = cmd.peer;
        if (peer === user.id) throw new ApiError(400, 'request.invalid');
        const member = room.members.some((m) => m.userId === peer);
        if (cmd.type === 'invite') {
          await tx.$queryRaw`SELECT id FROM users WHERE id IN (${peer}::uuid, ${user.id}::uuid) ORDER BY id FOR UPDATE`;
          if (
            member ||
            !(await tx.friendship.findFirst({
              where: { ...orderedPair(user.id, peer), acceptedAt: { not: null } },
            })) ||
            (await tx.userBlock.findFirst({ where: blockedPair(user.id, peer) }))
          )
            throw new ApiError(404, 'social.not-found');
          const old = await tx.roomPermission.findUnique({
            where: { roomId_userId: { roomId, userId: peer } },
          });
          if (old?.invited && old.expiresAt > new Date()) return;
        } else if (!member) throw new ApiError(404, 'room.not-found');
        if (cmd.type === 'transfer') {
          await tx.room.update({ where: { id: roomId }, data: { hostUserId: peer } });
        } else {
          if (cmd.type === 'kick')
            await tx.roomMember.delete({ where: { roomId_userId: { roomId, userId: peer } } });
          const data = {
            invited: cmd.type === 'invite',
            expiresAt:
              cmd.type === 'kick'
                ? room.expiresAt
                : new Date(Math.min(room.expiresAt.getTime(), Date.now() + 600_000)),
          };
          await tx.roomPermission.upsert({
            where: { roomId_userId: { roomId, userId: peer } },
            create: { roomId, userId: peer, ...data },
            update: data,
          });
        }
        await tx.notification.create({
          data: { ownerId: peer, actorId: user.id, kind: `room.${cmd.type}`, subjectId: roomId },
        });
      }
      await this.audit.record(
        { action: `room.${cmd.type}`, actorUserId: user.id, targetType: 'room', targetId: roomId },
        tx,
      );
    }, TRANSACTION_OPTIONS);
  }

  private async clearWaitingTicket(tx: Prisma.TransactionClient, userId: string) {
    if (
      await tx.gamePlayer.findFirst({
        where: { userId, session: { source: 'matchmaking', status: 'active' } },
        select: { seat: true },
      })
    )
      throw new ApiError(409, 'queue.in-game');
    await tx.queueTicket.deleteMany({ where: { userId, roomId: null } });
  }

  async matchPair(
    tx: Prisma.TransactionClient,
    gameId: string,
    first: string,
    second: string,
    rated: boolean,
  ) {
    const room = await tx.room.create({
      data: {
        code: generateRoomCode(),
        gameId,
        hostUserId: first,
        maxPlayers: 2,
        members: {
          create: [
            { userId: first, seat: 0 },
            { userId: second, seat: 1 },
          ],
        },
      },
    });
    await this.#startSession(tx, room.id, gameId, 'matchmaking', rated);
    return room.id;
  }

  async #startSession(
    tx: Prisma.TransactionClient,
    roomId: string,
    gameId: string,
    source: 'room' | 'matchmaking' = 'room',
    rated = false,
  ): Promise<string> {
    // Registry lookup only: a database query through the non-transactional client here would wait
    // for a second pooled connection while this transaction holds one. Under load every connection
    // ended up waiting that way (found by SP-07). The game was validated when the room was created.
    const definition = this.games.definition(gameId);
    if (!definition) throw new ApiError(HttpStatus.SERVICE_UNAVAILABLE, 'game.unavailable');
    const members = await tx.roomMember.findMany({
      where: { roomId, leftAt: null },
      orderBy: { seat: 'asc' },
      include: { user: { select: { profile: { select: { displayName: true } } } } },
    });
    const players: GamePlayer[] = members.map((member) => ({
      seat: member.seat,
      ref: member.userId,
      kind: 'human',
      displayName: member.user.profile?.displayName ?? 'player',
    }));
    const sessionId = randomUUID();
    const seed = randomSeed();
    const session = createSession({
      id: sessionId,
      definition,
      config: definition.config.defaults,
      players,
      seed,
      now: Date.now(),
    });
    const checkpoint: Checkpoint = { snapshot: session.snapshot(), seed };
    await tx.gameSession.create({
      data: {
        id: sessionId,
        gameId,
        engineVersion: definition.metadata.engineVersion,
        stateVersion: definition.serializer.stateVersion,
        roomId,
        source,
        rated,
        status: 'active',
        config: session.config as Prisma.InputJsonValue,
        seedCommitment: seedCommitment(sessionId, seed),
        lastSeq: 0,
        checkpointSeq: 0,
        checkpoint: checkpoint as unknown as Prisma.InputJsonValue,
        players: {
          create: players.map((player) => ({
            seat: player.seat,
            userId: player.ref,
            reconnectUntil: new Date(Date.now() + 120_000),
            kind: 'human' as const,
            displayName: player.displayName,
          })),
        },
      },
    });
    await tx.room.update({ where: { id: roomId }, data: { status: 'in_game' } });
    await this.audit.record(
      { action: 'session.started', targetType: 'session', targetId: sessionId, metadata: { gameId, roomId } },
      tx,
    );
    return sessionId;
  }
}

import { randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { createSession, randomSeed, seedCommitment, type GamePlayer } from '@patriki/game-sdk';
import { generateRoomCode, normalizeRoomCode } from '@patriki/protocol';
import type { AuthenticatedUser } from '../../auth/auth.guard.js';
import { ApiError } from '../../common/errors.js';
import { AuditService } from '../../database/audit.service.js';
import { PrismaService } from '../../database/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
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

/**
 * Private rooms joined with a room code. When the last seat is taken, the server creates the
 * authoritative session in the same transaction, so a room never starts twice.
 */
@Injectable()
export class RoomsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly games: GamesService,
    private readonly audit: AuditService,
  ) {}

  async create(user: AuthenticatedUser, gameId: string): Promise<RoomJoinResult> {
    const definition = await this.games.playable(gameId);
    for (let attempt = 1; attempt <= CODE_ATTEMPTS; attempt += 1) {
      const code = generateRoomCode();
      try {
        const room = await this.prisma.$transaction(async (tx) => {
          const created = await tx.room.create({
            data: {
              code,
              gameId,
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

  async join(user: AuthenticatedUser, rawCode: string): Promise<RoomJoinResult> {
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
      if (existing) return { roomId: room.id, code: room.code, seat: existing.seat, sessionId };
      if (room.status === 'closed') throw new ApiError(HttpStatus.NOT_FOUND, 'room.not-found');
      if (room.status !== 'open' || room.members.length >= room.maxPlayers)
        throw new ApiError(HttpStatus.CONFLICT, 'room.full');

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

      if (room.members.length + 1 < room.maxPlayers)
        return { roomId: room.id, code: room.code, seat, sessionId: null };
      const started = await this.#startSession(tx, room.id, room.gameId);
      return { roomId: room.id, code: room.code, seat, sessionId: started };
    }, TRANSACTION_OPTIONS);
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
      status: room.status,
      maxPlayers: room.maxPlayers,
      members: room.members.map((member) => ({
        seat: member.seat,
        displayName: member.user.profile?.displayName ?? '',
      })),
      session: room.sessions[0] ?? null,
    };
  }

  async #startSession(tx: Prisma.TransactionClient, roomId: string, gameId: string): Promise<string> {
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
        source: 'room',
        rated: false,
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

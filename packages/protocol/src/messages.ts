/**
 * Session protocol v1 (docs/HYBRID_NETWORKING.md §3). The same logical messages are used by every
 * mode: Socket.IO events online, `{ t, d }` JSON text frames on LAN, in-process calls offline.
 * Every inbound message is validated with these schemas before an authority looks at it.
 */
import { z } from 'zod';
import { LIMITS, utf8Length } from './limits.js';

export const PROTOCOL_VERSION = 1;

export const sessionIdSchema = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);
export const actionIdSchema = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);
export const seqSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const seatSchema = z.number().int().min(0).max(31);
/**
 * Control characters, bidi embeddings/overrides/isolates and invisible formatting characters
 * (SECURITY.md S-H6). ZWNJ (U+200C) and ZWJ (U+200D) stay allowed: Persian text needs them.
 */
const FORBIDDEN_NAME_CHARACTERS =
  // eslint-disable-next-line no-control-regex -- rejecting control characters is the purpose
  /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b\u200e\u200f\u2028-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/u;

/** Display names: NFC-normalized, trimmed, 1–32 characters, no hidden or direction-changing characters. */
export const displayNameSchema = z
  .string()
  .max(LIMITS.displayNameMaxLength * 4)
  .transform((value) => value.normalize('NFC').trim())
  .pipe(
    z
      .string()
      .min(1)
      .max(LIMITS.displayNameMaxLength)
      .refine((value) => !FORBIDDEN_NAME_CHARACTERS.test(value), {
        message: 'Display names cannot contain control, direction or invisible characters',
      }),
  );
export const gameIdSchema = z
  .string()
  .regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/)
  .max(64);

/** A game action is an object with a string `type`; its own fields are validated by the game. */
export const actionPayloadSchema = z
  .object({ type: z.string().min(1).max(64) })
  .catchall(z.unknown())
  .refine((value) => utf8Length(JSON.stringify(value)) <= LIMITS.actionPayloadMaxBytes, {
    message: `Action payload exceeds ${LIMITS.actionPayloadMaxBytes} bytes`,
  });

// ---------------------------------------------------------------------------------------------
// Client → authority
// ---------------------------------------------------------------------------------------------

export const helloSchema = z
  .object({
    protocolVersion: z.number().int().min(1),
    appVersion: z.string().max(32),
    platform: z.enum(['web', 'windows', 'macos', 'linux', 'android', 'ios', 'test']),
    profile: z.object({ localId: z.string().min(8).max(64), displayName: displayNameSchema }).strict(),
    joinToken: z
      .string()
      .regex(/^[A-Za-z0-9_-]{16,128}$/)
      .optional(),
    roomCode: z
      .string()
      .regex(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/)
      .optional(),
    resumeToken: z
      .string()
      .regex(/^[A-Za-z0-9_-]{16,128}$/)
      .optional(),
  })
  .strict();

export const joinSchema = z.object({ sessionId: sessionIdSchema, lastSeq: seqSchema.optional() }).strict();

export const actionEnvelopeSchema = z
  .object({
    sessionId: sessionIdSchema,
    actionId: actionIdSchema,
    baseSeq: seqSchema,
    action: actionPayloadSchema,
  })
  .strict();

export const resyncSchema = z.object({ sessionId: sessionIdSchema, lastSeq: seqSchema }).strict();
export const pingSchema = z.object({ sentAt: z.number().int().min(0) }).strict();

export const clientMessageSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('hello'), d: helloSchema }).strict(),
  z.object({ t: z.literal('session.join'), d: joinSchema }).strict(),
  z.object({ t: z.literal('session.action'), d: actionEnvelopeSchema }).strict(),
  z.object({ t: z.literal('session.resync'), d: resyncSchema }).strict(),
  z.object({ t: z.literal('ping'), d: pingSchema }).strict(),
]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;
export type ClientMessageType = ClientMessage['t'];
export type ActionEnvelopeMessage = z.infer<typeof actionEnvelopeSchema>;
export type Hello = z.infer<typeof helloSchema>;

// ---------------------------------------------------------------------------------------------
// Authority → client
// ---------------------------------------------------------------------------------------------

const jsonSchema: z.ZodType<unknown> = z.unknown();

export const playerInfoSchema = z
  .object({ seat: seatSchema, displayName: displayNameSchema, kind: z.enum(['human', 'ai']) })
  .strict();

export const resultSchema = z
  .object({
    outcome: z.enum(['decisive', 'draw', 'aborted']),
    placements: z.array(
      z.object({ seat: seatSchema, rank: z.number().int().min(1), score: z.number().optional() }).strict(),
    ),
    reasonKey: z.string().max(128),
    stats: z.record(z.string(), jsonSchema).optional(),
  })
  .strict();

export const sessionStatusSchema = z.enum(['active', 'finished', 'aborted']);
export const activeSeatsSchema = z.array(seatSchema).max(32);

export const welcomeSchema = z
  .object({
    peerId: z.string().min(8).max(64),
    resumeToken: z.string().min(16).max(128),
    hostName: displayNameSchema,
    sessionId: sessionIdSchema,
    gameId: gameIdSchema,
    seat: seatSchema.nullable(),
  })
  .strict();

export const snapshotSchema = z
  .object({
    sessionId: sessionIdSchema,
    gameId: gameIdSchema,
    engineVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
    seq: seqSchema,
    view: jsonSchema,
    players: z.array(playerInfoSchema),
    yourSeat: seatSchema.nullable(),
    status: sessionStatusSchema,
    result: resultSchema.nullable(),
    /** Seats whose input the authority is waiting for (public information). */
    activeSeats: activeSeatsSchema,
  })
  .strict();

export const ackSchema = z.object({ actionId: actionIdSchema, seq: seqSchema }).strict();
export const rejectSchema = z
  .object({
    actionId: z.string().max(64),
    code: z.string().max(64),
    params: z.record(z.string(), jsonSchema).optional(),
  })
  .strict();

export const eventBatchSchema = z
  .object({
    seq: seqSchema,
    at: z.number().int().min(0),
    events: z.array(z.object({ type: z.string().max(64) }).catchall(z.unknown())),
  })
  .strict();

export const eventsSchema = z
  .object({
    sessionId: sessionIdSchema,
    batches: z.array(eventBatchSchema).min(1),
    /** View and active seats after the last batch. */
    view: jsonSchema,
    activeSeats: activeSeatsSchema,
  })
  .strict();

export const presenceSchema = z
  .object({
    sessionId: sessionIdSchema,
    seat: seatSchema,
    status: z.enum(['connected', 'disconnected', 'left']),
    graceEndsAt: z.number().int().optional(),
  })
  .strict();

export const endedSchema = z
  .object({ sessionId: sessionIdSchema, result: resultSchema.nullable(), verified: z.boolean() })
  .strict();

export const errorSchema = z
  .object({ code: z.string().max(64), retryable: z.boolean(), message: z.string().max(256).optional() })
  .strict();

export const serverMessageSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('welcome'), d: welcomeSchema }).strict(),
  z.object({ t: z.literal('session.snapshot'), d: snapshotSchema }).strict(),
  z.object({ t: z.literal('session.ack'), d: ackSchema }).strict(),
  z.object({ t: z.literal('session.reject'), d: rejectSchema }).strict(),
  z.object({ t: z.literal('session.events'), d: eventsSchema }).strict(),
  z.object({ t: z.literal('session.presence'), d: presenceSchema }).strict(),
  z.object({ t: z.literal('session.ended'), d: endedSchema }).strict(),
  z.object({ t: z.literal('pong'), d: pingSchema }).strict(),
  z.object({ t: z.literal('error'), d: errorSchema }).strict(),
]);
export type ServerMessage = z.infer<typeof serverMessageSchema>;
export type ServerMessageType = ServerMessage['t'];
export type SnapshotMessage = z.infer<typeof snapshotSchema>;
export type EventsMessage = z.infer<typeof eventsSchema>;
export type ResultMessage = z.infer<typeof resultSchema>;
export type PlayerInfo = z.infer<typeof playerInfoSchema>;

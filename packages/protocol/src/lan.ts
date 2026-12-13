/** LAN lobby v1. These frames are deliberately not accepted by the online Socket.IO gateway. */
import { z } from 'zod';
import { displayNameSchema, gameIdSchema, seatSchema } from './messages.js';
import { LIMITS, utf8Length } from './limits.js';

export const directionSchema = z.enum(['up', 'down', 'left', 'right']);
export type LanDirection = z.infer<typeof directionSchema>;
const commands = z.discriminatedUnion('t', [
  z.object({ t: z.literal('lan.ready'), ready: z.boolean() }).strict(),
  z.object({ t: z.literal('lan.leave') }).strict(),
  z.object({ t: z.literal('lan.steer'), dir: directionSchema }).strict(),
]);
const member = z
  .object({ seat: seatSchema, name: displayNameSchema, ready: z.boolean(), connected: z.boolean() })
  .strict();
const lobby = z
  .object({
    t: z.literal('lan.lobby'),
    gameId: gameIdSchema,
    phase: z.enum(['waiting', 'playing', 'closed']),
    min: z.number().int().min(2).max(4),
    max: z.number().int().min(2).max(4),
    members: z.array(member).max(4),
  })
  .strict();
export type LanLobby = z.infer<typeof lobby>;
function bounded(text: string): unknown {
  if (text.length > LIMITS.lanFrameMaxBytes || utf8Length(text) > LIMITS.lanFrameMaxBytes) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}
export const parseLanControl = (text: string) => commands.safeParse(bounded(text));
export const parseLanLobby = (text: string) => lobby.safeParse(bounded(text));

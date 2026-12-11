import { z } from 'zod';

export const visibility = z.enum(['private', 'public', 'invite']);
export const controls = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready'), ready: z.boolean() }).strict(),
  z.object({ type: z.literal('start') }).strict(),
  z.object({ type: z.literal('transfer'), peer: z.uuid() }).strict(),
  z.object({ type: z.literal('kick'), peer: z.uuid() }).strict(),
  z.object({ type: z.literal('invite'), peer: z.uuid() }).strict(),
  z.object({ type: z.literal('visibility'), visibility }).strict(),
]);
export type RoomControl = z.output<typeof controls>;

import { z } from 'zod';

/** Board size: 7, 9 or 11. */
export const configSchema = z.object({ size: z.union([z.literal(7), z.literal(9), z.literal(11)]) }).strict();

export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('place'), cell: z.number().int().min(0).max(120) }).strict(),
  z.object({ type: z.literal('swap') }).strict(),
]);

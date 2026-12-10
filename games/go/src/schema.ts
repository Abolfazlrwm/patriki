import { z } from 'zod';

/** Board size: 9 or 13. */
export const configSchema = z.object({ size: z.union([z.literal(9), z.literal(13)]) }).strict();

export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('place'), point: z.number().int().min(0).max(168) }).strict(),
  z.object({ type: z.literal('pass') }).strict(),
]);

import { z } from 'zod';

/** Number of pairs: 8 (4×4), 12 (4×6) or 18 (6×6). */
export const configSchema = z
  .object({ pairs: z.union([z.literal(8), z.literal(12), z.literal(18)]) })
  .strict();

export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('flip'), card: z.number().int().min(0).max(35) }).strict(),
  z.object({ type: z.literal('continue') }).strict(),
]);

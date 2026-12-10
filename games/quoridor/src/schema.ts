import { z } from 'zod';

export const configSchema = z.object({}).strict();

/** Move the pawn to square 0–80, or place a horizontal/vertical wall in slot 0–63. */
export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('move'), to: z.number().int().min(0).max(80) }).strict(),
  z
    .object({
      type: z.literal('wall'),
      orientation: z.enum(['h', 'v']),
      slot: z.number().int().min(0).max(63),
    })
    .strict(),
]);

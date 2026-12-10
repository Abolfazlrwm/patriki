import { z } from 'zod';

export const configSchema = z.object({}).strict();

/** Squares are 0–63 from a8 (top-left) to h1. `promotion` is required when a pawn reaches the last rank. */
export const actionSchema = z
  .object({
    type: z.literal('move'),
    from: z.number().int().min(0).max(63),
    to: z.number().int().min(0).max(63),
    promotion: z.enum(['q', 'r', 'b', 'n']).optional(),
  })
  .strict();

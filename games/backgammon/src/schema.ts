import { z } from 'zod';

export const configSchema = z.object({}).strict();

/** Move one checker from the bar or a point (0–23) using one of the remaining dice. */
export const actionSchema = z
  .object({
    type: z.literal('move'),
    from: z.union([z.literal('bar'), z.number().int().min(0).max(23)]),
    die: z.number().int().min(1).max(6),
  })
  .strict();

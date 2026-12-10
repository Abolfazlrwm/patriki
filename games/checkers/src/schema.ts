import { z } from 'zod';

export const configSchema = z.object({}).strict();

/**
 * One complete move: the starting square followed by every landing square (several for a multi-jump).
 * Squares are 0–63, row by row from the top-left; only dark squares are used.
 */
export const actionSchema = z
  .object({ type: z.literal('move'), path: z.array(z.number().int().min(0).max(63)).min(2).max(10) })
  .strict();

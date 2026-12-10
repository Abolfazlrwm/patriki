import { z } from 'zod';

export const configSchema = z.object({}).strict();

/** Place a disc on square 0..63 (a8 = 0 at the top-left, row by row). Passing is automatic. */
export const actionSchema = z
  .object({ type: z.literal('place'), cell: z.number().int().min(0).max(63) })
  .strict();

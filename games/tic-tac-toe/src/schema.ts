import { z } from 'zod';

export const configSchema = z.object({}).strict();

/** Mark one of the nine cells (0 = top-left, row by row). */
export const actionSchema = z
  .object({ type: z.literal('mark'), cell: z.number().int().min(0).max(8) })
  .strict();

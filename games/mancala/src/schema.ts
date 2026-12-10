import { z } from 'zod';

export const configSchema = z.object({}).strict();

/** Sow the seeds of one of your six pits (0–5, counted from your left). */
export const actionSchema = z
  .object({ type: z.literal('sow'), pit: z.number().int().min(0).max(5) })
  .strict();

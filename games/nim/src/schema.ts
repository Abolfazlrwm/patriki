import { z } from 'zod';

/** Pile sizes at the start (1–5 piles of 1–15 objects). */
export const configSchema = z
  .object({ piles: z.array(z.number().int().min(1).max(15)).min(1).max(5) })
  .strict();

/** Take `count` objects from pile `pile`. */
export const actionSchema = z
  .object({
    type: z.literal('take'),
    pile: z.number().int().min(0).max(4),
    count: z.number().int().min(1).max(15),
  })
  .strict();

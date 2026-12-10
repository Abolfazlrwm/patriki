import { z } from 'zod';

export const configSchema = z.object({}).strict();

/** Advance one tick: where the paddle should head (0–400, or null to stay) and whether to launch. */
export const actionSchema = z.discriminatedUnion('type', [
  z
    .object({ type: z.literal('tick'), aim: z.number().min(0).max(400).nullable(), launch: z.boolean() })
    .strict(),
]);

import { z } from 'zod';

export const configSchema = z.object({}).strict();

/** Roll the die, or move token 0–3 with the rolled value. */
export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('roll') }).strict(),
  z.object({ type: z.literal('move'), token: z.number().int().min(0).max(3) }).strict(),
]);

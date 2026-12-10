import { z } from 'zod';

export const configSchema = z.object({}).strict();

/** Play a card (0–51; an eight also names the next suit 0–3), draw from the stock, or pass. */
export const actionSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('play'),
      card: z.number().int().min(0).max(51),
      suit: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).optional(),
    })
    .strict(),
  z.object({ type: z.literal('draw') }).strict(),
  z.object({ type: z.literal('pass') }).strict(),
]);

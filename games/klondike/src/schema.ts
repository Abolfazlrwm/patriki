import { z } from 'zod';

/** Turn one or three cards from the stock at a time. */
export const configSchema = z.object({ draw: z.union([z.literal(1), z.literal(3)]) }).strict();

const tableau = ['t0', 't1', 't2', 't3', 't4', 't5', 't6'] as const;

/** Draw from the stock, move cards (from the waste, a column or a foundation), or collect to the foundations. */
export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('draw') }).strict(),
  z
    .object({
      type: z.literal('move'),
      from: z.enum(['w', ...tableau, 'f0', 'f1', 'f2', 'f3']),
      to: z.enum([...tableau, 'f']),
      count: z.number().int().min(1).max(13),
    })
    .strict(),
  z.object({ type: z.literal('auto') }).strict(),
]);

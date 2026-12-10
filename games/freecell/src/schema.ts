import { z } from 'zod';

export const configSchema = z.object({}).strict();

const columns = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'] as const;

/** Move cards from a column or free cell to a column, a free cell or the foundations; or collect. */
export const actionSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('move'),
      from: z.enum([...columns, 'r0', 'r1', 'r2', 'r3']),
      to: z.enum([...columns, 'r', 'f']),
      count: z.number().int().min(1).max(13),
    })
    .strict(),
  z.object({ type: z.literal('auto') }).strict(),
]);

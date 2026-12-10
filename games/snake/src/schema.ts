import { z } from 'zod';

export const configSchema = z.object({}).strict();

/** Advance one tick, applying the turns (snake 0–1, direction) made since the previous tick. */
export const actionSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('tick'),
      turns: z
        .array(
          z
            .object({ snake: z.number().int().min(0).max(1), dir: z.enum(['up', 'down', 'left', 'right']) })
            .strict(),
        )
        .max(2),
    })
    .strict(),
]);

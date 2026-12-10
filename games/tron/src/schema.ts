import { z } from 'zod';

/** Match length: best of 1, 3 or 5 rounds. */
export const configSchema = z
  .object({ rounds: z.union([z.literal(1), z.literal(3), z.literal(5)]) })
  .strict();

/** Advance one tick, applying the turns (cycle 0–1, direction) made since the previous tick. */
export const actionSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('tick'),
      turns: z
        .array(
          z
            .object({ cycle: z.number().int().min(0).max(1), dir: z.enum(['up', 'down', 'left', 'right']) })
            .strict(),
        )
        .max(2),
    })
    .strict(),
]);

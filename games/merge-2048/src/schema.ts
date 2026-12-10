import { z } from 'zod';

/** Target tile: 512 (quick), 2048 (classic) or 4096 (long). */
export const configSchema = z
  .object({ target: z.union([z.literal(512), z.literal(2048), z.literal(4096)]) })
  .strict();

export const actionSchema = z
  .object({ type: z.literal('slide'), direction: z.enum(['up', 'down', 'left', 'right']) })
  .strict();

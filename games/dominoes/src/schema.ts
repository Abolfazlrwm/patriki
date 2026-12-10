import { z } from 'zod';

export const configSchema = z.object({}).strict();

/** Play tile 0–27 (double-six set) on the left or right end, draw from the boneyard, or pass. */
export const actionSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('play'),
      tile: z.number().int().min(0).max(27),
      end: z.enum(['left', 'right']),
    })
    .strict(),
  z.object({ type: z.literal('draw') }).strict(),
  z.object({ type: z.literal('pass') }).strict(),
]);

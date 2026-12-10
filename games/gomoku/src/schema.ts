import { z } from 'zod';
import { CELLS } from './engine/board.js';

export const configSchema = z.object({}).strict();

/** Place a stone on an empty intersection (0 = top-left, row by row on the 15×15 board). */
export const actionSchema = z
  .object({
    type: z.literal('place'),
    cell: z
      .number()
      .int()
      .min(0)
      .max(CELLS - 1),
  })
  .strict();

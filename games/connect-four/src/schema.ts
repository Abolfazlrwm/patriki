import { z } from 'zod';
import { COLUMNS } from './engine/board.js';

/** v1 has no options; unknown keys are rejected so future options cannot be smuggled in. */
export const configSchema = z.object({}).strict();

/** The only game action. Core actions (resign) are handled by the SDK runtime. */
export const actionSchema = z
  .object({
    type: z.literal('drop'),
    column: z
      .number()
      .int()
      .min(0)
      .max(COLUMNS - 1),
  })
  .strict();

/** Serialized state, version 1: the ordered list of columns played. */
export const serializedStateSchema = z
  .object({
    v: z.literal(1),
    moves: z
      .array(
        z
          .number()
          .int()
          .min(0)
          .max(COLUMNS - 1),
      )
      .max(42),
  })
  .strict();

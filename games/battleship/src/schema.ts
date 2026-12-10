import { z } from 'zod';

export const configSchema = z.object({}).strict();

/**
 * Placement phase: `shuffle` re-deals your fleet at random (up to 20 times), `ready` locks it.
 * Battle phase: `fire` at a cell 0–99 of the opponent's grid (row by row from the top-left).
 */
export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('shuffle') }).strict(),
  z.object({ type: z.literal('ready') }).strict(),
  z.object({ type: z.literal('fire'), cell: z.number().int().min(0).max(99) }).strict(),
]);

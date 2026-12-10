import { z } from 'zod';

/** Number of clues: 40 (easy), 32 (medium) or 26 (hard). */
export const configSchema = z
  .object({ clues: z.union([z.literal(40), z.literal(32), z.literal(26)]) })
  .strict();

const cell = z.number().int().min(0).max(80);
export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('place'), cell, digit: z.number().int().min(1).max(9) }).strict(),
  z.object({ type: z.literal('clear'), cell }).strict(),
]);

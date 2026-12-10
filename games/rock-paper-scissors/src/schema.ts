import { z } from 'zod';

/** Match length: the first player to win a majority of `bestOf` rounds wins (ties are replayed). */
export const configSchema = z
  .object({ bestOf: z.union([z.literal(1), z.literal(3), z.literal(5)]) })
  .strict();

export const CHOICES = ['rock', 'paper', 'scissors'] as const;
export const actionSchema = z.object({ type: z.literal('choose'), choice: z.enum(CHOICES) }).strict();

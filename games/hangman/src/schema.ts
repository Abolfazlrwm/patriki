import { z } from 'zod';

export const configSchema = z.object({}).strict();

/** Seat 0 sets the secret word (validated by the rules); seat 1 guesses one letter at a time. */
export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('set-word'), word: z.string().min(1).max(40) }).strict(),
  z.object({ type: z.literal('guess'), letter: z.string().min(1).max(2) }).strict(),
]);

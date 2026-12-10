import { z } from 'zod';

/** Classic: 6 colours, 4 pegs, 10 guesses. Hard: 8 colours, 5 pegs, 12 guesses. */
export const configSchema = z
  .object({
    colors: z.union([z.literal(6), z.literal(8)]),
    pegs: z.union([z.literal(4), z.literal(5)]),
    maxGuesses: z.number().int().min(6).max(12),
  })
  .strict();

const code = z.array(z.number().int().min(0).max(7)).min(4).max(5);
export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('set'), code }).strict(),
  z.object({ type: z.literal('guess'), code }).strict(),
]);

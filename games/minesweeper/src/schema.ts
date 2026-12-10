import { z } from 'zod';

/** Board size and mine count (presets: beginner 9×9/10, intermediate 16×16/40, expert 16×30/99). */
export const configSchema = z
  .object({
    rows: z.number().int().min(5).max(24),
    columns: z.number().int().min(5).max(30),
    mines: z.number().int().min(1).max(711),
  })
  .strict()
  .refine((config) => config.mines <= config.rows * config.columns - 9, { message: 'Too many mines' });

const cell = z.number().int().min(0).max(719);
export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('reveal'), cell }).strict(),
  z.object({ type: z.literal('flag'), cell }).strict(),
  z.object({ type: z.literal('chord'), cell }).strict(),
]);

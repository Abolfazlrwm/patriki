import { z } from 'zod';

/** Target score: 50 (quick) or 100 (standard). */
export const configSchema = z.object({ target: z.union([z.literal(50), z.literal(100)]) }).strict();

/** Pass three cards (0–51), or play one card. */
export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('pass'), cards: z.array(z.number().int().min(0).max(51)).length(3) }).strict(),
  z.object({ type: z.literal('play'), card: z.number().int().min(0).max(51) }).strict(),
]);

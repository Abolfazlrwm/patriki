import { z } from 'zod';

/** Board size in boxes (2–6 by 2–6). */
export const configSchema = z
  .object({ rows: z.number().int().min(2).max(6), columns: z.number().int().min(2).max(6) })
  .strict();

/** Draw one line. Horizontal lines are numbered first (row by row), then vertical lines. */
export const actionSchema = z
  .object({ type: z.literal('line'), line: z.number().int().min(0).max(83) })
  .strict();

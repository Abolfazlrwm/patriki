/**
 * Nim AI. Expert always plays the winning strategy: leave a position whose nim-sum (XOR of all
 * piles) is zero; when no such move exists it takes one object to prolong the game. Hard follows
 * the strategy 90% of the time, medium 60%, and easy plays random legal moves.
 */
import { aiRandom, type Difficulty, type GameAI, type GameAIFactory } from '@patriki/game-sdk';
import type { NimAction, NimView } from '../engine/rules.js';

const ACCURACY: Record<Difficulty, number> = { easy: 0, medium: 0.6, hard: 0.9, expert: 1 };

export const nimSum = (piles: readonly number[]): number => piles.reduce((sum, pile) => sum ^ pile, 0);

/** A move that leaves nim-sum zero, if one exists. */
export function winningMove(piles: readonly number[]): NimAction | null {
  const sum = nimSum(piles);
  if (sum === 0) return null;
  for (const [pile, size] of piles.entries()) {
    const target = size ^ sum;
    if (target < size) return { type: 'take', pile, count: size - target };
  }
  return null;
}

export function chooseMove(view: NimView, difficulty: Difficulty, seed: number): NimAction {
  const random = aiRandom(seed);
  const open = view.piles.flatMap((size, pile) => (size > 0 ? [pile] : []));
  if (open.length === 0) throw new Error('No legal move');
  const smart = random() < ACCURACY[difficulty] ? winningMove(view.piles) : null;
  if (smart) return smart;
  const pile = open[Math.floor(random() * open.length)] ?? open[0] ?? 0;
  const size = view.piles[pile] ?? 1;
  const count = difficulty === 'easy' ? 1 + Math.floor(random() * size) : 1;
  return { type: 'take', pile, count };
}

export function createAI(difficulty: Difficulty): GameAI<NimView, NimAction> {
  return {
    chooseAction: (request) =>
      request.signal?.aborted
        ? Promise.reject(new Error('AI request was cancelled'))
        : Promise.resolve(chooseMove(request.observation, difficulty, request.seed)),
  };
}

export const aiFactory: GameAIFactory<NimView, NimAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};

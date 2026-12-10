/**
 * Memory Match AI (documented strategy). It plays like a person with imperfect memory: every card
 * that has been shown is remembered with a probability that depends on the level (easy 25 %,
 * medium 50 %, hard 80 %, expert 100 %), decided afresh on each move from the move seed.
 * - With a known pair in memory it turns over that pair.
 * - With one card face up it turns over its remembered partner, otherwise a card never seen yet
 *   (which reveals new information), otherwise any remaining card.
 * - After a miss it continues (the cards turn back).
 * It only reads its view: face-up symbols and the symbols of cards already shown to everyone.
 */
import { aiRandom, type Difficulty, type GameAI, type GameAIFactory } from '@patriki/game-sdk';
import type { MemoryMatchAction, MemoryMatchView } from '../engine/rules.js';

const RECALL: Readonly<Record<Difficulty, number>> = { easy: 0.25, medium: 0.5, hard: 0.8, expert: 1 };

export function chooseAction(view: MemoryMatchView, difficulty: Difficulty, seed: number): MemoryMatchAction {
  if (view.phase === 'review') return { type: 'continue' };
  const random = aiRandom(seed);
  const inPlay = view.cards.flatMap((card, index) => (card.state === 'down' ? [index] : []));
  const up = view.cards.flatMap((card, index) => (card.state === 'up' ? [index] : []));
  const memory = new Map<number, number>();
  for (const [key, symbol] of Object.entries(view.seen)) {
    const card = Number(key);
    if (view.cards[card]?.state === 'down' && random() < RECALL[difficulty]) memory.set(card, symbol);
  }
  const unseen = inPlay.filter((card) => !(card in view.seen));
  const anyOf = (cards: readonly number[]) => cards[Math.floor(random() * cards.length)] ?? inPlay[0] ?? 0;
  const firstUp = up[0];
  if (firstUp !== undefined) {
    const symbol = view.cards[firstUp]?.symbol;
    const partner = [...memory].find(([card, s]) => s === symbol && card !== firstUp)?.[0];
    if (partner !== undefined) return { type: 'flip', card: partner };
    return { type: 'flip', card: anyOf(unseen.length > 0 ? unseen : inPlay) };
  }
  const bySymbol = new Map<number, number[]>();
  for (const [card, symbol] of memory) bySymbol.set(symbol, [...(bySymbol.get(symbol) ?? []), card]);
  const known = [...bySymbol.values()].find((cards) => cards.length >= 2);
  if (known?.[0] !== undefined) return { type: 'flip', card: known[0] };
  return { type: 'flip', card: anyOf(unseen.length > 0 ? unseen : inPlay) };
}

export function createAI(difficulty: Difficulty): GameAI<MemoryMatchView, MemoryMatchAction> {
  return {
    chooseAction: (request) =>
      request.signal?.aborted
        ? Promise.reject(new Error('AI request was cancelled'))
        : Promise.resolve(chooseAction(request.observation, difficulty, request.seed)),
  };
}

export const aiFactory: GameAIFactory<MemoryMatchView, MemoryMatchAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};

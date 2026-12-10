/**
 * Mastermind code-breaker AI (documented strategy). It only sees its own view: the guesses and
 * their black/white scores, never the secret.
 * - easy: a random code, but it repeats no earlier guess;
 * - medium: a random code that is consistent with every score so far (it could be the secret);
 * - hard: among the consistent codes (a sample when there are many), the one whose worst-case
 *   score group is smallest (Knuth's minimax idea, restricted to consistent guesses);
 * - expert: the same minimax over a larger sample that also includes inconsistent probe codes,
 *   which can split the remaining codes better. 6 colours × 4 pegs is always solved in at most
 *   7 guesses by hard and expert in the tests.
 * If it is the code-maker's turn (two-player game with the AI setting the code) it picks a random code.
 */
import { aiRandom, type Difficulty, type GameAI, type GameAIFactory } from '@patriki/game-sdk';
import { allCodes, score, type MastermindAction, type MastermindView } from '../engine/rules.js';

const key = (code: readonly number[]) => code.join(',');

export function consistentCodes(
  view: MastermindView,
  universe: readonly (readonly number[])[],
): (readonly number[])[] {
  return universe.filter((candidate) =>
    view.guesses.every((row) => {
      const s = score(candidate, row.code);
      return s.black === row.black && s.white === row.white;
    }),
  );
}

function sample<T>(items: readonly T[], size: number, random: () => number): T[] {
  if (items.length <= size) return [...items];
  const result: T[] = [];
  const used = new Set<number>();
  while (result.length < size) {
    const index = Math.floor(random() * items.length);
    if (used.has(index)) continue;
    used.add(index);
    result.push(items[index] as T);
  }
  return result;
}

/** Size of the largest group of candidates that would share the same score for `guess`. */
function worstCase(guess: readonly number[], candidates: readonly (readonly number[])[]): number {
  const groups = new Map<string, number>();
  let worst = 0;
  for (const candidate of candidates) {
    const s = score(candidate, guess);
    const k = `${s.black}:${s.white}`;
    const count = (groups.get(k) ?? 0) + 1;
    groups.set(k, count);
    if (count > worst) worst = count;
  }
  return worst;
}

export function chooseCode(view: MastermindView, difficulty: Difficulty, seed: number): number[] {
  const random = aiRandom(seed);
  const randomCode = () => Array.from({ length: view.pegs }, () => Math.floor(random() * view.colors));
  if (view.phase === 'setting') return randomCode();
  const tried = new Set(view.guesses.map((row) => key(row.code)));
  if (difficulty === 'easy') {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const code = randomCode();
      if (!tried.has(key(code))) return code;
    }
    return randomCode();
  }
  const universe = allCodes(view.colors, view.pegs);
  const candidates = consistentCodes(view, universe);
  if (candidates.length === 0) return randomCode();
  if (difficulty === 'medium' || candidates.length <= 2)
    return [...(candidates[Math.floor(random() * candidates.length)] ?? candidates[0] ?? randomCode())];
  if (view.guesses.length === 0 && view.pegs === 4) return [0, 0, 1, 1];
  const pool = sample(candidates, difficulty === 'expert' ? 400 : 200, random);
  const probes = difficulty === 'expert' ? sample(universe, 300, random) : [];
  const scored = sample(candidates, 600, random);
  const candidateKeys = new Set(candidates.map(key));
  let best = pool[0] ?? randomCode();
  let bestWorst = Infinity;
  for (const guess of [...pool, ...probes]) {
    const worst = worstCase(guess, scored);
    // Prefer consistent guesses on ties: they can win immediately.
    const better =
      worst < bestWorst ||
      (worst === bestWorst && candidateKeys.has(key(guess)) && !candidateKeys.has(key(best)));
    if (better) {
      best = guess;
      bestWorst = worst;
    }
  }
  return [...best];
}

export function createAI(difficulty: Difficulty): GameAI<MastermindView, MastermindAction> {
  return {
    chooseAction: (request) => {
      if (request.signal?.aborted) return Promise.reject(new Error('AI request was cancelled'));
      const view = request.observation;
      const code = chooseCode(view, difficulty, request.seed);
      return Promise.resolve(view.phase === 'setting' ? { type: 'set', code } : { type: 'guess', code });
    },
  };
}

export const aiFactory: GameAIFactory<MastermindView, MastermindAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};

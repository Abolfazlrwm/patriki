/**
 * Backgammon AI (documented strategy). It enumerates every legal end-of-turn position for the
 * current dice (obeying the use-all-dice rules) and scores each position, then plays the first
 * checker move of the best sequence. Position score, from the mover's point of view:
 * - race: pip-count difference and checkers borne off;
 * - hits: opponent checkers on the bar, own checkers on the bar;
 * - safety: each own blot is weighted by the probability of a direct or combination shot from the
 *   opponent (standard 36-roll table) times the pips that would be lost;
 * - structure: made points, home-board points and the longest prime.
 * Levels: medium scores race, hits and a flat penalty for reachable blots; easy uses the medium score
 * with heavy random noise, so it often misses good moves; hard uses the
 * full score; expert re-ranks the best hard candidates by looking one turn ahead over all 21
 * opponent rolls (expectimax with the opponent's best reply).
 */
import { aiRandom, type Difficulty, type GameAI, type GameAIFactory } from '@patriki/game-sdk';
import {
  countOn,
  pipCount,
  turnOutcomes,
  type BackgammonAction,
  type BackgammonView,
  type Position,
  type Seat,
  type TurnOutcome,
} from '../engine/rules.js';

/** Probability (out of 36) that a checker at distance d can be hit by a single roll. */
const SHOT_ODDS: Readonly<Record<number, number>> = {
  1: 11,
  2: 12,
  3: 14,
  4: 15,
  5: 15,
  6: 17,
  7: 6,
  8: 6,
  9: 5,
  10: 3,
  11: 2,
  12: 3,
  15: 1,
  16: 1,
  18: 1,
  20: 1,
  24: 1,
};
const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);

/** True while some opposing checkers still have to pass each other. */
function contact(position: Position): boolean {
  if (position.bar[0] > 0 || position.bar[1] > 0) return true;
  let lowestDark = 24;
  let highestLight = -1;
  for (let index = 0; index < 24; index += 1) {
    if (countOn(position.points, 1, index) > 0) lowestDark = Math.min(lowestDark, index);
    if (countOn(position.points, 0, index) > 0) highestLight = Math.max(highestLight, index);
  }
  // Light moves down, dark moves up: contact remains while a light checker is above a dark one.
  return highestLight > lowestDark;
}

/** Probability that a blot of `seat` on `index` is hit next turn (approximate, direct shots only). */
function hitChance(position: Position, seat: Seat, index: number): number {
  const opponent = other(seat);
  let miss = 1;
  const distances: number[] = [];
  if (position.bar[opponent] > 0) distances.push(opponent === 1 ? index + 1 : 24 - index);
  for (let source = 0; source < 24; source += 1) {
    if (countOn(position.points, opponent, source) === 0) continue;
    const distance = opponent === 1 ? index - source : source - index;
    if (distance > 0) distances.push(distance);
  }
  for (const distance of new Set(distances)) miss *= 1 - (SHOT_ODDS[distance] ?? 0) / 36;
  return 1 - miss;
}

export function evaluate(position: Position, seat: Seat, level: 'medium' | 'hard'): number {
  const opponent = other(seat);
  const race = pipCount(position, opponent) - pipCount(position, seat);
  let score = race + (position.off[seat] - position.off[opponent]) * 2;
  score += (position.bar[opponent] - position.bar[seat]) * 6;
  if (!contact(position)) return score;
  if (level === 'medium') {
    // Basic safety: a flat penalty for every blot an opposing checker could still reach.
    for (let index = 0; index < 24; index += 1)
      if (countOn(position.points, seat, index) === 1 && hitChance(position, seat, index) > 0) score -= 8;
    return score;
  }
  let run = 0;
  let prime = 0;
  for (let step = 0; step < 24; step += 1) {
    // Walk the board in the seat's direction of travel, from its start to its home.
    const index = seat === 0 ? 23 - step : step;
    const mine = countOn(position.points, seat, index);
    const home = seat === 0 ? index <= 5 : index >= 18;
    if (mine >= 2) {
      score += home ? 4 : 2;
      run += 1;
      prime = Math.max(prime, run);
    } else run = 0;
    if (mine === 1) {
      const lost = seat === 0 ? 24 - index : index + 1;
      score -= hitChance(position, seat, index) * (lost * 0.6 + 6);
    }
  }
  return score + prime * prime * 1.5;
}

function bestByLevel(
  outcomes: readonly TurnOutcome[],
  seat: Seat,
  level: 'medium' | 'hard',
  random: () => number,
  noise: number,
): TurnOutcome[] {
  return outcomes
    .map((outcome) => ({
      outcome,
      score: evaluate(outcome.position, seat, level) + (random() - 0.5) * noise,
    }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.outcome);
}

const ROLLS: readonly (readonly [number, number, number])[] = (() => {
  const rolls: [number, number, number][] = [];
  for (let a = 1; a <= 6; a += 1) for (let b = a; b <= 6; b += 1) rolls.push([a, b, a === b ? 1 : 2]);
  return rolls;
})();

/** Expected score for `seat` after the opponent's best reply to every possible roll. */
function lookahead(position: Position, seat: Seat): number {
  const opponent = other(seat);
  let total = 0;
  for (const [a, b, weight] of ROLLS) {
    const replies = turnOutcomes(position, opponent, a === b ? [a, a, a, a] : [a, b]);
    let worst = evaluate(position, seat, 'hard');
    if (replies.length > 0)
      worst = Math.min(...replies.map((reply) => evaluate(reply.position, seat, 'hard')));
    total += worst * weight;
  }
  return total / 36;
}

export function chooseAction(
  view: BackgammonView,
  seat: Seat,
  difficulty: Difficulty,
  seed: number,
): BackgammonAction {
  const outcomes = turnOutcomes(view, seat, view.dice);
  if (outcomes.length === 0 || view.turn !== seat)
    throw new Error('backgammon AI asked to move without a legal move');
  const random = aiRandom(seed);
  let ranked: TurnOutcome[];
  if (difficulty === 'easy') ranked = bestByLevel(outcomes, seat, 'medium', random, 40);
  else if (difficulty === 'medium') ranked = bestByLevel(outcomes, seat, 'medium', random, 2);
  else ranked = bestByLevel(outcomes, seat, 'hard', random, 0.01);
  let chosen = ranked[0];
  if (difficulty === 'expert' && ranked.length > 1) {
    let bestValue = -Infinity;
    for (const candidate of ranked.slice(0, 4)) {
      const value = lookahead(candidate.position, seat);
      if (value > bestValue) {
        bestValue = value;
        chosen = candidate;
      }
    }
  }
  const step = chosen?.firstSteps[0];
  if (!step) throw new Error('backgammon AI found no move');
  return { type: 'move', from: step.from, die: step.die };
}

export function createAI(difficulty: Difficulty): GameAI<BackgammonView, BackgammonAction> {
  return {
    chooseAction: (request) =>
      request.signal?.aborted
        ? Promise.reject(new Error('AI request was cancelled'))
        : Promise.resolve(
            chooseAction(request.observation, request.seat === 1 ? 1 : 0, difficulty, request.seed),
          ),
  };
}

export const aiFactory: GameAIFactory<BackgammonView, BackgammonAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};

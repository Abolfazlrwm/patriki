/**
 * Go AI (documented strategy). Candidate moves are legal empty points (the view lists the points
 * where the player to move may not play) that do not fill one of the AI's own eyes. Levels:
 * - easy: a beginner. Captures when it can, otherwise a random candidate that is not self-atari;
 * - medium: one-move look-ahead with a heuristic (captures, saving own groups in atari, putting
 *   opposing groups in atari, avoiding self-atari, and an influence-based territory estimate);
 * - hard: the best 8 medium candidates are compared with random Monte-Carlo playouts to the end of
 *   the game (time-bounded), scored by area;
 * - expert: the best 10 candidates are valued two moves deep (after the opponent's best heuristic
 *   reply) and compared with more playouts.
 * Hard and expert blend the playout win rate with the heuristic (playouts alone are noisy) and
 * play clearly forcing moves (captures, a heuristic lead of 6+ points) without sampling.
 * All levels pass when nothing useful is left, and when the opponent has just passed and the AI is
 * ahead on the board (so a human can end a decided game with one pass).
 */
import { aiRandom, type Difficulty, type GameAI, type GameAIFactory } from '@patriki/game-sdk';
import {
  areaScore,
  chainAt,
  EMPTY,
  KOMI,
  neighbours,
  placeStone,
  type GoAction,
  type GoView,
  type Seat,
} from '../engine/rules.js';

const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);
const PASS: GoAction = { type: 'pass' };

/** An empty point whose neighbours are all `seat`'s stones (and not a false eye on the edge). */
export function isOwnEye(size: number, board: readonly number[], point: number, seat: Seat): boolean {
  if (board[point] !== EMPTY) return false;
  const around = neighbours(size, point);
  if (!around.every((next) => board[next] === seat)) return false;
  const row = Math.floor(point / size);
  const column = point % size;
  let foreign = 0;
  let diagonals = 0;
  for (const [dr, dc] of [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ] as const) {
    const r = row + dr;
    const c = column + dc;
    if (r < 0 || c < 0 || r >= size || c >= size) continue;
    diagonals += 1;
    if (board[r * size + c] === other(seat)) foreign += 1;
  }
  return diagonals === 4 ? foreign < 2 : foreign === 0;
}

/**
 * Influence estimate: stones plus empty points strictly closer (up to distance 4) to one colour's
 * stones than to the other's. Returns `seat`'s lead including komi.
 */
export function estimate(size: number, board: readonly number[], seat: Seat): number {
  const distance = (color: Seat) => {
    const dist = board.map((value) => (value === color ? 0 : Infinity));
    const queue = board.flatMap((value, point) => (value === color ? [point] : []));
    for (let i = 0; i < queue.length; i += 1) {
      const point = queue[i] ?? 0;
      const d = dist[point] ?? 0;
      if (d >= 4) continue;
      for (const next of neighbours(size, point)) {
        if (board[next] === EMPTY && (dist[next] ?? 0) > d + 1) {
          dist[next] = d + 1;
          queue.push(next);
        }
      }
    }
    return dist;
  };
  const black = distance(0);
  const white = distance(1);
  const total: [number, number] = [0, KOMI];
  board.forEach((value, point) => {
    if (value === 0 || value === 1) total[value] += 1;
    else {
      const b = black[point] ?? Infinity;
      const w = white[point] ?? Infinity;
      if (b < w) total[0] += 1;
      else if (w < b) total[1] += 1;
    }
  });
  return total[seat] - total[other(seat)];
}

interface Candidate {
  readonly point: number;
  readonly board: number[];
  readonly captured: number;
  readonly selfAtari: boolean;
  readonly value: number;
}

function libertiesOf(size: number, board: readonly number[], point: number): number {
  return chainAt(size, board, point).liberties.size;
}

/** Chains of each colour that are in atari (one liberty), as stone counts. */
function ataris(size: number, board: readonly number[]): [number[], number[]] {
  const seen = new Set<number>();
  const result: [number[], number[]] = [[], []];
  board.forEach((value, point) => {
    if ((value !== 0 && value !== 1) || seen.has(point)) return;
    const chain = chainAt(size, board, point);
    chain.stones.forEach((stone) => seen.add(stone));
    if (chain.liberties.size === 1) result[value].push(chain.stones.length);
  });
  return result;
}

/** Static value of a position for `seat`: half the influence estimate, adjusted for groups in atari. */
export function positionValue(size: number, board: readonly number[], seat: Seat): number {
  const groups = ataris(size, board);
  let value = estimate(size, board, seat) / 2;
  // After our move the opponent plays next, so our groups in atari are usually lost.
  for (const stones of groups[seat]) value -= 8 + stones * 4;
  for (const stones of groups[other(seat)]) value += 1 + stones;
  return value;
}

/**
 * Legal, non-eye-filling moves with their heuristic value (higher is better for `seat`): half the
 * influence estimate, plus captures, minus own groups left in atari, plus opposing groups put in
 * atari, minus self-atari.
 */
export function candidates(view: Pick<GoView, 'size' | 'board' | 'forbidden'>, seat: Seat): Candidate[] {
  const { size, board } = view;
  const forbidden = new Set(view.forbidden);
  const result: Candidate[] = [];
  board.forEach((stoneAt, point) => {
    if (stoneAt !== EMPTY || forbidden.has(point) || isOwnEye(size, board, point, seat)) return;
    const placed = placeStone(size, board, point, seat);
    if (!placed) return;
    const own = chainAt(size, placed.board, point);
    const selfAtari = own.liberties.size === 1 && placed.captured === 0;
    let value = positionValue(size, placed.board, seat);
    if (placed.captured > 0) value += 8 + placed.captured * 4;
    if (selfAtari) value -= 3 + own.stones.length;
    result.push({ point, board: placed.board, captured: placed.captured, selfAtari, value });
  });
  return result.sort((a, b) => b.value - a.value);
}

/**
 * Random playout policy: captures the last-played group when it is in atari, otherwise random moves
 * that do not fill own eyes (mostly avoiding self-atari); ignores superko.
 */
function playout(size: number, start: readonly number[], toMove: Seat, random: () => number): number[] {
  let board = [...start];
  let turn = toMove;
  let passes = 0;
  const limit = size * size * 2;
  let last = -1;
  for (let move = 0; move < limit && passes < 2; move += 1) {
    // Capture the opponent's last group when it is in atari (most of the time).
    if (last >= 0 && board[last] === other(turn) && random() < 0.9) {
      const chain = chainAt(size, board, last);
      const [liberty] = [...chain.liberties];
      if (chain.liberties.size === 1 && liberty !== undefined) {
        const placed = placeStone(size, board, liberty, turn);
        if (placed) {
          board = placed.board;
          last = liberty;
          passes = 0;
          turn = other(turn);
          continue;
        }
      }
    }
    const empties = board.flatMap((value, point) => (value === EMPTY ? [point] : []));
    let played = false;
    for (let tries = empties.length; tries > 0 && !played; tries -= 1) {
      const index = Math.floor(random() * empties.length);
      const point = empties[index] ?? 0;
      empties[index] = empties[empties.length - 1] ?? 0;
      empties.pop();
      if (isOwnEye(size, board, point, turn)) continue;
      const placed = placeStone(size, board, point, turn);
      if (!placed) continue;
      if (placed.captured === 0 && libertiesOf(size, placed.board, point) === 1 && random() < 0.8) continue;
      board = placed.board;
      last = point;
      played = true;
    }
    passes = played ? 0 : passes + 1;
    turn = other(turn);
  }
  return board;
}

function margin(size: number, board: readonly number[], seat: Seat): number {
  const score = areaScore(size, board);
  return score[seat] - score[other(seat)];
}

const now = () => (typeof performance === 'undefined' ? Date.now() : performance.now());

export function chooseAction(
  view: GoView,
  seat: Seat,
  difficulty: Difficulty,
  seed: number,
  timeMs = 1500,
): GoAction {
  const random = aiRandom(seed);
  if (view.over) return PASS;
  const options = candidates(view, seat);
  const lead = margin(view.size, view.board, seat);
  const best = options[0];
  if (!best) return PASS;
  if (view.passes > 0) {
    // The opponent passed: end the game when ahead, or when no move improves the estimate.
    const current = positionValue(view.size, view.board, seat);
    if (lead > 0 || best.value < current + 1) return PASS;
  }
  // Nothing but self-atari or clearly losing filler moves is left: pass.
  const useful = options.filter((option) => !option.selfAtari);
  if (useful.length === 0) return PASS;

  if (difficulty === 'easy') {
    const captures = useful.filter((option) => option.captured > 0);
    if (captures.length > 0 && random() < 0.7) return { type: 'place', point: captures[0]?.point ?? 0 };
    return { type: 'place', point: useful[Math.floor(random() * useful.length)]?.point ?? 0 };
  }
  if (difficulty === 'medium') {
    const noisy = useful
      .slice(0, 6)
      .map((option) => ({ option, value: option.value + random() * 1.5 }))
      .sort((a, b) => b.value - a.value);
    return { type: 'place', point: noisy[0]?.option.point ?? best.point };
  }
  const top = useful.slice(0, difficulty === 'hard' ? 8 : 10);
  // A clearly forcing move (a capture, or a heuristic lead of 6+ points, such as saving a group in
  // atari) is played without sampling, so playout noise never overrides tactics.
  const [first, second] = top;
  if (first && (first.captured > 0 || first.value - (second?.value ?? -Infinity) >= 6)) {
    return { type: 'place', point: first.point };
  }
  // Expert: two-ply look-ahead. Each candidate is valued by the opponent's best heuristic reply.
  const deep =
    difficulty === 'expert'
      ? top.map((option) => {
          const reply = candidates({ size: view.size, board: option.board, forbidden: [] }, other(seat))[0];
          // The reply's value is from the opponent's point of view (with us to move next).
          if (!reply) return option.value;
          return -reply.value + (option.captured > 0 ? 8 + option.captured * 4 : 0);
        })
      : top.map((option) => option.value);
  const rounds = difficulty === 'hard' ? 24 : 64;
  const budget = difficulty === 'hard' ? timeMs * 0.6 : timeMs;
  const totals = top.map(() => 0);
  const counts = top.map(() => 0);
  const deadline = now() + budget;
  for (let round = 0; round < rounds; round += 1) {
    if (round > 1 && now() > deadline) break;
    top.forEach((option, index) => {
      const final = playout(view.size, option.board, other(seat), random);
      totals[index] = (totals[index] ?? 0) + (margin(view.size, final, seat) > 0 ? 1 : 0);
      counts[index] = (counts[index] ?? 0) + 1;
    });
  }
  let choice = top[0] ?? best;
  let bestScore = -Infinity;
  top.forEach((option, index) => {
    const winRate = ((totals[index] ?? 0) + 1) / ((counts[index] ?? 0) + 2);
    // Playouts are noisy with a small budget, so the tactical heuristic is blended in.
    const scoreValue = winRate + (deep[index] ?? option.value) * 0.04;
    if (scoreValue > bestScore) {
      bestScore = scoreValue;
      choice = option;
    }
  });
  return { type: 'place', point: choice.point };
}

export function createAI(difficulty: Difficulty): GameAI<GoView, GoAction> {
  return {
    chooseAction: (request) =>
      request.signal?.aborted
        ? Promise.reject(new Error('AI request was cancelled'))
        : Promise.resolve(
            chooseAction(
              request.observation,
              request.seat === 1 ? 1 : 0,
              difficulty,
              request.seed,
              Math.min(request.budget.timeMs, 2500),
            ),
          ),
  };
}

export const aiFactory: GameAIFactory<GoView, GoAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};

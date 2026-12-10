/**
 * Chess AI: iterative-deepening alpha-beta with a short capture-only quiescence search, MVV-LVA
 * move ordering and a material + piece-square-table evaluation. It searches its own mutable copy
 * of the position (built from its view, which includes the public castling and en-passant state)
 * and returns a move; the authority validates it.
 * Depth: easy 1 (and a random choice among reasonable moves 40% of the time), medium 2, hard 3,
 * expert 4, always bounded by the time budget. It is a club-level opponent at best, not an engine.
 */
import { aiRandom, type Difficulty, type GameAI, type GameAIFactory } from '@patriki/game-sdk';
import { colorOf, Position, typeOf, type Move } from '../engine/position.js';
import { toAction, type ChessAction, type ChessView } from '../engine/rules.js';

const VALUE = [0, 100, 320, 330, 500, 900, 0];
// Piece-square tables from white's point of view (a8 = index 0); mirrored for black.
const PST: Readonly<Record<number, readonly number[]>> = {
  1: [
    0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25,
    10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0,
    0, 0, 0, 0, 0,
  ],
  2: [
    -50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20,
    0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  3: [
    -20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5,
    5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0,
    0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  4: [
    0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0,
  ],
  5: [
    -20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5,
    5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10,
    -10, -5, -5, -10, -10, -20,
  ],
  6: [
    -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50,
    -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20,
    -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20,
  ],
};
const MATE = 100_000;

function evaluate(position: Position): number {
  let score = 0;
  position.board.forEach((piece, square) => {
    if (piece === 0) return;
    const type = typeOf(piece);
    const white = colorOf(piece) === 0;
    const index = white ? square : (7 - Math.floor(square / 8)) * 8 + (square % 8);
    const value = (VALUE[type] ?? 0) + (PST[type]?.[index] ?? 0);
    score += white ? value : -value;
  });
  return position.turn === 0 ? score : -score;
}

/** Most valuable victim first, then promotions; quiet moves keep their generated order. */
const priority = (move: Move) =>
  (move.captured ? 10 * (VALUE[typeOf(move.captured)] ?? 0) : 0) + move.promotion * 50;
const order = (moves: Move[]) => moves.sort((a, b) => priority(b) - priority(a));

class Timeout extends Error {}

export function chooseMove(
  view: ChessView,
  difficulty: Difficulty,
  seed: number,
  timeMs = 2000,
  now: () => number = () => globalThis.performance.now(),
): ChessAction {
  const position = new Position(view.board, view.turn, view.castling, view.ep, view.halfmove, 1);
  const rootMoves = position.legalMoves();
  if (rootMoves.length === 0) throw new Error('No legal move');
  const random = aiRandom(seed);
  const deadline = now() + timeMs;
  let nodes = 0;
  const tick = () => {
    nodes += 1;
    if ((nodes & 511) === 0 && now() > deadline) throw new Timeout();
  };
  const quiesce = (alpha: number, beta: number, depth: number): number => {
    tick();
    const stand = evaluate(position);
    if (stand >= beta || depth === 0) return stand;
    let a = Math.max(alpha, stand);
    for (const move of order(position.legalMoves().filter((m) => m.captured !== 0))) {
      position.make(move);
      const score = -quiesce(-beta, -a, depth - 1);
      position.unmake();
      if (score >= beta) return score;
      if (score > a) a = score;
    }
    return a;
  };
  const search = (depth: number, alpha: number, beta: number, ply: number): number => {
    tick();
    const moves = position.legalMoves();
    if (moves.length === 0) return position.inCheck() ? -MATE + ply : 0;
    if (position.halfmove >= 100) return 0;
    if (depth === 0) return quiesce(alpha, beta, 4);
    let best = -Infinity;
    let a = alpha;
    for (const move of order(moves)) {
      position.make(move);
      const score = -search(depth - 1, -beta, -a, ply + 1);
      position.unmake();
      if (score > best) best = score;
      if (score > a) a = score;
      if (a >= beta) break;
    }
    return best;
  };
  const maxDepth = { easy: 1, medium: 2, hard: 3, expert: 4 }[difficulty];
  let ranked = order([...rootMoves]);
  let bestMove = ranked[0] ?? rootMoves[0];
  for (let depth = 1; depth <= maxDepth; depth += 1) {
    try {
      const scored = ranked.map((move) => {
        position.make(move);
        const score = -search(depth - 1, -Infinity, Infinity, 1);
        position.unmake();
        return { move, score };
      });
      scored.sort((x, y) => y.score - x.score);
      ranked = scored.map((entry) => entry.move);
      bestMove = ranked[0] ?? bestMove;
      if (difficulty === 'easy' && random() < 0.4) {
        const top = scored.filter((entry) => entry.score >= (scored[0]?.score ?? 0) - 150);
        bestMove = top[Math.floor(random() * top.length)]?.move ?? bestMove;
      }
    } catch (error) {
      if (error instanceof Timeout) break;
      throw error;
    }
  }
  if (!bestMove) throw new Error('No legal move');
  return toAction(bestMove);
}

export function createAI(difficulty: Difficulty): GameAI<ChessView, ChessAction> {
  return {
    chooseAction: (request) =>
      request.signal?.aborted
        ? Promise.reject(new Error('AI request was cancelled'))
        : Promise.resolve(chooseMove(request.observation, difficulty, request.seed, request.budget.timeMs)),
  };
}

export const aiFactory: GameAIFactory<ChessView, ChessAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};

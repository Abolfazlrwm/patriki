/**
 * Quoridor AI (documented strategy). The position score for the mover is the opponent's shortest
 * path minus its own (10 points per step), plus 6 points per wall kept in hand, so a wall is only
 * placed when it costs the opponent clearly more than a step. Candidate actions are the pawn
 * moves and the walls that cut a step of the opponent's current shortest path (only walls that
 * lengthen it are kept). Levels:
 * - easy: one-move look-ahead with random noise and only a few walls;
 * - medium: best one-move look-ahead;
 * - hard: alpha-beta search to depth 2;
 * - expert: alpha-beta search to depth 3 (both time-bounded).
 */
import {
  aiRandom,
  searchBestAction,
  WIN_SCORE,
  type Difficulty,
  type GameAI,
  type GameAIFactory,
  type SearchProblem,
} from '@patriki/game-sdk';
import {
  blocked,
  N,
  pathLength,
  pawnTargets,
  SLOTS,
  wallProblem,
  withWall,
  type Board,
  type QuoridorAction,
  type QuoridorView,
  type Seat,
} from '../engine/rules.js';

interface Node extends Board {
  readonly walls: readonly [number, number];
  readonly turn: Seat;
  readonly winner: Seat | null;
}

const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);
const WALL_VALUE = 6;

/** Cells of the shortest path of `seat` (excluding the start), in order. */
function shortestPath(board: Board, seat: Seat): number[] {
  const goal = seat === 0 ? 0 : N - 1;
  const from = board.pawns[seat];
  const previous = new Map<number, number>([[from, -1]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head] ?? 0;
    if (Math.floor(cell / N) === goal) {
      const path: number[] = [];
      for (let at = cell; at !== from && at !== -1; at = previous.get(at) ?? -1) path.unshift(at);
      return path;
    }
    const r = Math.floor(cell / N);
    const c = cell % N;
    const nexts = [
      r > 0 ? cell - N : -1,
      r < N - 1 ? cell + N : -1,
      c > 0 ? cell - 1 : -1,
      c < N - 1 ? cell + 1 : -1,
    ];
    for (const next of nexts) {
      if (next < 0 || previous.has(next) || blocked(board, cell, next)) continue;
      previous.set(next, cell);
      queue.push(next);
    }
  }
  return [];
}

/** Walls that would block one of the first steps of the opponent's shortest path. */
function blockingWalls(node: Node, against: Seat, limit: number): QuoridorAction[] {
  const path = shortestPath(node, against);
  const route = [node.pawns[against], ...path].slice(0, 5);
  const before = pathLength(node, node.pawns[against], against);
  const result: { action: QuoridorAction; gain: number }[] = [];
  const seen = new Set<string>();
  for (let i = 0; i + 1 < route.length; i += 1) {
    const a = route[i] ?? 0;
    const b = route[i + 1] ?? 0;
    const ra = Math.floor(a / N);
    const ca = a % N;
    const rb = Math.floor(b / N);
    const cb = b % N;
    const options: ['h' | 'v', number, number][] =
      ca === cb
        ? [
            ['h', Math.min(ra, rb), ca],
            ['h', Math.min(ra, rb), ca - 1],
          ]
        : [
            ['v', ra, Math.min(ca, cb)],
            ['v', ra - 1, Math.min(ca, cb)],
          ];
    for (const [orientation, r, c] of options) {
      if (r < 0 || c < 0 || r >= SLOTS || c >= SLOTS) continue;
      const slot = r * SLOTS + c;
      const key = `${orientation}${slot}`;
      if (seen.has(key) || wallProblem(node, orientation, slot) !== null) continue;
      seen.add(key);
      const after = pathLength(withWall(node, orientation, slot), node.pawns[against], against);
      if (after > before) result.push({ action: { type: 'wall', orientation, slot }, gain: after - before });
    }
  }
  return result
    .sort((x, y) => y.gain - x.gain)
    .slice(0, limit)
    .map((entry) => entry.action);
}

function actionsFor(node: Node, wallLimit: number): QuoridorAction[] {
  const mover = node.turn;
  const moves = pawnTargets(node, mover)
    .map((to) => ({ to, d: pathLength(node, to, mover) }))
    .sort((a, b) => a.d - b.d)
    .map(({ to }) => ({ type: 'move' as const, to }));
  const walls = node.walls[mover] > 0 ? blockingWalls(node, other(mover), wallLimit) : [];
  return [...moves, ...walls];
}

function apply(node: Node, action: QuoridorAction): Node {
  const mover = node.turn;
  if (action.type === 'move') {
    const pawns: [number, number] = [node.pawns[0], node.pawns[1]];
    pawns[mover] = action.to;
    const won = Math.floor(action.to / N) === (mover === 0 ? 0 : N - 1);
    return { ...node, pawns, turn: other(mover), winner: won ? mover : null };
  }
  const walls: [number, number] = [node.walls[0], node.walls[1]];
  walls[mover] -= 1;
  return { ...withWall(node, action.orientation, action.slot), walls, turn: other(mover) };
}

function evaluate(node: Node, seat: Seat): number {
  const mine = pathLength(node, node.pawns[seat], seat);
  const theirs = pathLength(node, node.pawns[other(seat)], other(seat));
  // Moving first is worth about half a step in a race.
  // Walls in hand keep options for the endgame, so a wall must gain more than a step to be worth it.
  return (
    (theirs - mine) * 10 +
    (node.walls[seat] - node.walls[other(seat)]) * WALL_VALUE +
    (node.turn === seat ? 5 : -5)
  );
}

function problem(wallLimit: number): SearchProblem<Node, QuoridorAction> {
  return {
    actions: (node) => actionsFor(node, wallLimit),
    play: apply,
    mover: (node) => node.turn,
    terminal: (node) => (node.winner === null ? null : node.winner === node.turn ? WIN_SCORE : -WIN_SCORE),
    evaluate: (node) => evaluate(node, node.turn),
  };
}

export function chooseAction(
  view: QuoridorView,
  seat: Seat,
  difficulty: Difficulty,
  seed: number,
  timeMs = 1500,
): QuoridorAction {
  const random = aiRandom(seed);
  const node: Node = {
    pawns: view.pawns,
    h: view.h,
    v: view.v,
    walls: view.walls,
    turn: seat,
    winner: view.winner,
  };
  const wallLimit = difficulty === 'easy' ? 2 : difficulty === 'medium' ? 6 : 8;
  const candidates = actionsFor(node, wallLimit);
  const winning = candidates.find((action) => action.type === 'move' && apply(node, action).winner === seat);
  if (winning) return winning;
  if (difficulty === 'easy' || difficulty === 'medium') {
    const noise = difficulty === 'easy' ? 25 : 0.01;
    let best = candidates[0] ?? { type: 'move', to: view.targets[0] ?? view.pawns[seat] };
    let bestScore = -Infinity;
    for (const action of candidates) {
      const value = evaluate(apply(node, action), seat) + random() * noise;
      if (value > bestScore) {
        bestScore = value;
        best = action;
      }
    }
    return best;
  }
  return searchBestAction(problem(wallLimit), node, { maxDepth: difficulty === 'hard' ? 2 : 3, timeMs })
    .action;
}

export function createAI(difficulty: Difficulty): GameAI<QuoridorView, QuoridorAction> {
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

export const aiFactory: GameAIFactory<QuoridorView, QuoridorAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};

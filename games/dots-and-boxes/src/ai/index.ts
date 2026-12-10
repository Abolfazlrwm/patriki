/**
 * Dots and Boxes AI (documented strategy, not a search):
 * - easy: takes a completable box 70% of the time, otherwise draws a random line;
 * - medium: always takes completable boxes, then prefers safe lines (lines that do not give the
 *   opponent a third side), otherwise a random line;
 * - hard and expert: as medium, and when every remaining line is unsafe, gives away the move that
 *   hands over the fewest boxes (measured by letting the opponent greedily capture after it).
 */
import { aiRandom, type Difficulty, type GameAI, type GameAIFactory } from '@patriki/game-sdk';
import { boxesOf, boxLines, type DotsAndBoxesAction, type DotsAndBoxesView } from '../engine/rules.js';

interface Board {
  readonly rows: number;
  readonly columns: number;
  readonly lines: boolean[];
  readonly boxes: number[];
}

const open = (board: Board) => board.lines.flatMap((drawn, line) => (drawn ? [] : [line]));
const sides = (board: Board, box: number) =>
  boxLines(board.rows, board.columns, box).filter((line) => board.lines[line]).length;

/** Lines that complete at least one box. */
const completing = (board: Board) =>
  open(board).filter((line) =>
    boxesOf(board.rows, board.columns, line).some((box) => sides(board, box) === 3),
  );

/** Lines that create no box with three sides. */
const safe = (board: Board) =>
  open(board).filter((line) =>
    boxesOf(board.rows, board.columns, line).every((box) => sides(board, box) < 2),
  );

/** Boxes the opponent could take greedily after we draw `line`. */
function giveaway(board: Board, line: number): number {
  const lines = [...board.lines];
  lines[line] = true;
  const copy: Board = { ...board, lines, boxes: [...board.boxes] };
  let taken = 0;
  for (;;) {
    const next = completing(copy)[0];
    if (next === undefined) return taken;
    copy.lines[next] = true;
    for (const box of boxesOf(copy.rows, copy.columns, next)) {
      if (copy.boxes[box] === -1 && sides(copy, box) === 4) {
        copy.boxes[box] = 9;
        taken += 1;
      }
    }
  }
}

export function chooseLine(view: DotsAndBoxesView, difficulty: Difficulty, seed: number): number {
  const random = aiRandom(seed);
  const board: Board = {
    rows: view.rows,
    columns: view.columns,
    lines: [...view.lines],
    boxes: [...view.boxes],
  };
  const all = open(board);
  if (all.length === 0) throw new Error('No line left');
  const pick = (lines: readonly number[]) => lines[Math.floor(random() * lines.length)] ?? all[0] ?? 0;
  const take = completing(board);
  if (take.length > 0 && (difficulty !== 'easy' || random() < 0.7)) return take[0] ?? all[0] ?? 0;
  if (difficulty === 'easy') return pick(all);
  const quiet = safe(board);
  if (quiet.length > 0) return pick(quiet);
  if (difficulty === 'medium') return pick(all);
  let best = all[0] ?? 0;
  let fewest = Infinity;
  for (const line of all) {
    const lost = giveaway(board, line);
    if (lost < fewest) {
      fewest = lost;
      best = line;
    }
  }
  return best;
}

export function createAI(difficulty: Difficulty): GameAI<DotsAndBoxesView, DotsAndBoxesAction> {
  return {
    chooseAction: (request) =>
      request.signal?.aborted
        ? Promise.reject(new Error('AI request was cancelled'))
        : Promise.resolve({ type: 'line', line: chooseLine(request.observation, difficulty, request.seed) }),
  };
}

export const aiFactory: GameAIFactory<DotsAndBoxesView, DotsAndBoxesAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};

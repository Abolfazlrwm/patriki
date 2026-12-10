/**
 * Battleship AI. It reads only its own view (its fleet, shots and sunk enemy ships), never the
 * enemy fleet.
 * - easy: fires at random untried cells;
 * - medium: hunt and target: random cells on a checkerboard until a hit, then the neighbours of
 *   unresolved hits;
 * - hard and expert: probability density: counts every placement of the remaining enemy ships
 *   that fits the known misses and sunk ships, weighting placements through unresolved hits, and
 *   fires at the most likely cell (expert weights hits more strongly).
 * During placement the AI keeps the dealt fleet and declares ready.
 */
import { aiRandom, type Difficulty, type GameAI, type GameAIFactory } from '@patriki/game-sdk';
import { FLEET, SIZE, type BattleshipAction, type BattleshipView } from '../engine/rules.js';

export function chooseShot(view: BattleshipView, seat: 0 | 1, difficulty: Difficulty, seed: number): number {
  const random = aiRandom(seed);
  const enemy = seat === 0 ? 1 : 0;
  const marks = view.grids[enemy];
  const tried = new Set(Object.keys(marks).map(Number));
  const untried = Array.from({ length: SIZE * SIZE }, (_, cell) => cell).filter((cell) => !tried.has(cell));
  if (untried.length === 0) throw new Error('No cell left');
  const pick = (cells: readonly number[]) => cells[Math.floor(random() * cells.length)] ?? untried[0] ?? 0;
  if (difficulty === 'easy') return pick(untried);

  const sunkCells = new Set(view.sunk[enemy].flatMap((ship) => ship.cells));
  const openHits = Object.entries(marks)
    .filter(([cell, mark]) => mark === 'hit' && !sunkCells.has(Number(cell)))
    .map(([cell]) => Number(cell));
  const neighbours = (cell: number) => {
    const row = Math.floor(cell / SIZE);
    const column = cell % SIZE;
    return [
      row > 0 ? cell - SIZE : -1,
      row < SIZE - 1 ? cell + SIZE : -1,
      column > 0 ? cell - 1 : -1,
      column < SIZE - 1 ? cell + 1 : -1,
    ].filter((c) => c >= 0 && !tried.has(c));
  };
  if (difficulty === 'medium') {
    const targets = openHits.flatMap(neighbours);
    if (targets.length > 0) return pick(targets);
    const parity = untried.filter((cell) => (Math.floor(cell / SIZE) + (cell % SIZE)) % 2 === 0);
    return pick(parity.length > 0 ? parity : untried);
  }

  const remaining = [...FLEET];
  for (const ship of view.sunk[enemy]) {
    const index = remaining.indexOf(ship.size as (typeof FLEET)[number]);
    if (index >= 0) remaining.splice(index, 1);
  }
  const blocked = (cell: number) => marks[String(cell)] === 'miss' || sunkCells.has(cell);
  const hitWeight = difficulty === 'expert' ? 40 : 15;
  const density = new Array<number>(SIZE * SIZE).fill(0);
  for (const size of remaining) {
    for (const vertical of [false, true]) {
      for (let row = 0; row < (vertical ? SIZE - size + 1 : SIZE); row += 1) {
        for (let column = 0; column < (vertical ? SIZE : SIZE - size + 1); column += 1) {
          const cells = Array.from({ length: size }, (_, k) =>
            vertical ? (row + k) * SIZE + column : row * SIZE + column + k,
          );
          if (cells.some(blocked)) continue;
          const through = cells.filter((cell) => openHits.includes(cell)).length;
          const weight = 1 + through * hitWeight;
          for (const cell of cells) if (!tried.has(cell)) density[cell] = (density[cell] ?? 0) + weight;
        }
      }
    }
  }
  let best = -1;
  let bestCells: number[] = [];
  for (const cell of untried) {
    const value = density[cell] ?? 0;
    if (value > best) {
      best = value;
      bestCells = [cell];
    } else if (value === best) bestCells.push(cell);
  }
  return pick(bestCells.length > 0 ? bestCells : untried);
}

export function createAI(difficulty: Difficulty): GameAI<BattleshipView, BattleshipAction> {
  return {
    chooseAction: (request) => {
      if (request.signal?.aborted) return Promise.reject(new Error('AI request was cancelled'));
      const view = request.observation;
      const seat = request.seat === 1 ? 1 : 0;
      if (view.phase === 'placement') return Promise.resolve({ type: 'ready' });
      return Promise.resolve({ type: 'fire', cell: chooseShot(view, seat, difficulty, request.seed) });
    },
  };
}

export const aiFactory: GameAIFactory<BattleshipView, BattleshipAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};

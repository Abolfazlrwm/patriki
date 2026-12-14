/**
 * Where the tiles of a slide came from, for the slide animation only. The authority has already
 * sent the resulting board; this never decides a move, a merge or a score.
 */
import { SIZE, type Direction } from '../engine/rules.js';

export interface TileTrail {
  /** Destination cell (row-major). */
  readonly to: number;
  /** Source cells, nearest first; two entries are a merge. */
  readonly from: readonly number[];
}

/** Cells of one line in the order tiles travel towards (the engine's line order). */
function lineCells(direction: Direction, line: number): number[] {
  return Array.from({ length: SIZE }, (_, step) => {
    if (direction === 'left') return line * SIZE + step;
    if (direction === 'right') return line * SIZE + (SIZE - 1 - step);
    if (direction === 'up') return step * SIZE + line;
    return (SIZE - 1 - step) * SIZE + line;
  });
}

export function slideTrails(before: readonly number[], direction: Direction): TileTrail[] {
  const trails: TileTrail[] = [];
  for (let line = 0; line < SIZE; line += 1) {
    const cells = lineCells(direction, line);
    const tiles = cells.filter((cell) => (before[cell] ?? 0) !== 0);
    let slot = 0;
    for (let k = 0; k < tiles.length; k += 1) {
      const cell = tiles[k];
      const to = cells[slot];
      if (cell === undefined || to === undefined) continue;
      slot += 1;
      const partner = tiles[k + 1];
      if (partner !== undefined && before[partner] === before[cell]) {
        trails.push({ to, from: [cell, partner] });
        k += 1;
      } else trails.push({ to, from: [cell] });
    }
  }
  return trails;
}

/** True when the trails explain every tile of `after` except the one the authority spawned. */
export function trailsMatch(
  trails: readonly TileTrail[],
  before: readonly number[],
  after: readonly number[],
  spawned: number,
): boolean {
  const expected: number[] = Array.from({ length: SIZE * SIZE }, () => 0);
  for (const trail of trails)
    expected[trail.to] = trail.from.reduce((sum, cell) => sum + (before[cell] ?? 0), 0);
  return expected.every((value, cell) => cell === spawned || value === (after[cell] ?? 0));
}

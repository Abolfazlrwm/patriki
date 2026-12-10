/**
 * Board model for connect-four (public name "Four in a Row"). Pure functions over immutable data.
 * Cells are stored row-major with row 0 at the bottom: index = row * COLUMNS + column.
 */
export const COLUMNS = 7;
export const ROWS = 6;
export const CONNECT = 4;

/** 0 = empty, 1 = seat 0, 2 = seat 1. */
export type Cell = 0 | 1 | 2;
export type Seat = 0 | 1;

export const cellOf = (seat: Seat): Cell => (seat === 0 ? 1 : 2);
export const indexOf = (row: number, column: number): number => row * COLUMNS + column;
export const emptyBoard = (): readonly Cell[] => Array.from({ length: COLUMNS * ROWS }, (): Cell => 0);

export function isColumn(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value < COLUMNS;
}

/** Lowest empty row in a column, or -1 when the column is full. */
export function landingRow(board: readonly Cell[], column: number): number {
  for (let row = 0; row < ROWS; row += 1) {
    if (board[indexOf(row, column)] === 0) return row;
  }
  return -1;
}

export function openColumns(board: readonly Cell[]): number[] {
  const columns: number[] = [];
  for (let column = 0; column < COLUMNS; column += 1) {
    if (landingRow(board, column) !== -1) columns.push(column);
  }
  return columns;
}

export function dropDisc(
  board: readonly Cell[],
  column: number,
  seat: Seat,
): { board: readonly Cell[]; row: number } {
  const row = landingRow(board, column);
  if (row === -1) throw new RangeError(`Column ${column} is full`);
  const next = board.slice();
  next[indexOf(row, column)] = cellOf(seat);
  return { board: next, row };
}

const DIRECTIONS: readonly (readonly [number, number])[] = [
  [0, 1], // horizontal
  [1, 0], // vertical
  [1, 1], // diagonal up-right
  [1, -1], // diagonal up-left
];

/**
 * The winning line through the disc at (row, column), or null. Returns every connected cell of the
 * longest qualifying run (at least four), ordered along the line.
 */
export function winningLineThrough(board: readonly Cell[], row: number, column: number): number[] | null {
  const cell = board[indexOf(row, column)];
  if (cell === undefined || cell === 0) return null;
  for (const [dRow, dColumn] of DIRECTIONS) {
    const line = [indexOf(row, column)];
    for (const sign of [-1, 1]) {
      let r = row + sign * dRow;
      let c = column + sign * dColumn;
      while (r >= 0 && r < ROWS && c >= 0 && c < COLUMNS && board[indexOf(r, c)] === cell) {
        if (sign < 0) line.unshift(indexOf(r, c));
        else line.push(indexOf(r, c));
        r += sign * dRow;
        c += sign * dColumn;
      }
    }
    if (line.length >= CONNECT) return line;
  }
  return null;
}

export const isBoardFull = (board: readonly Cell[]): boolean => board.every((cell) => cell !== 0);

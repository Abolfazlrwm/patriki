/**
 * Chess position and move generation (FIDE Laws of Chess). Squares are 0–63 from a8 to h1. Pieces
 * are encoded as color·8 + type with types 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king and
 * color 0 white, 1 black. The class is mutable (make/unmake) for speed; the rules wrap it in pure
 * functions and never share an instance between states.
 */
export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;
export type Color = 0 | 1;

export interface Move {
  readonly from: number;
  readonly to: number;
  /** Promotion piece type (2–5) or 0. */
  readonly promotion: number;
  readonly captured: number;
  readonly enPassant: boolean;
  readonly castle: boolean;
}

interface Undo {
  readonly move: Move;
  readonly castling: number;
  readonly ep: number;
  readonly halfmove: number;
  readonly moved: number;
}

const KNIGHT_STEPS: readonly (readonly [number, number])[] = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];
const KING_STEPS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];
const ROOK_DIRS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];
const BISHOP_DIRS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

export const typeOf = (piece: number): number => piece & 7;
export const colorOf = (piece: number): Color => (piece >> 3 ? 1 : 0);
const sq = (row: number, column: number) =>
  row >= 0 && row < 8 && column >= 0 && column < 8 ? row * 8 + column : -1;

/** Castling right bits: white king side, white queen side, black king side, black queen side. */
export const WK = 1;
export const WQ = 2;
export const BK = 4;
export const BQ = 8;

export class Position {
  board: number[];
  turn: Color;
  castling: number;
  ep: number;
  halfmove: number;
  fullmove: number;
  readonly #undo: Undo[] = [];

  constructor(
    board: readonly number[],
    turn: Color,
    castling: number,
    ep: number,
    halfmove: number,
    fullmove: number,
  ) {
    this.board = [...board];
    this.turn = turn;
    this.castling = castling;
    this.ep = ep;
    this.halfmove = halfmove;
    this.fullmove = fullmove;
  }

  static fromFen(fen: string): Position {
    const [placement = '', side = 'w', rights = '-', ep = '-', half = '0', full = '1'] = fen
      .trim()
      .split(/\s+/);
    const board = Array<number>(64).fill(0);
    let cell = 0;
    for (const char of placement) {
      if (char === '/') continue;
      if (/[1-8]/.test(char)) {
        cell += Number(char);
        continue;
      }
      const type = 'pnbrqk'.indexOf(char.toLowerCase()) + 1;
      if (type === 0) throw new Error(`Bad FEN piece ${char}`);
      board[cell] = (char === char.toLowerCase() ? 8 : 0) + type;
      cell += 1;
    }
    if (cell !== 64) throw new Error('Bad FEN board');
    let castling = 0;
    if (rights.includes('K')) castling |= WK;
    if (rights.includes('Q')) castling |= WQ;
    if (rights.includes('k')) castling |= BK;
    if (rights.includes('q')) castling |= BQ;
    const epSquare = ep === '-' ? -1 : (8 - Number(ep[1])) * 8 + (ep.charCodeAt(0) - 97);
    return new Position(board, side === 'b' ? 1 : 0, castling, epSquare, Number(half), Number(full));
  }

  static initial(): Position {
    return Position.fromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  }

  kingSquare(color: Color): number {
    return this.board.indexOf(color * 8 + KING);
  }

  /** True when `square` is attacked by any piece of `by`. */
  attacked(square: number, by: Color): boolean {
    const row = Math.floor(square / 8);
    const column = square % 8;
    const pawnRow = by === 0 ? row + 1 : row - 1;
    for (const dc of [-1, 1]) {
      const from = sq(pawnRow, column + dc);
      if (from >= 0 && this.board[from] === by * 8 + PAWN) return true;
    }
    for (const [dr, dc] of KNIGHT_STEPS) {
      const from = sq(row + dr, column + dc);
      if (from >= 0 && this.board[from] === by * 8 + KNIGHT) return true;
    }
    for (const [dr, dc] of KING_STEPS) {
      const from = sq(row + dr, column + dc);
      if (from >= 0 && this.board[from] === by * 8 + KING) return true;
    }
    for (const [dirs, kinds] of [
      [ROOK_DIRS, [ROOK, QUEEN]],
      [BISHOP_DIRS, [BISHOP, QUEEN]],
    ] as const) {
      for (const [dr, dc] of dirs) {
        let r = row + dr;
        let c = column + dc;
        while (r >= 0 && r < 8 && c >= 0 && c < 8) {
          const piece = this.board[r * 8 + c] ?? 0;
          if (piece !== 0) {
            if (colorOf(piece) === by && (kinds as readonly number[]).includes(typeOf(piece))) return true;
            break;
          }
          r += dr;
          c += dc;
        }
      }
    }
    return false;
  }

  inCheck(color: Color = this.turn): boolean {
    const king = this.kingSquare(color);
    return king >= 0 && this.attacked(king, color === 0 ? 1 : 0);
  }

  #push(moves: Move[], from: number, to: number, extra: Partial<Move> = {}): void {
    const captured = extra.captured ?? this.board[to] ?? 0;
    moves.push({ from, to, promotion: 0, captured, enPassant: false, castle: false, ...extra });
  }

  /** Pseudo-legal moves of the side to move (may leave the king in check). */
  pseudoMoves(): Move[] {
    const moves: Move[] = [];
    const us = this.turn;
    const them: Color = us === 0 ? 1 : 0;
    for (let from = 0; from < 64; from += 1) {
      const piece = this.board[from] ?? 0;
      if (piece === 0 || colorOf(piece) !== us) continue;
      const type = typeOf(piece);
      const row = Math.floor(from / 8);
      const column = from % 8;
      if (type === PAWN) {
        const dir = us === 0 ? -1 : 1;
        const startRow = us === 0 ? 6 : 1;
        const lastRow = us === 0 ? 0 : 7;
        const one = sq(row + dir, column);
        const add = (to: number, captured: number, enPassant = false) => {
          if (Math.floor(to / 8) === lastRow) {
            for (const promotion of [QUEEN, ROOK, BISHOP, KNIGHT])
              this.#push(moves, from, to, { promotion, captured });
          } else this.#push(moves, from, to, { captured, enPassant });
        };
        if (one >= 0 && this.board[one] === 0) {
          add(one, 0);
          const two = sq(row + 2 * dir, column);
          if (row === startRow && two >= 0 && this.board[two] === 0) add(two, 0);
        }
        for (const dc of [-1, 1]) {
          const to = sq(row + dir, column + dc);
          if (to < 0) continue;
          const target = this.board[to] ?? 0;
          if (target !== 0 && colorOf(target) === them) add(to, target);
          else if (to === this.ep) add(to, them * 8 + PAWN, true);
        }
        continue;
      }
      if (type === KNIGHT || type === KING) {
        for (const [dr, dc] of type === KNIGHT ? KNIGHT_STEPS : KING_STEPS) {
          const to = sq(row + dr, column + dc);
          if (to < 0) continue;
          const target = this.board[to] ?? 0;
          if (target === 0 || colorOf(target) === them) this.#push(moves, from, to);
        }
        if (type === KING) this.#castles(moves, from);
        continue;
      }
      const dirs = type === BISHOP ? BISHOP_DIRS : type === ROOK ? ROOK_DIRS : [...ROOK_DIRS, ...BISHOP_DIRS];
      for (const [dr, dc] of dirs) {
        let r = row + dr;
        let c = column + dc;
        while (r >= 0 && r < 8 && c >= 0 && c < 8) {
          const to = r * 8 + c;
          const target = this.board[to] ?? 0;
          if (target === 0) this.#push(moves, from, to);
          else {
            if (colorOf(target) === them) this.#push(moves, from, to);
            break;
          }
          r += dr;
          c += dc;
        }
      }
    }
    return moves;
  }

  #castles(moves: Move[], from: number): void {
    const us = this.turn;
    const them: Color = us === 0 ? 1 : 0;
    const home = us === 0 ? 60 : 4;
    if (from !== home || this.inCheck(us)) return;
    const king = us === 0 ? WK : BK;
    const queen = us === 0 ? WQ : BQ;
    const rook = us * 8 + ROOK;
    if (
      this.castling & king &&
      this.board[home + 3] === rook &&
      this.board[home + 1] === 0 &&
      this.board[home + 2] === 0
    ) {
      if (!this.attacked(home + 1, them) && !this.attacked(home + 2, them))
        this.#push(moves, home, home + 2, { castle: true });
    }
    if (
      this.castling & queen &&
      this.board[home - 4] === rook &&
      this.board[home - 1] === 0 &&
      this.board[home - 2] === 0 &&
      this.board[home - 3] === 0
    ) {
      if (!this.attacked(home - 1, them) && !this.attacked(home - 2, them))
        this.#push(moves, home, home - 2, { castle: true });
    }
  }

  make(move: Move): void {
    const piece = this.board[move.from] ?? 0;
    this.#undo.push({ move, castling: this.castling, ep: this.ep, halfmove: this.halfmove, moved: piece });
    const us = this.turn;
    this.board[move.from] = 0;
    this.board[move.to] = move.promotion ? us * 8 + move.promotion : piece;
    if (move.enPassant) this.board[move.to + (us === 0 ? 8 : -8)] = 0;
    if (move.castle) {
      const kingSide = move.to > move.from;
      const rookFrom = kingSide ? move.from + 3 : move.from - 4;
      const rookTo = kingSide ? move.from + 1 : move.from - 1;
      this.board[rookTo] = this.board[rookFrom] ?? 0;
      this.board[rookFrom] = 0;
    }
    // Castling rights are lost when the king or a rook moves, or when a rook is captured at home.
    for (const square of [move.from, move.to]) {
      if (square === 60) this.castling &= ~(WK | WQ);
      if (square === 4) this.castling &= ~(BK | BQ);
      if (square === 63) this.castling &= ~WK;
      if (square === 56) this.castling &= ~WQ;
      if (square === 7) this.castling &= ~BK;
      if (square === 0) this.castling &= ~BQ;
    }
    this.ep = typeOf(piece) === PAWN && Math.abs(move.to - move.from) === 16 ? (move.to + move.from) / 2 : -1;
    this.halfmove = typeOf(piece) === PAWN || move.captured ? 0 : this.halfmove + 1;
    if (us === 1) this.fullmove += 1;
    this.turn = us === 0 ? 1 : 0;
  }

  unmake(): void {
    const undo = this.#undo.pop();
    if (!undo) return;
    const { move } = undo;
    this.turn = this.turn === 0 ? 1 : 0;
    const us = this.turn;
    if (us === 1) this.fullmove -= 1;
    this.board[move.from] = undo.moved;
    this.board[move.to] = move.enPassant ? 0 : move.captured;
    if (move.enPassant) this.board[move.to + (us === 0 ? 8 : -8)] = move.captured;
    if (move.castle) {
      const kingSide = move.to > move.from;
      const rookFrom = kingSide ? move.from + 3 : move.from - 4;
      const rookTo = kingSide ? move.from + 1 : move.from - 1;
      this.board[rookFrom] = this.board[rookTo] ?? 0;
      this.board[rookTo] = 0;
    }
    this.castling = undo.castling;
    this.ep = undo.ep;
    this.halfmove = undo.halfmove;
  }

  legalMoves(): Move[] {
    const us = this.turn;
    return this.pseudoMoves().filter((move) => {
      this.make(move);
      const legal = !this.inCheck(us);
      this.unmake();
      return legal;
    });
  }

  /** Repetition key: placement, side, castling rights and an en-passant square only if capturable. */
  key(): string {
    const epCapturable = this.ep >= 0 && this.legalMoves().some((move) => move.enPassant);
    return `${this.board.join(',')}|${this.turn}|${this.castling}|${epCapturable ? this.ep : -1}`;
  }

  /** Neither side can possibly checkmate: K–K, K+minor–K, or K+B–K+B with same-colored bishops. */
  insufficientMaterial(): boolean {
    const others = this.board
      .map((piece, square) => ({ piece, square }))
      .filter(({ piece }) => piece !== 0 && typeOf(piece) !== KING);
    if (others.length === 0) return true;
    if (others.some(({ piece }) => [PAWN, ROOK, QUEEN].includes(typeOf(piece)))) return false;
    if (others.length === 1) return true;
    if (others.every(({ piece }) => typeOf(piece) === BISHOP)) {
      const shade = (square: number) => (Math.floor(square / 8) + (square % 8)) % 2;
      return others.every(({ square }) => shade(square) === shade(others[0]?.square ?? 0));
    }
    return false;
  }
}

/** Counts leaf nodes of the legal move tree (the standard move-generation test). */
export function perft(position: Position, depth: number): number {
  if (depth === 0) return 1;
  let nodes = 0;
  for (const move of position.legalMoves()) {
    if (depth === 1) {
      nodes += 1;
      continue;
    }
    position.make(move);
    nodes += perft(position, depth - 1);
    position.unmake();
  }
  return nodes;
}

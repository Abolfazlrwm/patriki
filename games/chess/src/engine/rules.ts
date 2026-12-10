import {
  drawResult,
  winResult,
  type GameEvent,
  type GameRules,
  type GameStatus,
  type JsonValue,
  type LoggedAction,
  type RngState,
  type Validation,
} from '@patriki/game-sdk';
import { BISHOP, KNIGHT, Position, QUEEN, ROOK, type Move } from './position.js';

export { perft, Position, type Move } from './position.js';

/**
 * Chess under the FIDE Laws, with draws applied automatically: stalemate, insufficient material,
 * the 50-move rule (100 plies without a pawn move or capture) and threefold repetition. White is
 * seat 0. Draw offers are not part of this version (a player may resign).
 */
export type Seat = 0 | 1;
export type Promotion = 'q' | 'r' | 'b' | 'n';
export type ChessConfig = Readonly<Record<string, never>>;
export type ChessAction = {
  readonly type: 'move';
  readonly from: number;
  readonly to: number;
  readonly promotion?: Promotion | undefined;
};
export type Ending = 'checkmate' | 'stalemate' | 'fifty-moves' | 'repetition' | 'insufficient-material';

export interface ChessState {
  readonly board: readonly number[];
  readonly turn: Seat;
  readonly castling: number;
  readonly ep: number;
  readonly halfmove: number;
  readonly fullmove: number;
  /** Repetition keys of every position since the last irreversible move. */
  readonly keys: readonly string[];
  readonly ending: Ending | null;
  readonly winner: Seat | null;
  readonly log: readonly LoggedAction<ChessAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface ChessView {
  readonly board: readonly number[];
  readonly turn: Seat;
  readonly inCheck: boolean;
  /** Legal moves of the side to move as [from, to, promotion piece type or 0]. */
  readonly legal: readonly (readonly [number, number, number])[];
  readonly lastMove: readonly [number, number] | null;
  readonly ending: Ending | null;
  readonly winner: Seat | null;
  /** The game's moves in long algebraic notation (e2e4, e7e8q), oldest first. */
  readonly moves: readonly string[];
  readonly halfmove: number;
  /** Castling rights (bit mask) and en-passant target square: public information in chess. */
  readonly castling: number;
  readonly ep: number;
}

export type ChessEvent = GameEvent &
  (
    | {
        readonly type: 'piece.moved';
        readonly data: {
          readonly seat: Seat;
          readonly from: number;
          readonly to: number;
          readonly notation: string;
          readonly capture: boolean;
          readonly check: boolean;
        };
      }
    | { readonly type: 'game.over'; readonly data: { readonly ending: Ending; readonly winner: Seat | null } }
  );

export const ERROR_CODES = {
  finished: 'chess.finished',
  notYourTurn: 'chess.not-your-turn',
  illegal: 'chess.illegal',
  promotion: 'chess.promotion-required',
} as const;
export const RESULT_KEY = (ending: Ending): string => `chess.result.${ending}`;

const PROMOTION_TYPE: Readonly<Record<Promotion, number>> = { q: QUEEN, r: ROOK, b: BISHOP, n: KNIGHT };
const PROMOTION_LETTER = ['', '', 'n', 'b', 'r', 'q'];
export const squareName = (square: number): string =>
  `${String.fromCharCode(97 + (square % 8))}${8 - Math.floor(square / 8)}`;
const notation = (move: Move) =>
  `${squareName(move.from)}${squareName(move.to)}${PROMOTION_LETTER[move.promotion] ?? ''}`;

const positionOf = (state: ChessState) =>
  new Position(state.board, state.turn, state.castling, state.ep, state.halfmove, state.fullmove);

export function initialState(setup: JsonValue = null, _origin: RngState | null = null): ChessState | null {
  if (setup !== null) return null;
  const position = Position.initial();
  return {
    board: position.board,
    turn: 0,
    castling: position.castling,
    ep: -1,
    halfmove: 0,
    fullmove: 1,
    keys: [position.key()],
    ending: null,
    winner: null,
    log: [],
    setup: null,
    origin: null,
  };
}

/** Builds a state from FEN (tests and analysis only; games always start from the initial position). */
export function stateFromFen(fen: string): ChessState {
  const position = Position.fromFen(fen);
  return {
    board: position.board,
    turn: position.turn,
    castling: position.castling,
    ep: position.ep,
    halfmove: position.halfmove,
    fullmove: position.fullmove,
    keys: [position.key()],
    ending: null,
    winner: null,
    log: [],
    setup: null,
    origin: null,
  };
}

function findMove(state: ChessState, action: ChessAction): Move | 'promotion' | null {
  const candidates = positionOf(state)
    .legalMoves()
    .filter((move) => move.from === action.from && move.to === action.to);
  if (candidates.length === 0) return null;
  if (candidates.some((move) => move.promotion)) {
    if (!action.promotion) return 'promotion';
    return (
      candidates.find((move) => move.promotion === PROMOTION_TYPE[action.promotion as Promotion]) ?? null
    );
  }
  return action.promotion ? null : (candidates[0] ?? null);
}

export function validate(state: ChessState, action: ChessAction, actor: number): Validation {
  if (state.ending) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  const move = findMove(state, action);
  if (move === 'promotion') return { ok: false, code: ERROR_CODES.promotion };
  if (!move) return { ok: false, code: ERROR_CODES.illegal };
  return { ok: true };
}

export function play(state: ChessState, action: ChessAction): { state: ChessState; events: ChessEvent[] } {
  const move = findMove(state, action);
  if (!move || move === 'promotion') return { state, events: [] };
  const seat = state.turn;
  const position = positionOf(state);
  position.make(move);
  const key = position.key();
  const irreversible = position.halfmove === 0;
  const keys = irreversible ? [key] : [...state.keys, key];
  const replies = position.legalMoves();
  const check = position.inCheck();
  let ending: Ending | null = null;
  let winner: Seat | null = null;
  if (replies.length === 0) {
    ending = check ? 'checkmate' : 'stalemate';
    winner = check ? seat : null;
  } else if (position.insufficientMaterial()) ending = 'insufficient-material';
  else if (position.halfmove >= 100) ending = 'fifty-moves';
  else if (keys.filter((value) => value === key).length >= 3) ending = 'repetition';
  const events: ChessEvent[] = [
    {
      type: 'piece.moved',
      data: {
        seat,
        from: move.from,
        to: move.to,
        notation: notation(move),
        capture: move.captured !== 0,
        check,
      },
    },
  ];
  if (ending) events.push({ type: 'game.over', data: { ending, winner } });
  return {
    state: {
      ...state,
      board: position.board,
      turn: position.turn,
      castling: position.castling,
      ep: position.ep,
      halfmove: position.halfmove,
      fullmove: position.fullmove,
      keys,
      ending,
      winner,
      log: [...state.log, { seat, action }],
    },
    events,
  };
}

export const replayStep = (state: ChessState, seat: number, action: ChessAction): ChessState | null =>
  validate(state, action, seat).ok ? play(state, action).state : null;

export function viewOf(state: ChessState): ChessView {
  const position = positionOf(state);
  const last = state.log.at(-1)?.action;
  return {
    board: state.board,
    turn: state.turn,
    inCheck: position.inCheck(),
    legal: state.ending
      ? []
      : position.legalMoves().map((move) => [move.from, move.to, move.promotion] as const),
    lastMove: last ? [last.from, last.to] : null,
    ending: state.ending,
    winner: state.winner,
    moves: state.log.map(
      ({ action }) => `${squareName(action.from)}${squareName(action.to)}${action.promotion ?? ''}`,
    ),
    halfmove: state.halfmove,
    castling: state.castling,
    ep: state.ep,
  };
}

function status(state: ChessState): GameStatus {
  if (!state.ending) return { phase: 'ongoing' };
  const stats = { plies: state.log.length };
  return state.winner === null
    ? { phase: 'finished', result: drawResult(2, RESULT_KEY(state.ending), stats) }
    : { phase: 'finished', result: winResult(state.winner, 2, RESULT_KEY(state.ending), stats) };
}

const LETTER: Readonly<Record<number, Promotion>> = {
  [QUEEN]: 'q',
  [ROOK]: 'r',
  [BISHOP]: 'b',
  [KNIGHT]: 'n',
};
export const toAction = (move: {
  readonly from: number;
  readonly to: number;
  readonly promotion: number;
}): ChessAction =>
  move.promotion
    ? { type: 'move', from: move.from, to: move.to, promotion: LETTER[move.promotion] }
    : { type: 'move', from: move.from, to: move.to };

export const rules: GameRules<ChessConfig, ChessState, ChessAction, ChessView, ChessEvent> = {
  setup: () => {
    const state = initialState();
    if (!state) throw new Error('chess setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (state.ending ? [] : [state.turn]),
  validate: (state, action, actor) => validate(state, action, actor),
  apply: (state, action) => play(state, action),
  view: viewOf,
  status,
  legalActions: (state, actor) =>
    state.ending || actor !== state.turn ? [] : positionOf(state).legalMoves().map(toAction),
};

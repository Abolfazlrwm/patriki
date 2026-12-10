import {
  drawResult,
  nextInt,
  rngOrigin,
  winResult,
  type GameEvent,
  type GameRules,
  type GameStatus,
  type JsonValue,
  type LoggedAction,
  type RngState,
  type SeatIndex,
  type Validation,
  type Viewer,
} from '@patriki/game-sdk';

/**
 * Dominoes, the draw game for two players with a double-six set. Each player gets seven tiles; the
 * other fourteen form the boneyard. The holder of the highest double (or, without doubles, the
 * heaviest tile) leads with it. On your turn, play a tile whose number matches an open end; if you
 * cannot, draw from the boneyard until you can, or pass when it is empty. Emptying your hand wins
 * and scores the pips left in the opponent's hand. If both players pass in a row the game is
 * blocked and the lighter hand wins (equal hands draw).
 */
export type Seat = 0 | 1;
export type End = 'left' | 'right';
export type DominoesConfig = Readonly<Record<string, never>>;
export type DominoesAction =
  | { readonly type: 'play'; readonly tile: number; readonly end: End }
  | { readonly type: 'draw' }
  | { readonly type: 'pass' };

/** Tile index → its two numbers [low, high]. */
export const TILES: readonly (readonly [number, number])[] = (() => {
  const tiles: [number, number][] = [];
  for (let a = 0; a <= 6; a += 1) for (let b = a; b <= 6; b += 1) tiles.push([a, b]);
  return tiles;
})();
export const pips = (tile: number): number => (TILES[tile]?.[0] ?? 0) + (TILES[tile]?.[1] ?? 0);

export type Placed = { readonly tile: number; readonly left: number; readonly right: number };

export interface DominoesState {
  readonly hands: readonly [readonly number[], readonly number[]];
  readonly boneyard: readonly number[];
  readonly line: readonly Placed[];
  readonly lead: number;
  readonly turn: Seat;
  readonly passes: number;
  /** Numbers each seat has been seen not to hold (it drew or passed while they were open). */
  readonly lacks: readonly [readonly number[], readonly number[]];
  readonly winner: Seat | null;
  readonly blocked: boolean;
  readonly log: readonly LoggedAction<DominoesAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface DominoesView {
  readonly hand: readonly number[];
  readonly handSizes: readonly [number, number];
  readonly boneyard: number;
  readonly line: readonly Placed[];
  readonly ends: readonly [number, number] | null;
  readonly lead: number | null;
  readonly turn: Seat;
  readonly lacks: readonly [readonly number[], readonly number[]];
  readonly over: boolean;
  readonly winner: Seat | null;
  /** Both hands, revealed only when the game is over. */
  readonly revealed: readonly [readonly number[], readonly number[]] | null;
}

export type DominoesEvent = GameEvent &
  (
    | {
        readonly type: 'tile.played';
        readonly data: { readonly seat: Seat; readonly tile: number; readonly end: End };
      }
    | { readonly type: 'tile.drawn'; readonly data: { readonly seat: Seat } }
    | { readonly type: 'turn.passed'; readonly data: { readonly seat: Seat } }
  );

export const RESULT_KEYS = {
  domino: 'dominoes.result.domino',
  blocked: 'dominoes.result.blocked',
  draw: 'dominoes.result.draw',
} as const;
export const ERROR_CODES = {
  finished: 'dominoes.finished',
  notYourTurn: 'dominoes.not-your-turn',
  notInHand: 'dominoes.not-in-hand',
  noMatch: 'dominoes.no-match',
  mustLead: 'dominoes.must-lead',
  canPlay: 'dominoes.can-play',
  boneyardEmpty: 'dominoes.boneyard-empty',
  mustDraw: 'dominoes.must-draw',
} as const;

const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);
export const endsOf = (line: readonly Placed[]): readonly [number, number] | null =>
  line.length === 0 ? null : [line[0]?.left ?? 0, line.at(-1)?.right ?? 0];

/** Ends a tile may be played on (empty when it does not fit). */
export function fits(state: Pick<DominoesState, 'line' | 'lead'>, tile: number): End[] {
  const ends = endsOf(state.line);
  if (!ends) return tile === state.lead ? ['left'] : [];
  const [a, b] = TILES[tile] ?? [-1, -1];
  const result: End[] = [];
  if (a === ends[0] || b === ends[0]) result.push('left');
  if (a === ends[1] || b === ends[1]) result.push('right');
  return result;
}

const playable = (state: DominoesState, seat: Seat) =>
  state.hands[seat].some((tile) => fits(state, tile).length > 0);

export function initialState(setup: JsonValue = null, origin: RngState | null = null): DominoesState | null {
  if (setup !== null || origin === null) return null;
  const deck = TILES.map((_, index) => index);
  let rng = origin;
  for (let index = deck.length - 1; index > 0; index -= 1) {
    const [pick, next] = nextInt(rng, index + 1);
    rng = next;
    const swap = deck[index] ?? 0;
    deck[index] = deck[pick] ?? 0;
    deck[pick] = swap;
  }
  const hands: [number[], number[]] = [deck.slice(0, 7), deck.slice(7, 14)];
  const boneyard = deck.slice(14);
  const isDouble = (tile: number) => TILES[tile]?.[0] === TILES[tile]?.[1];
  const all = [...hands[0], ...hands[1]];
  const doubles = all.filter(isDouble);
  const lead = (doubles.length > 0 ? doubles : all).reduce((best, tile) =>
    pips(tile) > pips(best) || (pips(tile) === pips(best) && tile > best) ? tile : best,
  );
  const turn: Seat = hands[0].includes(lead) ? 0 : 1;
  return {
    hands,
    boneyard,
    line: [],
    lead,
    turn,
    passes: 0,
    lacks: [[], []],
    winner: null,
    blocked: false,
    log: [],
    setup: null,
    origin,
  };
}

export const isOver = (state: DominoesState): boolean => state.winner !== null || state.blocked;

export function validate(state: DominoesState, action: DominoesAction, actor: SeatIndex): Validation {
  if (isOver(state)) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  const seat = state.turn;
  if (action.type === 'play') {
    if (!state.hands[seat].includes(action.tile)) return { ok: false, code: ERROR_CODES.notInHand };
    if (state.line.length === 0 && action.tile !== state.lead)
      return { ok: false, code: ERROR_CODES.mustLead };
    if (
      !fits(state, action.tile).includes(action.end) &&
      !(state.line.length === 0 && action.tile === state.lead)
    )
      return { ok: false, code: ERROR_CODES.noMatch };
    return { ok: true };
  }
  if (playable(state, seat)) return { ok: false, code: ERROR_CODES.canPlay };
  if (action.type === 'draw')
    return state.boneyard.length > 0 ? { ok: true } : { ok: false, code: ERROR_CODES.boneyardEmpty };
  return state.boneyard.length === 0 ? { ok: true } : { ok: false, code: ERROR_CODES.mustDraw };
}

export function play(
  state: DominoesState,
  action: DominoesAction,
  actor: SeatIndex,
): { state: DominoesState; events: DominoesEvent[] } {
  const seat: Seat = actor === 1 ? 1 : 0;
  const log = [...state.log, { seat, action }];
  const ends = endsOf(state.line);
  const noteLack = (): [readonly number[], readonly number[]] => {
    const lacks: [readonly number[], readonly number[]] = [state.lacks[0], state.lacks[1]];
    if (ends) lacks[seat] = [...new Set([...state.lacks[seat], ends[0], ends[1]])].sort((a, b) => a - b);
    return lacks;
  };
  if (action.type === 'draw') {
    const [tile, ...rest] = state.boneyard;
    const hands: [readonly number[], readonly number[]] = [state.hands[0], state.hands[1]];
    hands[seat] = [...state.hands[seat], tile ?? 0];
    return {
      state: { ...state, hands, boneyard: rest, lacks: noteLack(), log },
      events: [{ type: 'tile.drawn', data: { seat } }],
    };
  }
  if (action.type === 'pass') {
    const passes = state.passes + 1;
    return {
      state: { ...state, passes, blocked: passes >= 2, turn: other(seat), lacks: noteLack(), log },
      events: [{ type: 'turn.passed', data: { seat } }],
    };
  }
  const [a, b] = TILES[action.tile] ?? [0, 0];
  let line: Placed[];
  if (!ends) line = [{ tile: action.tile, left: a, right: b }];
  else if (action.end === 'left')
    line = [{ tile: action.tile, left: a === ends[0] ? b : a, right: ends[0] }, ...state.line];
  else line = [...state.line, { tile: action.tile, left: ends[1], right: a === ends[1] ? b : a }];
  const hands: [readonly number[], readonly number[]] = [state.hands[0], state.hands[1]];
  hands[seat] = state.hands[seat].filter((tile) => tile !== action.tile);
  const won = hands[seat].length === 0;
  return {
    state: {
      ...state,
      hands,
      line,
      passes: 0,
      turn: won ? seat : other(seat),
      winner: won ? seat : null,
      log,
    },
    events: [{ type: 'tile.played', data: { seat, tile: action.tile, end: action.end } }],
  };
}

export const replayStep = (
  state: DominoesState,
  seat: number,
  action: DominoesAction,
): DominoesState | null => (validate(state, action, seat).ok ? play(state, action, seat).state : null);

export function viewOf(state: DominoesState, viewer: Viewer): DominoesView {
  const own = viewer.kind === 'seat' && (viewer.seat === 0 || viewer.seat === 1) ? viewer.seat : null;
  const over = isOver(state);
  return {
    hand: own === null ? [] : state.hands[own],
    handSizes: [state.hands[0].length, state.hands[1].length],
    boneyard: state.boneyard.length,
    line: state.line,
    ends: endsOf(state.line),
    lead: state.line.length === 0 ? state.lead : null,
    turn: state.turn,
    lacks: state.lacks,
    over,
    winner: state.winner,
    revealed: over ? state.hands : null,
  };
}

const handPips = (hand: readonly number[]) => hand.reduce((sum, tile) => sum + pips(tile), 0);

function status(state: DominoesState): GameStatus {
  if (state.winner !== null)
    return {
      phase: 'finished',
      result: winResult(state.winner, 2, RESULT_KEYS.domino, {
        points: handPips(state.hands[other(state.winner)]),
      }),
    };
  if (!state.blocked) return { phase: 'ongoing' };
  const [a, b] = [handPips(state.hands[0]), handPips(state.hands[1])];
  if (a === b) return { phase: 'finished', result: drawResult(2, RESULT_KEYS.draw, { pips: [a, b] }) };
  const winner: Seat = a < b ? 0 : 1;
  return { phase: 'finished', result: winResult(winner, 2, RESULT_KEYS.blocked, { pips: [a, b] }) };
}

export const rules: GameRules<DominoesConfig, DominoesState, DominoesAction, DominoesView, DominoesEvent> = {
  setup: ({ seed }) => {
    const state = initialState(null, rngOrigin(seed));
    if (!state) throw new Error('dominoes setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (isOver(state) ? [] : [state.turn]),
  validate,
  apply: play,
  view: viewOf,
  status,
  legalActions: (state, actor) => {
    if (isOver(state) || actor !== state.turn) return [];
    const seat = state.turn;
    const plays = state.hands[seat].flatMap((tile) =>
      fits(state, tile).map((end) => ({ type: 'play' as const, tile, end })),
    );
    if (plays.length > 0) return plays;
    return state.boneyard.length > 0 ? [{ type: 'draw' as const }] : [{ type: 'pass' as const }];
  },
};

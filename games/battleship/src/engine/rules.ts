import {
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
 * Battleship on a 10×10 grid with a fleet of five ships (5, 4, 3, 3, 2). Fleets are dealt at random
 * by the authority's RNG; each player may re-deal up to 20 times and then declares ready. After both
 * are ready, players fire one shot per turn; seat 0 fires first. Sinking every ship wins. A player
 * only ever sees their own fleet; enemy ships appear in a view only once sunk.
 */
export const SIZE = 10;
export const FLEET = [5, 4, 3, 3, 2] as const;
export const MAX_SHUFFLES = 20;
export type Seat = 0 | 1;
export type BattleshipConfig = Readonly<Record<string, never>>;
export type BattleshipAction =
  | { readonly type: 'shuffle' }
  | { readonly type: 'ready' }
  | { readonly type: 'fire'; readonly cell: number };

export type Ship = { readonly size: number; readonly cells: readonly number[] };
export type Phase = 'placement' | 'battle' | 'over';

export interface BattleshipState {
  readonly fleets: readonly [readonly Ship[], readonly Ship[]];
  /** Cells each seat has fired at (on the opponent's grid), in order. */
  readonly shots: readonly [readonly number[], readonly number[]];
  readonly ready: readonly [boolean, boolean];
  readonly shuffles: readonly [number, number];
  readonly phase: Phase;
  readonly turn: Seat;
  readonly winner: Seat | null;
  readonly rng: RngState;
  readonly log: readonly LoggedAction<BattleshipAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export type Mark = 'hit' | 'miss';
export interface BattleshipView {
  readonly phase: Phase;
  readonly turn: Seat;
  readonly winner: Seat | null;
  readonly ready: readonly [boolean, boolean];
  /** The viewer's own fleet with hits marked (empty for spectators). */
  readonly ownShips: readonly {
    readonly size: number;
    readonly cells: readonly number[];
    readonly sunk: boolean;
  }[];
  /** Shots received by each seat's grid: cell → hit/miss. */
  readonly grids: readonly [Readonly<Record<string, Mark>>, Readonly<Record<string, Mark>>];
  /** Sunk ships of each seat (revealed to everyone). */
  readonly sunk: readonly [readonly Ship[], readonly Ship[]];
  readonly shufflesLeft: number;
  readonly lastShot: { readonly seat: Seat; readonly cell: number } | null;
}

export type BattleshipEvent = GameEvent &
  (
    | { readonly type: 'fleet.shuffled'; readonly data: { readonly seat: Seat } }
    | { readonly type: 'player.ready'; readonly data: { readonly seat: Seat } }
    | {
        readonly type: 'shot.fired';
        readonly data: {
          readonly seat: Seat;
          readonly cell: number;
          readonly hit: boolean;
          readonly sunk: number | null;
        };
      }
  );

export const RESULT_KEYS = { fleet: 'battleship.result.fleet-sunk' } as const;
export const ERROR_CODES = {
  finished: 'battleship.finished',
  notYourTurn: 'battleship.not-your-turn',
  phase: 'battleship.wrong-phase',
  alreadyReady: 'battleship.already-ready',
  noShuffles: 'battleship.no-shuffles',
  repeated: 'battleship.repeated',
} as const;

/** Deals a fleet with the RNG: ships never overlap and stay on the grid. */
export function dealFleet(rng: RngState): { fleet: Ship[]; rng: RngState } {
  let state = rng;
  const taken = new Set<number>();
  const fleet: Ship[] = [];
  for (const size of FLEET) {
    for (;;) {
      const [vertical, r1] = nextInt(state, 2);
      const [row, r2] = nextInt(r1, vertical ? SIZE - size + 1 : SIZE);
      const [column, r3] = nextInt(r2, vertical ? SIZE : SIZE - size + 1);
      state = r3;
      const cells = Array.from({ length: size }, (_, k) =>
        vertical ? (row + k) * SIZE + column : row * SIZE + column + k,
      );
      if (cells.some((cell) => taken.has(cell))) continue;
      for (const cell of cells) taken.add(cell);
      fleet.push({ size, cells });
      break;
    }
  }
  return { fleet, rng: state };
}

export function initialState(
  setup: JsonValue = null,
  origin: RngState | null = null,
): BattleshipState | null {
  if (setup !== null || origin === null) return null;
  const first = dealFleet(origin);
  const second = dealFleet(first.rng);
  return {
    fleets: [first.fleet, second.fleet],
    shots: [[], []],
    ready: [false, false],
    shuffles: [0, 0],
    phase: 'placement',
    turn: 0,
    winner: null,
    rng: second.rng,
    log: [],
    setup: null,
    origin,
  };
}

const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);
const sunkShips = (fleet: readonly Ship[], incoming: readonly number[]) =>
  fleet.filter((ship) => ship.cells.every((cell) => incoming.includes(cell)));

export function validate(state: BattleshipState, action: BattleshipAction, actor: SeatIndex): Validation {
  if (state.phase === 'over') return { ok: false, code: ERROR_CODES.finished };
  if (actor !== 0 && actor !== 1) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (action.type === 'fire') {
    if (state.phase !== 'battle') return { ok: false, code: ERROR_CODES.phase };
    if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
    if (state.shots[actor].includes(action.cell)) return { ok: false, code: ERROR_CODES.repeated };
    return { ok: true };
  }
  if (state.phase !== 'placement') return { ok: false, code: ERROR_CODES.phase };
  if (state.ready[actor]) return { ok: false, code: ERROR_CODES.alreadyReady };
  if (action.type === 'shuffle' && state.shuffles[actor] >= MAX_SHUFFLES)
    return { ok: false, code: ERROR_CODES.noShuffles };
  return { ok: true };
}

export function play(
  state: BattleshipState,
  action: BattleshipAction,
  actor: SeatIndex,
): { state: BattleshipState; events: BattleshipEvent[] } {
  const seat: Seat = actor === 1 ? 1 : 0;
  const log = [...state.log, { seat, action }];
  if (action.type === 'shuffle') {
    const dealt = dealFleet(state.rng);
    const fleets: [readonly Ship[], readonly Ship[]] = [state.fleets[0], state.fleets[1]];
    fleets[seat] = dealt.fleet;
    const shuffles: [number, number] = [state.shuffles[0], state.shuffles[1]];
    shuffles[seat] += 1;
    return {
      state: { ...state, fleets, shuffles, rng: dealt.rng, log },
      events: [{ type: 'fleet.shuffled', visibility: { seats: [seat] }, data: { seat } }],
    };
  }
  if (action.type === 'ready') {
    const ready: [boolean, boolean] = [state.ready[0], state.ready[1]];
    ready[seat] = true;
    return {
      state: { ...state, ready, phase: ready[0] && ready[1] ? 'battle' : 'placement', log },
      events: [{ type: 'player.ready', data: { seat } }],
    };
  }
  const shots: [readonly number[], readonly number[]] = [state.shots[0], state.shots[1]];
  shots[seat] = [...state.shots[seat], action.cell];
  const target = state.fleets[other(seat)];
  const ship = target.find((candidate) => candidate.cells.includes(action.cell));
  const sunkNow = ship && ship.cells.every((cell) => shots[seat].includes(cell)) ? ship.size : null;
  const allSunk = target.every((candidate) => candidate.cells.every((cell) => shots[seat].includes(cell)));
  return {
    state: {
      ...state,
      shots,
      turn: allSunk ? state.turn : other(seat),
      phase: allSunk ? 'over' : 'battle',
      winner: allSunk ? seat : null,
      log,
    },
    events: [
      { type: 'shot.fired', data: { seat, cell: action.cell, hit: ship !== undefined, sunk: sunkNow } },
    ],
  };
}

export const replayStep = (
  state: BattleshipState,
  seat: number,
  action: BattleshipAction,
): BattleshipState | null => (validate(state, action, seat).ok ? play(state, action, seat).state : null);

export function viewOf(state: BattleshipState, viewer: Viewer): BattleshipView {
  // Grid of seat s receives the shots fired by the other seat.
  const grid = (seat: Seat): Readonly<Record<string, Mark>> => {
    const incoming = state.shots[other(seat)];
    const marks: Record<string, Mark> = {};
    for (const cell of incoming)
      marks[String(cell)] = state.fleets[seat].some((ship) => ship.cells.includes(cell)) ? 'hit' : 'miss';
    return marks;
  };
  const own: Seat | null =
    viewer.kind === 'seat' && (viewer.seat === 0 || viewer.seat === 1) ? viewer.seat : null;
  const ownShips =
    own === null
      ? []
      : state.fleets[own].map((ship) => ({
          size: ship.size,
          cells: ship.cells,
          sunk: ship.cells.every((cell) => state.shots[other(own)].includes(cell)),
        }));
  const last = [...state.log].reverse().find((entry) => entry.action.type === 'fire');
  return {
    phase: state.phase,
    turn: state.turn,
    winner: state.winner,
    ready: state.ready,
    ownShips,
    grids: [grid(0), grid(1)],
    sunk: [sunkShips(state.fleets[0], state.shots[1]), sunkShips(state.fleets[1], state.shots[0])],
    shufflesLeft: own === null ? 0 : MAX_SHUFFLES - state.shuffles[own],
    lastShot:
      last && last.action.type === 'fire' ? { seat: last.seat === 1 ? 1 : 0, cell: last.action.cell } : null,
  };
}

const status = (state: BattleshipState): GameStatus =>
  state.winner === null
    ? { phase: 'ongoing' }
    : {
        phase: 'finished',
        result: winResult(state.winner, 2, RESULT_KEYS.fleet, { shots: state.shots[state.winner].length }),
      };

export const rules: GameRules<
  BattleshipConfig,
  BattleshipState,
  BattleshipAction,
  BattleshipView,
  BattleshipEvent
> = {
  setup: ({ seed }) => {
    const state = initialState(null, rngOrigin(seed));
    if (!state) throw new Error('battleship setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) =>
    state.phase === 'over'
      ? []
      : state.phase === 'battle'
        ? [state.turn]
        : ([0, 1] as const).filter((seat) => !state.ready[seat]),
  validate,
  apply: play,
  view: viewOf,
  status,
  legalActions: (state, actor) => {
    if (state.phase === 'placement') {
      if (actor !== 0 && actor !== 1) return [];
      if (state.ready[actor]) return [];
      // Readying is the only placement action offered to random play and AI fallbacks.
      return [{ type: 'ready' as const }];
    }
    if (state.phase !== 'battle' || actor !== state.turn) return [];
    const fired = new Set(state.shots[state.turn]);
    return Array.from({ length: SIZE * SIZE }, (_, cell) => cell)
      .filter((cell) => !fired.has(cell))
      .map((cell) => ({ type: 'fire' as const, cell }));
  },
};

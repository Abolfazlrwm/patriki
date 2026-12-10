import {
  soloResult,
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
 * Breakout. A 400 × 300 field with rows of bricks at the top and a paddle at the bottom. On every
 * tick the paddle moves toward the player's aim (at most 9 units per tick) and the ball moves in
 * four sub-steps, bouncing off the walls, the paddle and bricks; a brick that is hit disappears and
 * scores (higher rows score more). Where the ball meets the paddle sets its new angle. The ball sits
 * on the paddle until it is launched (or launches itself after three seconds). Losing the ball
 * below the paddle costs one of three lives. Clearing every brick advances to the next level, with
 * one more row and a faster ball; clearing level 3 wins. The game ends when no lives are left, or
 * after 20,000 ticks. The physics is deterministic (no randomness).
 */
export type BreakoutConfig = Readonly<Record<string, never>>;
export type BreakoutAction = { readonly type: 'tick'; readonly aim: number | null; readonly launch: boolean };

export const FIELD = { width: 400, height: 300 } as const;
export const PADDLE = { width: 64, height: 8, y: 280, speed: 9 } as const;
export const BALL = 6;
export const COLUMNS = 8;
export const BRICK = { width: 46, height: 14, gap: 2, top: 40 } as const;
export const LEVELS = 3;
export const LIVES = 3;
export const MAX_TICKS = 20000;
export const AUTO_LAUNCH = 90;
export const TICK_MS = 33;
const SUBSTEPS = 4;
const LEFT = (FIELD.width - COLUMNS * BRICK.width - (COLUMNS - 1) * BRICK.gap) / 2;

export interface Ball {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

export interface BreakoutState {
  readonly level: number;
  readonly lives: number;
  readonly score: number;
  /** Remaining bricks as indices (row × COLUMNS + column). */
  readonly bricks: readonly number[];
  readonly ball: Ball;
  readonly paddle: number;
  readonly serving: boolean;
  readonly serveTicks: number;
  readonly ticks: number;
  readonly over: boolean;
  readonly won: boolean;
  readonly log: readonly LoggedAction<BreakoutAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface BreakoutView {
  readonly field: { readonly width: number; readonly height: number };
  readonly bricks: readonly {
    readonly index: number;
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly row: number;
  }[];
  readonly ball: { readonly x: number; readonly y: number; readonly size: number };
  readonly paddle: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  readonly level: number;
  readonly lives: number;
  readonly score: number;
  readonly serving: boolean;
  readonly tickMs: number;
  readonly over: boolean;
  readonly won: boolean;
}

export type BreakoutEvent = GameEvent &
  (
    | { readonly type: 'brick.hit'; readonly data: { readonly brick: number; readonly score: number } }
    | { readonly type: 'ball.lost'; readonly data: { readonly lives: number } }
    | { readonly type: 'level.cleared'; readonly data: { readonly level: number } }
  );

export const RESULT_KEYS = { won: 'breakout.result.won', lost: 'breakout.result.lost' } as const;
export const ERROR_CODES = { finished: 'breakout.finished', notYourTurn: 'breakout.not-your-turn' } as const;

export const rowsFor = (level: number): number => 3 + level;
export const speedFor = (level: number): number => 3.2 + level * 0.8;
/** Points for a brick in `row` (top rows score more). */
export const pointsFor = (row: number, rows: number): number => (rows - row) * 10;
const round3 = (value: number) => Math.round(value * 1000) / 1000;

export function brickRect(index: number): {
  x: number;
  y: number;
  width: number;
  height: number;
  row: number;
} {
  const row = Math.floor(index / COLUMNS);
  const column = index % COLUMNS;
  return {
    x: LEFT + column * (BRICK.width + BRICK.gap),
    y: BRICK.top + row * (BRICK.height + BRICK.gap),
    width: BRICK.width,
    height: BRICK.height,
    row,
  };
}

const servedBall = (paddle: number): Ball => ({ x: paddle, y: PADDLE.y - BALL, vx: 0, vy: 0 });
const levelBricks = (level: number) => Array.from({ length: rowsFor(level) * COLUMNS }, (_, index) => index);

export function initialState(setup: JsonValue = null, origin: RngState | null = null): BreakoutState | null {
  if (
    origin !== null ||
    typeof setup !== 'object' ||
    setup === null ||
    Array.isArray(setup) ||
    Object.keys(setup).length > 0
  )
    return null;
  const paddle = FIELD.width / 2;
  return {
    level: 1,
    lives: LIVES,
    score: 0,
    bricks: levelBricks(1),
    ball: servedBall(paddle),
    paddle,
    serving: true,
    serveTicks: 0,
    ticks: 0,
    over: false,
    won: false,
    log: [],
    setup: {},
    origin,
  };
}

export function validate(state: BreakoutState, action: BreakoutAction, actor: SeatIndex): Validation {
  if (state.over) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== 0) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (action.aim !== null && (!Number.isFinite(action.aim) || action.aim < 0 || action.aim > FIELD.width))
    return { ok: false, code: ERROR_CODES.notYourTurn };
  return { ok: true };
}

const overlaps = (ball: Ball, rect: { x: number; y: number; width: number; height: number }) =>
  ball.x + BALL / 2 > rect.x &&
  ball.x - BALL / 2 < rect.x + rect.width &&
  ball.y + BALL / 2 > rect.y &&
  ball.y - BALL / 2 < rect.y + rect.height;

export function play(
  state: BreakoutState,
  action: BreakoutAction,
  actor: SeatIndex,
): { state: BreakoutState; events: BreakoutEvent[] } {
  const log = [...state.log, { seat: actor, action }];
  const ticks = state.ticks + 1;
  const limit = ticks >= MAX_TICKS;
  const half = PADDLE.width / 2;
  const target = action.aim ?? state.paddle;
  const move = Math.max(-PADDLE.speed, Math.min(PADDLE.speed, target - state.paddle));
  const paddle = round3(Math.max(half, Math.min(FIELD.width - half, state.paddle + move)));
  if (state.serving) {
    const serveTicks = state.serveTicks + 1;
    if (!action.launch && serveTicks < AUTO_LAUNCH) {
      return {
        state: { ...state, paddle, ball: servedBall(paddle), serveTicks, ticks, over: limit, log },
        events: [],
      };
    }
    const speed = speedFor(state.level);
    const vx = round3(speed * 0.5 * (state.level % 2 === 1 ? 1 : -1));
    const launched = { ...servedBall(paddle), vx, vy: round3(-Math.sqrt(speed * speed - vx * vx)) };
    return {
      state: { ...state, paddle, ball: launched, serving: false, serveTicks: 0, ticks, over: limit, log },
      events: [],
    };
  }
  const events: BreakoutEvent[] = [];
  let { x, y, vx, vy } = state.ball;
  let bricks = state.bricks;
  let score = state.score;
  const rows = rowsFor(state.level);
  for (let sub = 0; sub < SUBSTEPS; sub += 1) {
    // Horizontal movement and collisions.
    x += vx / SUBSTEPS;
    if (x - BALL / 2 < 0 || x + BALL / 2 > FIELD.width) {
      vx = -vx;
      x = Math.max(BALL / 2, Math.min(FIELD.width - BALL / 2, x));
    }
    const hitX = bricks.find((brick) => overlaps({ x, y, vx, vy }, brickRect(brick)));
    if (hitX !== undefined) {
      bricks = bricks.filter((brick) => brick !== hitX);
      score += pointsFor(brickRect(hitX).row, rows);
      events.push({ type: 'brick.hit', data: { brick: hitX, score } });
      x -= vx / SUBSTEPS;
      vx = -vx;
    }
    // Vertical movement and collisions.
    y += vy / SUBSTEPS;
    if (y - BALL / 2 < 0) {
      vy = Math.abs(vy);
      y = BALL / 2;
    }
    const hitY = bricks.find((brick) => overlaps({ x, y, vx, vy }, brickRect(brick)));
    if (hitY !== undefined) {
      bricks = bricks.filter((brick) => brick !== hitY);
      score += pointsFor(brickRect(hitY).row, rows);
      events.push({ type: 'brick.hit', data: { brick: hitY, score } });
      y -= vy / SUBSTEPS;
      vy = -vy;
    }
    if (
      vy > 0 &&
      overlaps(
        { x, y, vx, vy },
        { x: paddle - half, y: PADDLE.y, width: PADDLE.width, height: PADDLE.height },
      )
    ) {
      const speed = speedFor(state.level);
      const offset = Math.max(-1, Math.min(1, (x - paddle) / half));
      vx = speed * offset * 0.85;
      vy = -Math.sqrt(speed * speed - vx * vx);
      y = PADDLE.y - BALL / 2;
    }
  }
  const ball = { x: round3(x), y: round3(y), vx: round3(vx), vy: round3(vy) };
  if (bricks.length === 0) {
    events.push({ type: 'level.cleared', data: { level: state.level } });
    if (state.level >= LEVELS) {
      return { state: { ...state, paddle, ball, bricks, score, won: true, over: true, ticks, log }, events };
    }
    const level = state.level + 1;
    return {
      state: {
        ...state,
        level,
        bricks: levelBricks(level),
        score,
        paddle,
        ball: servedBall(paddle),
        serving: true,
        serveTicks: 0,
        ticks,
        over: limit,
        log,
      },
      events,
    };
  }
  if (ball.y - BALL / 2 > FIELD.height) {
    const lives = state.lives - 1;
    events.push({ type: 'ball.lost', data: { lives } });
    return {
      state: {
        ...state,
        lives,
        bricks,
        score,
        paddle,
        ball: servedBall(paddle),
        serving: true,
        serveTicks: 0,
        ticks,
        over: lives <= 0 || limit,
        log,
      },
      events,
    };
  }
  return { state: { ...state, bricks, score, paddle, ball, ticks, over: limit, log }, events };
}

export const replayStep = (
  state: BreakoutState,
  seat: number,
  action: BreakoutAction,
): BreakoutState | null => (validate(state, action, seat).ok ? play(state, action, seat).state : null);

export function viewOf(state: BreakoutState, _viewer: Viewer): BreakoutView {
  return {
    field: FIELD,
    bricks: state.bricks.map((index) => ({ index, ...brickRect(index) })),
    ball: { x: state.ball.x, y: state.ball.y, size: BALL },
    paddle: { x: state.paddle, y: PADDLE.y, width: PADDLE.width, height: PADDLE.height },
    level: state.level,
    lives: state.lives,
    score: state.score,
    serving: state.serving,
    tickMs: TICK_MS,
    over: state.over,
    won: state.won,
  };
}

function status(state: BreakoutState): GameStatus {
  if (!state.over) return { phase: 'ongoing' };
  return {
    phase: 'finished',
    result: soloResult(state.won, state.won ? RESULT_KEYS.won : RESULT_KEYS.lost, {
      score: state.score,
      stats: { level: state.level },
    }),
  };
}

/** A few representative inputs: stay, move to either side or to the ball, launch. */
export function legalActions(state: BreakoutState, actor: SeatIndex): BreakoutAction[] {
  if (state.over || actor !== 0) return [];
  return [
    { type: 'tick', aim: null, launch: false },
    { type: 'tick', aim: 0, launch: false },
    { type: 'tick', aim: FIELD.width, launch: false },
    { type: 'tick', aim: round3(Math.max(0, Math.min(FIELD.width, state.ball.x))), launch: state.serving },
  ];
}

export const rules: GameRules<BreakoutConfig, BreakoutState, BreakoutAction, BreakoutView, BreakoutEvent> = {
  setup: () => {
    const state = initialState({}, null);
    if (!state) throw new Error('breakout setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (state.over ? [] : [0]),
  validate,
  apply: play,
  view: viewOf,
  status,
  legalActions,
};

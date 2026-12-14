import { useBoardMotion } from '@patriki/ui';
/**
 * Ludo renderer: a 15 × 15 board drawn in SVG (yards in the corners, the 52-square track around the
 * cross, coloured home columns and the centre). Tokens are absolutely positioned elements over the
 * board; tokens that can move are buttons with spoken descriptions, so the game is playable with
 * the keyboard. The board keeps one orientation in both languages.
 */
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { Button, cx, LiveRegion } from '@patriki/ui';
import {
  HOME,
  LAST_TRACK,
  SAFE_SQUARES,
  YARD,
  type LudoAction,
  type LudoEvent,
  type LudoView,
} from '../engine/rules.js';

export type LudoBoardProps = GameRendererProps<LudoView, LudoAction, LudoEvent>;

type Cell = readonly [column: number, row: number];
export const COLORS = ['#e5484d', '#30a46c', '#e2b203', '#3e63dd'] as const;

/** Track square → grid cell, clockwise from red's start square. */
export const TRACK_CELLS: readonly Cell[] = (() => {
  const cells: Cell[] = [];
  const line = (from: Cell, step: Cell, count: number) => {
    for (let index = 0; index < count; index += 1)
      cells.push([from[0] + step[0] * index, from[1] + step[1] * index]);
  };
  line([1, 6], [1, 0], 5);
  line([6, 5], [0, -1], 6);
  line([7, 0], [1, 0], 1);
  line([8, 0], [0, 1], 6);
  line([9, 6], [1, 0], 6);
  line([14, 7], [0, 1], 1);
  line([14, 8], [-1, 0], 6);
  line([8, 9], [0, 1], 6);
  line([7, 14], [-1, 0], 1);
  line([6, 14], [0, -1], 6);
  line([5, 8], [-1, 0], 6);
  line([0, 7], [0, -1], 1);
  line([0, 6], [1, 0], 1);
  return cells;
})();

const HOME_COLUMN: Readonly<Record<number, (step: number) => Cell>> = {
  0: (step) => [1 + step, 7],
  1: (step) => [7, 1 + step],
  2: (step) => [13 - step, 7],
  3: (step) => [7, 13 - step],
};
const HOME_SPOT: readonly Cell[] = [
  [6.25, 7],
  [7, 6.25],
  [7.75, 7],
  [7, 7.75],
];
const YARD_ORIGIN: readonly Cell[] = [
  [0, 0],
  [9, 0],
  [9, 9],
  [0, 9],
];

/** Centre of a token (in cell units, before the +0.5 centring) for a colour and progress. */
export function tokenCell(color: number, progress: number, token: number): Cell {
  if (progress === YARD) {
    const [x, y] = YARD_ORIGIN[color] ?? [0, 0];
    return [x + 1.5 + (token % 2) * 2, y + 1.5 + Math.floor(token / 2) * 2];
  }
  if (progress === HOME) return HOME_SPOT[color] ?? [7, 7];
  if (progress > LAST_TRACK) return HOME_COLUMN[color]?.(progress - LAST_TRACK - 1) ?? [7, 7];
  return TRACK_CELLS[(color * 13 + progress) % 52] ?? [7, 7];
}

function BoardArt() {
  return (
    <svg viewBox="0 0 15 15" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <rect x={0} y={0} width={15} height={15} fill="#f6f0e2" />
      {YARD_ORIGIN.map(([x, y], color) => (
        <g key={color}>
          <rect x={x} y={y} width={6} height={6} fill={COLORS[color]} />
          <rect x={x + 0.8} y={y + 0.8} width={4.4} height={4.4} rx={0.4} fill="#f6f0e2" />
        </g>
      ))}
      {TRACK_CELLS.map(([x, y], square) => {
        const startColor = [0, 13, 26, 39].indexOf(square);
        return (
          <g key={square}>
            <rect
              x={x}
              y={y}
              width={1}
              height={1}
              fill={startColor >= 0 ? COLORS[startColor] : '#ffffff'}
              stroke="#121526"
              strokeWidth={0.04}
            />
            {SAFE_SQUARES.includes(square) && startColor < 0 ? (
              <text x={x + 0.5} y={y + 0.72} textAnchor="middle" fontSize={0.7} fill="#121526">
                ★
              </text>
            ) : null}
          </g>
        );
      })}
      {[0, 1, 2, 3].map((color) =>
        [0, 1, 2, 3, 4].map((step) => {
          const [x, y] = HOME_COLUMN[color]?.(step) ?? [0, 0];
          return (
            <rect
              key={`${color}-${step}`}
              x={x}
              y={y}
              width={1}
              height={1}
              fill={COLORS[color]}
              stroke="#121526"
              strokeWidth={0.04}
            />
          );
        }),
      )}
      <polygon points="6,6 7.5,7.5 6,9" fill={COLORS[0]} />
      <polygon points="6,6 7.5,7.5 9,6" fill={COLORS[1]} />
      <polygon points="9,6 7.5,7.5 9,9" fill={COLORS[2]} />
      <polygon points="6,9 7.5,7.5 9,9" fill={COLORS[3]} />
    </svg>
  );
}

export function LudoBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  recent,
  pendingActionId,
  reducedMotion,
}: LudoBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type === 'die.rolled') paint.effect('ludo-die', 'roll');
    if (event.type === 'token.moved') {
      const { seat: owner, token, from, to, captured } = event.data;
      const id = `ludo-token-${owner}-${token}`;
      const color = view.colors[owner] ?? 0;
      const [x, y] = tokenCell(color, to, token);
      const positions: Cell[] = [];
      for (let step = from; step < to && positions.length < 6; step++) {
        const [sx, sy] = tokenCell(color, step, token);
        positions.push([(sx - x) / 15, (sy - y) / 15]);
      }
      paint.trail(id, 'ludo-track', positions);
      if (captured.length) paint.burst(id, 180);
      if (to === HOME) paint.ring(`ludo-home-${owner}`, 'prize', 300);
    }
  });
  const enabled = canAct && pendingActionId === null && !view.over;
  const name = (seat: number) => players.find((player) => player.seat === seat)?.displayName ?? '';
  const where = (progress: number) => {
    if (progress === YARD) return t('ludo.where.yard');
    if (progress === HOME) return t('ludo.where.home');
    if (progress > LAST_TRACK) return t('ludo.where.column', { steps: progress });
    return t('ludo.where.track', { steps: progress });
  };
  // Tokens sharing a spot are spread slightly so each stays visible and clickable.
  const occupancy = new Map<string, number>();
  const pieces = view.tokens.flatMap((own, seat) =>
    own.map((progress, token) => {
      const color = view.colors[seat] ?? 0;
      const [x, y] = tokenCell(color, progress, token);
      const key = `${x},${y}`;
      const stacked = progress === YARD ? 0 : (occupancy.get(key) ?? 0);
      occupancy.set(key, stacked + 1);
      return { seat, token, progress, color, x: x + 0.5 + stacked * 0.18, y: y + 0.5 - stacked * 0.18 };
    }),
  );
  const events = recent.at(-1)?.events ?? [];
  const messages: string[] = [];
  for (const event of events) {
    if (event.type === 'die.rolled')
      messages.push(t('ludo.announce.roll', { player: name(event.data.seat), value: event.data.value }));
    if (event.type === 'token.moved') {
      messages.push(t('ludo.announce.move', { player: name(event.data.seat), token: event.data.token + 1 }));
      if (event.data.captured.length > 0)
        messages.push(
          t('ludo.announce.capture', { player: name(event.data.seat), count: event.data.captured.length }),
        );
    }
    if (event.type === 'turn.passed')
      messages.push(t(`ludo.announce.pass.${event.data.reason}`, { player: name(event.data.seat) }));
  }
  const turnColor = COLORS[view.colors[view.turn] ?? 0];
  // The die is cleared when the turn passes; keep the most recent roll visible.
  let lastRoll: { readonly seat: number; readonly value: number } | null = null;
  for (const batch of recent) {
    for (const event of batch.events) if (event.type === 'die.rolled') lastRoll = event.data;
  }
  return (
    <div ref={motion} data-game-surface="ludo" className="mx-auto w-full max-w-xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
        {view.tokens.map((own, seat) => (
          <span
            key={seat}
            data-testid={`ludo-home-${seat}`}
            className={cx(
              'flex items-center gap-1',
              seat === view.turn && !view.over ? 'underline underline-offset-4' : '',
            )}
          >
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3 rounded-full"
              style={{ background: COLORS[view.colors[seat] ?? 0] }}
            />
            {t('ludo.home.count', {
              player: name(seat),
              count: own.filter((progress) => progress === HOME).length,
            })}
          </span>
        ))}
      </div>
      <div
        role="group"
        data-motion="ludo-track"
        aria-label={t('ludo.board.label')}
        dir="ltr"
        className="relative aspect-square w-full overflow-hidden rounded-xl border-2 border-[#121526]"
      >
        <BoardArt />
        {pieces.map((piece) => {
          const movable = enabled && piece.seat === view.turn && view.movable.includes(piece.token);
          const label = t('ludo.token', {
            player: name(piece.seat),
            token: piece.token + 1,
            where: where(piece.progress),
          });
          const style = {
            left: `${(piece.x / 15) * 100}%`,
            top: `${(piece.y / 15) * 100}%`,
            background: 'transparent',
          };
          const className = cx(
            'absolute flex h-[5.2%] w-[5.2%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[0.6rem] font-extrabold text-white',
            movable ? 'z-10 cursor-pointer ring-4 ring-accent motion-safe:animate-pulse' : '',
          );
          return movable ? (
            <button
              key={`${piece.seat}-${piece.token}`}
              type="button"
              data-testid={`ludo-token-${piece.seat}-${piece.token}`}
              aria-label={t('ludo.move', { token: piece.token + 1, where: where(piece.progress) })}
              onClick={() => dispatch({ type: 'move', token: piece.token })}
              className={className}
              style={style}
            >
              <span
                data-motion-ink=""
                aria-hidden="true"
                className="ludo-chip"
                style={{ background: COLORS[piece.color] }}
              >
                {piece.token + 1}
              </span>
            </button>
          ) : (
            <span
              key={`${piece.seat}-${piece.token}`}
              role="img"
              aria-label={label}
              data-testid={`ludo-token-${piece.seat}-${piece.token}`}
              className={className}
              style={style}
            >
              <span
                data-motion-ink=""
                aria-hidden="true"
                className="ludo-chip"
                style={{ background: COLORS[piece.color] }}
              >
                {piece.token + 1}
              </span>
            </span>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span
          data-testid="ludo-die"
          className="flex h-12 w-12 items-center justify-center rounded-lg border-2 border-[#121526] bg-white text-2xl font-extrabold text-[#121526]"
          style={{ boxShadow: `0 0 0 3px ${turnColor}` }}
          aria-label={view.die === null ? t('ludo.die.none') : t('ludo.die', { value: view.die })}
          role="img"
        >
          {view.die ?? '–'}
        </span>
        {view.die === null && lastRoll ? (
          <span className="text-sm text-muted-foreground" data-testid="ludo-last-roll">
            {t('ludo.lastRoll', { player: name(lastRoll.seat), value: lastRoll.value })}
          </span>
        ) : null}
        {enabled && view.phase === 'roll' ? (
          <Button onClick={() => dispatch({ type: 'roll' })} data-testid="ludo-roll">
            {t('ludo.roll')}
          </Button>
        ) : null}
        {enabled && view.phase === 'move' ? (
          <span className="text-sm text-muted-foreground">{t('ludo.choose')}</span>
        ) : null}
      </div>
      <LiveRegion message={messages.join(' ')} />
    </div>
  );
}

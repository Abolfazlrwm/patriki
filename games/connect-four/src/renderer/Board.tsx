/**
 * connect-four renderer: a player legend that marks whose turn it is, an SVG board with one large
 * button per column, and a polite live region announcing each move. The board itself is
 * direction-neutral (always left to right, also in Persian); all text comes from the app's `t`.
 * Colors are never the only cue: every disc carries a shape marker and a light outline.
 */
import { useRef, type KeyboardEvent } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import type { ConnectFourAction, ConnectFourEvent, ConnectFourView } from '../engine/rules.js';

const CELL = 100;
const RADIUS = 38;
const SEATS = [0, 1] as const;

export type ConnectFourBoardProps = GameRendererProps<ConnectFourView, ConnectFourAction, ConnectFourEvent>;

/** A disc with its seat color, outline and shape marker (ring for seat 0, cross for seat 1). */
function Disc({
  seat,
  cx,
  cy,
  radius,
}: {
  readonly seat: number;
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
}) {
  const marker = radius * 0.36;
  return (
    <>
      <circle
        cx={cx}
        cy={cy}
        r={radius - 2}
        fill={seat === 0 ? 'var(--disc-0)' : 'var(--disc-1)'}
        stroke="var(--disc-outline)"
        strokeWidth={radius * 0.1}
      />
      {seat === 0 ? (
        <circle
          cx={cx}
          cy={cy}
          r={marker}
          fill="none"
          stroke="var(--disc-0-marker)"
          strokeWidth={radius * 0.16}
        />
      ) : (
        <path
          d={`M ${cx - marker} ${cy - marker} L ${cx + marker} ${cy + marker} M ${cx + marker} ${cy - marker} L ${cx - marker} ${cy + marker}`}
          stroke="var(--disc-1-marker)"
          strokeWidth={radius * 0.18}
          strokeLinecap="round"
        />
      )}
    </>
  );
}

/** Text of the newest `disc.dropped` event, for screen readers. */
function lastMoveAnnouncement({
  recent,
  players,
  t,
}: Pick<ConnectFourBoardProps, 'recent' | 'players' | 't'>): string {
  for (let index = recent.length - 1; index >= 0; index -= 1) {
    const dropped = recent[index]?.events.find((event) => event.type === 'disc.dropped');
    const data = dropped?.data;
    if (dropped && data && typeof data === 'object' && 'seat' in data && 'column' in data) {
      const seat = Number(data.seat);
      const player =
        players.find((candidate) => candidate.seat === seat)?.displayName ?? t(`connect-four.disc.${seat}`);
      return t('connect-four.announce.dropped', { player, column: Number(data.column) + 1 });
    }
  }
  return '';
}

export function ConnectFourBoard({
  view,
  canAct,
  dispatch,
  t,
  reducedMotion,
  pendingActionId,
  players,
  recent,
}: ConnectFourBoardProps) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const { columns, rows, board, winningLine, lastMove } = view;
  const width = columns * CELL;
  const height = rows * CELL;
  const winning = new Set(winningLine ?? []);
  const finished = view.winner !== null || view.draw;
  const isFull = (column: number) => board[(rows - 1) * columns + column] !== 0;
  const discCount = (column: number) => {
    let count = 0;
    for (let row = 0; row < rows; row += 1) if (board[row * columns + column] !== 0) count += 1;
    return count;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, column: number) => {
    let target: number | null = null;
    if (event.key === 'ArrowRight') target = Math.min(columns - 1, column + 1);
    else if (event.key === 'ArrowLeft') target = Math.max(0, column - 1);
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = columns - 1;
    if (target === null) return;
    event.preventDefault();
    buttons.current[target]?.focus();
  };

  // The board (7:6) is limited by the width and by the height left for it after the header,
  // controls and footer (24rem: 22rem overflowed the 1100×800 desktop window by 18–20 px, and the
  // rest is margin for font metrics on other systems), so the whole page fits without scrolling.
  return (
    <div className="mx-auto w-full max-w-[min(92vw,640px,max(18rem,calc((100dvh_-_24rem)*7/6)))] space-y-3">
      <ul aria-label={t('connect-four.players.label')} className="flex flex-wrap justify-center gap-3">
        {SEATS.map((seat) => {
          const current = !finished && view.turn === seat;
          const name = players.find((player) => player.seat === seat)?.displayName;
          return (
            <li
              key={seat}
              data-testid={`legend-${seat}`}
              aria-current={current ? 'true' : undefined}
              className={`flex items-center gap-2 rounded-full border-2 px-3 py-1 font-semibold ${
                current ? 'border-primary bg-surface-raised' : 'border-transparent opacity-80'
              }`}
            >
              <svg viewBox="0 0 40 40" className="size-7 shrink-0" aria-hidden="true">
                <Disc seat={seat} cx={20} cy={20} radius={19} />
              </svg>
              <span>{name ?? t(`connect-four.disc.${seat}`)}</span>
              {name !== undefined && <span className="sr-only">{t(`connect-four.disc.${seat}`)}</span>}
            </li>
          );
        })}
      </ul>
      <div dir="ltr" className="select-none">
        <div role="group" aria-label={t('connect-four.board.label', { columns, rows })} className="relative">
          <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full" aria-hidden="true">
            <rect x="0" y="0" width={width} height={height} rx="28" fill="var(--board)" />
            {Array.from({ length: rows * columns }, (_, index) => {
              const row = Math.floor(index / columns);
              const column = index % columns;
              const cx = column * CELL + CELL / 2;
              const cy = height - (row * CELL + CELL / 2);
              const cell = board[index] ?? 0;
              const isLast = lastMove !== null && lastMove.row === row && lastMove.column === column;
              return (
                <g key={index}>
                  <circle cx={cx} cy={cy} r={RADIUS} fill="var(--board-hole)" />
                  {cell !== 0 && (
                    <g data-testid={`disc-${row}-${column}`} data-seat={cell - 1}>
                      {isLast && !reducedMotion && (
                        <animateTransform
                          attributeName="transform"
                          type="translate"
                          from={`0 ${-cy - RADIUS}`}
                          to="0 0"
                          dur="0.35s"
                          calcMode="spline"
                          keySplines="0.3 0 0.7 1"
                          keyTimes="0;1"
                        />
                      )}
                      <Disc seat={cell - 1} cx={cx} cy={cy} radius={RADIUS} />
                      {winning.has(index) && (
                        <circle cx={cx} cy={cy} r={RADIUS + 5} fill="none" stroke="#ffffff" strokeWidth="6" />
                      )}
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
          <div
            className="absolute inset-0 grid"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }, (_, column) => {
              const full = isFull(column);
              const label = full
                ? t('connect-four.column.full', { column: column + 1 })
                : t('connect-four.column.drop', { column: column + 1 });
              return (
                <button
                  key={column}
                  ref={(element) => {
                    buttons.current[column] = element;
                  }}
                  type="button"
                  aria-label={label}
                  aria-describedby="connect-four-help"
                  data-column={column}
                  data-discs={discCount(column)}
                  aria-disabled={!canAct || full || pendingActionId !== null}
                  onClick={() => {
                    if (canAct && !full && pendingActionId === null) dispatch({ type: 'drop', column });
                  }}
                  onKeyDown={(event) => onKeyDown(event, column)}
                  className="rounded-2xl transition hover:bg-white/10 focus-visible:bg-white/15 aria-disabled:cursor-default aria-disabled:hover:bg-transparent"
                />
              );
            })}
          </div>
        </div>
      </div>
      <p id="connect-four-help" className="sr-only">
        {t('connect-four.keyboard-help')}
      </p>
      <p className="sr-only" aria-live="polite" data-testid="move-announcement">
        {lastMoveAnnouncement({ recent, players, t })}
      </p>
    </div>
  );
}

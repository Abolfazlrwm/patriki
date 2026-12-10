/**
 * 2048 renderer: the 4 × 4 board with value-coloured tiles, score and best tile. Play with the
 * arrow keys (or W A S D), by swiping on the board, or with the four direction buttons. The board
 * is not mirrored in Persian: directions are physical.
 */
import { useEffect, useRef } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { Button, cx, LiveRegion } from '@patriki/ui';
import {
  SIZE,
  type Direction,
  type Merge2048Action,
  type Merge2048Event,
  type Merge2048View,
} from '../engine/rules.js';

export type Merge2048BoardProps = GameRendererProps<Merge2048View, Merge2048Action, Merge2048Event>;

const KEYS: Readonly<Record<string, Direction>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
};
const COLORS: readonly (readonly [string, string])[] = [
  ['#cdc1b4', '#776e65'],
  ['#eee4da', '#776e65'],
  ['#ede0c8', '#776e65'],
  ['#f2b179', '#ffffff'],
  ['#f59563', '#ffffff'],
  ['#f67c5f', '#ffffff'],
  ['#f65e3b', '#ffffff'],
  ['#edcf72', '#ffffff'],
  ['#edcc61', '#ffffff'],
  ['#edc850', '#ffffff'],
  ['#edc53f', '#ffffff'],
  ['#edc22e', '#ffffff'],
  ['#3c3a32', '#ffffff'],
];
const tileColors = (value: number) =>
  COLORS[Math.min(COLORS.length - 1, value === 0 ? 0 : Math.log2(value))] ?? ['#3c3a32', '#ffffff'];

export function Merge2048Board({ view, canAct, dispatch, t, recent, pendingActionId }: Merge2048BoardProps) {
  const enabled = canAct && pendingActionId === null && !view.over;
  const options = new Set(view.options);
  const move = (direction: Direction) => {
    if (enabled && options.has(direction)) dispatch({ type: 'slide', direction });
  };
  // The latest move handler for the window key listener (updated after each render).
  const moveRef = useRef(move);
  useEffect(() => {
    moveRef.current = move;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const direction = KEYS[event.key];
      if (!direction) return;
      event.preventDefault();
      moveRef.current(direction);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const start = useRef<{ x: number; y: number } | null>(null);
  const last = recent.at(-1)?.events.find((event) => event.type === 'tiles.slid');
  const message =
    last && last.type === 'tiles.slid'
      ? t('merge-2048.announce', {
          direction: t(`merge-2048.dir.${last.data.direction}`),
          gained: last.data.gained,
        })
      : '';
  return (
    <div className="mx-auto w-full max-w-md space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
        <span data-testid="merge-2048-score">{t('merge-2048.score', { score: view.score })}</span>
        <span>{t('merge-2048.best', { value: view.best })}</span>
        <span>{t('merge-2048.target', { value: view.target })}</span>
      </div>
      <div
        role="grid"
        aria-label={t('merge-2048.board')}
        dir="ltr"
        data-testid="merge-2048-board"
        className="grid touch-none select-none grid-cols-4 gap-2 rounded-xl bg-[#bbada0] p-2"
        onPointerDown={(event) => {
          start.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerUp={(event) => {
          const from = start.current;
          start.current = null;
          if (!from) return;
          const dx = event.clientX - from.x;
          const dy = event.clientY - from.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
          move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
        }}
      >
        {Array.from({ length: SIZE }, (_, row) => (
          <div role="row" key={row} className="contents">
            {Array.from({ length: SIZE }, (_, column) => {
              const value = view.board[row * SIZE + column] ?? 0;
              const [background, color] = tileColors(value);
              return (
                <div
                  role="gridcell"
                  key={column}
                  data-testid={`merge-2048-cell-${row}-${column}`}
                  data-value={value}
                  aria-label={value === 0 ? t('merge-2048.empty') : String(value)}
                  className={cx(
                    'flex aspect-square items-center justify-center rounded-lg font-extrabold transition-colors',
                    value >= 1024 ? 'text-xl' : 'text-3xl',
                  )}
                  style={{ background, color }}
                >
                  {value === 0 ? '' : value}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label={t('merge-2048.controls')}>
        {(['left', 'up', 'down', 'right'] as const).map((direction) => (
          <Button
            key={direction}
            variant="secondary"
            disabled={!enabled || !options.has(direction)}
            onClick={() => move(direction)}
            data-testid={`merge-2048-${direction}`}
            aria-label={t(`merge-2048.dir.${direction}`)}
          >
            <span aria-hidden="true">{{ left: '←', up: '↑', down: '↓', right: '→' }[direction]}</span>
          </Button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{t('merge-2048.help')}</p>
      <LiveRegion message={message} />
    </div>
  );
}

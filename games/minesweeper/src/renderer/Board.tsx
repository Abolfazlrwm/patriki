import { useBoardMotion, gridKey } from '@patriki/ui';
/**
 * Minesweeper renderer: an accessible grid (arrow keys move, Enter reveals, F flags; right-click
 * flags with a mouse). On touch screens the flag-mode switch turns taps into flags. Clicking a
 * revealed number whose flags are complete opens its neighbours.
 */
import { useEffect, useRef, useState } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { Button, GridBoard, LiveRegion } from '@patriki/ui';
import {
  EXPLODED,
  FLAG,
  HIDDEN,
  MINE,
  WRONG_FLAG,
  type MinesweeperAction,
  type MinesweeperEvent,
  type MinesweeperView,
} from '../engine/rules.js';

export type MinesweeperBoardProps = GameRendererProps<MinesweeperView, MinesweeperAction, MinesweeperEvent>;

const NUMBER_COLORS = [
  '',
  '#1d4ed8',
  '#15803d',
  '#b91c1c',
  '#4c1d95',
  '#7f1d1d',
  '#0f766e',
  '#111827',
  '#4b5563',
];

export function MinesweeperBoard({
  view,
  canAct,
  dispatch,
  t,
  recent,
  pendingActionId,
  reducedMotion,
}: MinesweeperBoardProps) {
  // What this device showed before the newest batch, and the square the player last acted on:
  // together they tell the motion plan which squares just opened and where the wave starts.
  const shown = useRef(view.cells);
  const origin = useRef<number | null>(null);
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    const key = (cell: number) => gridKey('minesweeper', cell, view.columns);
    if (event.type === 'flag.toggled') paint.effect(key(event.data.cell), 'lift');
    if (event.type === 'mine.hit') {
      paint.ring(key(event.data.cell), 'impact');
      paint.burst(key(event.data.cell), 70);
    }
    if (event.type === 'cells.revealed') {
      const opened = view.cells.flatMap((code, cell) =>
        shown.current[cell] === HIDDEN && code !== HIDDEN && code !== FLAG ? [cell] : [],
      );
      const start = origin.current !== null && opened.includes(origin.current) ? origin.current : opened[0];
      if (start === undefined) return;
      const steps = (cell: number) =>
        Math.max(
          Math.abs(Math.floor(cell / view.columns) - Math.floor(start / view.columns)),
          Math.abs((cell % view.columns) - (start % view.columns)),
        );
      const byDistance = opened.map((cell) => [steps(cell), cell] as const).sort((a, b) => a[0] - b[0]);
      const farthest = byDistance.at(-1)?.[0] ?? 0;
      // One ring carries a large opening; the nearest squares develop in a short wave behind it.
      if (farthest > 0) paint.ripple(key(start), farthest + 0.5);
      for (const [distance, cell] of byDistance.slice(0, 20))
        paint.fade(key(cell), Math.min(260, distance * 26));
    }
  });
  useEffect(() => {
    shown.current = view.cells;
  }, [view.cells]);
  const [flagMode, setFlagMode] = useState(false);
  const enabled = canAct && pendingActionId === null && view.phase === 'playing';
  const index = (row: number, column: number) => row * view.columns + column;
  const code = (row: number, column: number) => view.cells[index(row, column)] ?? HIDDEN;
  const label = (row: number, column: number) => {
    const value = code(row, column);
    const where = t('minesweeper.square', { row: row + 1, column: column + 1 });
    if (value === HIDDEN) return `${where}: ${t('minesweeper.hidden')}`;
    if (value === FLAG) return `${where}: ${t('minesweeper.flag')}`;
    if (value === MINE || value === EXPLODED) return `${where}: ${t('minesweeper.mine')}`;
    if (value === WRONG_FLAG) return `${where}: ${t('minesweeper.wrong-flag')}`;
    return `${where}: ${t('minesweeper.count', { count: value })}`;
  };
  const activate = (row: number, column: number) => {
    const cell = index(row, column);
    const value = code(row, column);
    origin.current = cell;
    if (value >= 1 && value <= 8) dispatch({ type: 'chord', cell });
    else if (flagMode || value === FLAG) {
      if (flagMode) dispatch({ type: 'flag', cell });
    } else if (value === HIDDEN) dispatch({ type: 'reveal', cell });
  };
  const flag = (row: number, column: number) => {
    const value = code(row, column);
    if (enabled && (value === HIDDEN || value === FLAG)) dispatch({ type: 'flag', cell: index(row, column) });
  };
  const events = recent.at(-1)?.events ?? [];
  const hit = events.some((event) => event.type === 'mine.hit');
  const opened = events.find((event) => event.type === 'cells.revealed');
  const message = hit
    ? t('minesweeper.announce.hit')
    : opened && opened.type === 'cells.revealed'
      ? t('minesweeper.announce.open', { count: opened.data.count })
      : '';
  const compact = view.columns > 16;
  return (
    <div ref={motion} data-game-surface="minesweeper" className="mx-auto w-full max-w-5xl space-y-3">
      <div className="flex flex-wrap items-center gap-3 font-semibold">
        <span data-testid="minesweeper-flags">{t('minesweeper.flags-left', { count: view.flagsLeft })}</span>
        <span>{t('minesweeper.safe-left', { count: view.safeLeft })}</span>
        <Button
          variant={flagMode ? 'primary' : 'secondary'}
          aria-pressed={flagMode}
          onClick={() => setFlagMode((value) => !value)}
          data-testid="minesweeper-flag-mode"
        >
          {t('minesweeper.flag-mode')}
        </Button>
      </div>
      <div className="overflow-x-auto">
        <GridBoard
          rows={view.rows}
          columns={view.columns}
          label={t('minesweeper.board')}
          testId="minesweeper"
          className={compact ? 'min-w-[720px] gap-0.5' : 'mx-auto max-w-xl gap-1'}
          cellLabel={label}
          isEnabled={(row, column) => {
            const value = code(row, column);
            return (
              enabled && (value === HIDDEN || (flagMode && value === FLAG) || (value >= 1 && value <= 8))
            );
          }}
          onActivate={activate}
          onSecondary={flag}
          cellClassName={(row, column) => {
            const value = code(row, column);
            if (value === HIDDEN || value === FLAG) return 'bg-[#94a3b8] shadow-inner';
            if (value === EXPLODED) return 'bg-[#dc2626]';
            if (value === WRONG_FLAG) return 'bg-[#fca5a5]';
            return 'bg-[#e2e8f0]';
          }}
          renderCell={(row, column) => {
            const value = code(row, column);
            if (value === FLAG || value === WRONG_FLAG)
              return (
                <span aria-hidden="true" className={compact ? 'text-sm' : 'text-xl'}>
                  🚩
                </span>
              );
            if (value === MINE || value === EXPLODED)
              return (
                <span aria-hidden="true" className={compact ? 'text-sm' : 'text-xl'}>
                  💣
                </span>
              );
            if (value >= 1 && value <= 8)
              return (
                <span
                  aria-hidden="true"
                  className={compact ? 'text-sm font-extrabold' : 'text-xl font-extrabold'}
                  style={{ color: NUMBER_COLORS[value] }}
                >
                  {value}
                </span>
              );
            return null;
          }}
        />
      </div>
      <p className="text-sm text-muted-foreground">{t('minesweeper.help')}</p>
      <LiveRegion message={message} />
    </div>
  );
}

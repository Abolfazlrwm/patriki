import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '../cx.js';

export interface GridBoardProps {
  readonly rows: number;
  readonly columns: number;
  /** Accessible name of the whole board. */
  readonly label: string;
  /** Accessible name of one cell, including what it contains. */
  readonly cellLabel: (row: number, column: number) => string;
  readonly renderCell: (row: number, column: number) => ReactNode;
  /** Whether activating the cell would send an action. Disabled cells stay focusable. */
  readonly isEnabled: (row: number, column: number) => boolean;
  readonly onActivate: (row: number, column: number) => void;
  /** Optional secondary action (right-click, or the F key), for example placing a flag. */
  readonly onSecondary?: (row: number, column: number) => void;
  readonly cellClassName?: (row: number, column: number) => string | undefined;
  readonly className?: string;
  /** Visually selected cell (for two-step moves such as chess and checkers). */
  readonly selected?: readonly [row: number, column: number] | null;
  /** Optional test id prefix: cells get `${testId}-${row}-${column}`. */
  readonly testId?: string;
}

/**
 * An accessible square-cell board. One cell is in the tab order (roving tabindex); arrow keys,
 * Home and End move focus and Enter or Space activates. The board stays left-to-right in both
 * Persian and English: positions on a game board are not text.
 */
export function GridBoard({
  rows,
  columns,
  label,
  cellLabel,
  renderCell,
  isEnabled,
  onActivate,
  cellClassName,
  className,
  selected,
  testId,
  onSecondary,
}: GridBoardProps) {
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  // The roving-tabindex position is state (it is rendered); element refs are only used in handlers.
  const [focusIndex, setFocusIndex] = useState(0);

  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    let target: number | null = null;
    if (event.key === 'ArrowRight') target = row * columns + Math.min(columns - 1, column + 1);
    else if (event.key === 'ArrowLeft') target = row * columns + Math.max(0, column - 1);
    else if (event.key === 'ArrowDown') target = Math.min(rows - 1, row + 1) * columns + column;
    else if (event.key === 'ArrowUp') target = Math.max(0, row - 1) * columns + column;
    else if (event.key === 'Home') target = row * columns;
    else if (event.key === 'End') target = row * columns + columns - 1;
    else if ((event.key === 'f' || event.key === 'F') && onSecondary) {
      event.preventDefault();
      onSecondary(row, column);
      return;
    }
    if (target === null) return;
    event.preventDefault();
    setFocusIndex(target);
    cells.current[target]?.focus();
  };

  return (
    <div
      role="grid"
      aria-label={label}
      dir="ltr"
      className={cx('grid w-full select-none gap-1', className)}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: rows }, (_, row) => (
        <div role="row" key={row} className="contents">
          {Array.from({ length: columns }, (_, column) => {
            const index = row * columns + column;
            const enabled = isEnabled(row, column);
            const isSelected = selected?.[0] === row && selected[1] === column;
            return (
              <div role="gridcell" key={column} className="contents">
                <button
                  type="button"
                  ref={(element) => {
                    cells.current[index] = element;
                  }}
                  tabIndex={index === focusIndex ? 0 : -1}
                  aria-label={cellLabel(row, column)}
                  aria-disabled={!enabled}
                  aria-pressed={selected === undefined ? undefined : isSelected}
                  data-testid={testId ? `${testId}-${row}-${column}` : undefined}
                  data-enabled={enabled}
                  onFocus={() => setFocusIndex(index)}
                  onKeyDown={(event) => move(event, index)}
                  onClick={() => {
                    if (enabled) onActivate(row, column);
                  }}
                  onContextMenu={
                    onSecondary
                      ? (event) => {
                          event.preventDefault();
                          onSecondary(row, column);
                        }
                      : undefined
                  }
                  className={cx(
                    'relative flex aspect-square min-h-0 items-center justify-center rounded-md transition',
                    'aria-disabled:cursor-default',
                    enabled && 'cursor-pointer hover:brightness-110',
                    isSelected && 'ring-4 ring-accent',
                    cellClassName?.(row, column),
                  )}
                >
                  {renderCell(row, column)}
                </button>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

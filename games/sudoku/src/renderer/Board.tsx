import { useBoardMotion } from '@patriki/ui';
/**
 * Sudoku renderer: the 9 × 9 grid with box borders, a number pad and pencil notes. Select a square
 * by clicking it or with the arrow keys, then type 1–9, Backspace to clear, or N to switch notes.
 * Notes stay on this device (they are not moves). Conflicting digits are highlighted.
 */
import { useRef, useState, type KeyboardEvent } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { Button, cx, LiveRegion } from '@patriki/ui';
import type { SudokuAction, SudokuEvent, SudokuView } from '../engine/rules.js';

export type SudokuBoardProps = GameRendererProps<SudokuView, SudokuAction, SudokuEvent>;

export function SudokuBoard({
  view,
  canAct,
  dispatch,
  t,
  recent,
  pendingActionId,
  reducedMotion,
}: SudokuBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type === 'digit.placed') {
      // A digit that clashes with its row, column or box is shaken, not celebrated.
      const clash = view.conflicts.includes(event.data.cell);
      paint.effect(`sudoku-cell-${event.data.cell}`, clash ? 'shake' : 'settle');
      if (clash) paint.ring(`sudoku-cell-${event.data.cell}`, 'impact');
    }
    if (event.type === 'digit.cleared') paint.ring(`sudoku-cell-${event.data.cell}`, 'gentle');
  });
  const [selected, setSelected] = useState(() =>
    Math.max(
      0,
      view.givens.findIndex((digit) => digit === 0),
    ),
  );
  const [notesMode, setNotesMode] = useState(false);
  const [notes, setNotes] = useState<Readonly<Record<number, readonly number[]>>>({});
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = canAct && pendingActionId === null && !view.solved;
  const conflicts = new Set(view.conflicts);
  const editable = (cell: number) => (view.givens[cell] ?? 0) === 0;
  const selectedDigit = view.entries[selected] ?? 0;

  const enter = (digit: number) => {
    if (!enabled || !editable(selected)) return;
    if (notesMode) {
      setNotes((current) => {
        const list = current[selected] ?? [];
        return {
          ...current,
          [selected]: list.includes(digit) ? list.filter((d) => d !== digit) : [...list, digit].sort(),
        };
      });
      return;
    }
    if (view.entries[selected] !== digit) dispatch({ type: 'place', cell: selected, digit });
  };
  const clear = () => {
    if (enabled && editable(selected) && (view.entries[selected] ?? 0) !== 0)
      dispatch({ type: 'clear', cell: selected });
  };
  const focus = (cell: number) => {
    setSelected(cell);
    cells.current[cell]?.focus();
  };
  const onKey = (event: KeyboardEvent<HTMLButtonElement>, cell: number) => {
    const row = Math.floor(cell / 9);
    const column = cell % 9;
    const moves: Readonly<Record<string, number>> = {
      ArrowUp: Math.max(0, row - 1) * 9 + column,
      ArrowDown: Math.min(8, row + 1) * 9 + column,
      ArrowLeft: row * 9 + Math.max(0, column - 1),
      ArrowRight: row * 9 + Math.min(8, column + 1),
    };
    const target = moves[event.key];
    if (target !== undefined) {
      event.preventDefault();
      focus(target);
    } else if (/^[1-9]$/.test(event.key)) {
      event.preventDefault();
      enter(Number(event.key));
    } else if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') {
      event.preventDefault();
      clear();
    } else if (event.key === 'n' || event.key === 'N') {
      event.preventDefault();
      setNotesMode((value) => !value);
    }
  };
  const last = recent.at(-1)?.events[0];
  const message =
    last?.type === 'digit.placed'
      ? t('sudoku.announce.placed', {
          digit: last.data.digit,
          row: Math.floor(last.data.cell / 9) + 1,
          column: (last.data.cell % 9) + 1,
        })
      : last?.type === 'digit.cleared'
        ? t('sudoku.announce.cleared')
        : '';
  return (
    <div
      ref={motion}
      data-game-surface="sudoku"
      className="mx-auto flex w-full max-w-3xl flex-col items-center gap-4 md:flex-row md:items-start"
    >
      <div
        role="grid"
        aria-label={t('sudoku.board')}
        dir="ltr"
        className="grid w-full max-w-md grid-cols-9 overflow-hidden rounded-lg border-4 border-[#1e293b] bg-[#1e293b]"
        data-testid="sudoku-board"
      >
        {Array.from({ length: 81 }, (_, cell) => {
          const digit = view.entries[cell] ?? 0;
          const given = !editable(cell);
          const row = Math.floor(cell / 9);
          const column = cell % 9;
          const sameDigit = selectedDigit !== 0 && digit === selectedDigit;
          const peer =
            Math.floor(row / 3) === Math.floor(Math.floor(selected / 9) / 3) &&
            Math.floor(column / 3) === Math.floor((selected % 9) / 3);
          const related = row === Math.floor(selected / 9) || column === selected % 9 || peer;
          const cellNotes = notes[cell] ?? [];
          return (
            <button
              key={cell}
              type="button"
              role="gridcell"
              ref={(element) => {
                cells.current[cell] = element;
              }}
              tabIndex={cell === selected ? 0 : -1}
              aria-selected={cell === selected}
              data-testid={`sudoku-cell-${cell}`}
              data-digit={digit}
              aria-label={
                digit === 0
                  ? t('sudoku.square.empty', { row: row + 1, column: column + 1 })
                  : t('sudoku.square', {
                      row: row + 1,
                      column: column + 1,
                      digit,
                      given: given ? 'yes' : 'no',
                    })
              }
              onClick={() => setSelected(cell)}
              onFocus={() => setSelected(cell)}
              onKeyDown={(event) => onKey(event, cell)}
              className={cx(
                'relative flex aspect-square items-center justify-center text-xl font-bold focus:outline-none',
                column % 3 === 2 && column !== 8
                  ? 'border-e-2 border-e-[#1e293b]'
                  : 'border-e border-e-[#94a3b8]',
                row % 3 === 2 && row !== 8 ? 'border-b-2 border-b-[#1e293b]' : 'border-b border-b-[#94a3b8]',
                cell === selected
                  ? 'bg-[#fde68a]'
                  : sameDigit
                    ? 'bg-[#bfdbfe]'
                    : related
                      ? 'bg-[#e2e8f0]'
                      : 'bg-[#f8fafc]',
                given ? 'text-[#0f172a]' : conflicts.has(cell) ? 'text-[#dc2626]' : 'text-[#1d4ed8]',
              )}
            >
              {digit !== 0 ? (
                <span aria-hidden="true" data-motion-ink="">
                  {digit}
                </span>
              ) : cellNotes.length > 0 ? (
                <span
                  aria-hidden="true"
                  className="grid h-full w-full grid-cols-3 p-0.5 text-[0.55rem] font-semibold leading-none text-[#475569]"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                    <span key={n} className="flex items-center justify-center">
                      {cellNotes.includes(n) ? n : ''}
                    </span>
                  ))}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div className="w-full max-w-xs space-y-3">
        <p className="font-semibold" data-testid="sudoku-progress">
          {t('sudoku.progress', { filled: view.filled })}
        </p>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label={t('sudoku.pad')}>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => (
            <Button
              key={digit}
              variant="secondary"
              disabled={!enabled}
              onClick={() => enter(digit)}
              data-testid={`sudoku-pad-${digit}`}
            >
              {digit}
            </Button>
          ))}
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" disabled={!enabled} onClick={clear} data-testid="sudoku-clear">
            {t('sudoku.clear')}
          </Button>
          <Button
            variant={notesMode ? 'primary' : 'secondary'}
            aria-pressed={notesMode}
            onClick={() => setNotesMode((value) => !value)}
            data-testid="sudoku-notes"
          >
            {t('sudoku.notes')}
          </Button>
        </div>
        {view.conflicts.length > 0 && (
          <p className="text-sm text-destructive">
            {t('sudoku.conflicts', { count: view.conflicts.length })}
          </p>
        )}
        <p className="text-sm text-muted-foreground">{t('sudoku.help')}</p>
      </div>
      <LiveRegion message={message} />
    </div>
  );
}

import { useBoardMotion, gridKey } from '@patriki/ui';
/**
 * Checkers renderer. The engine sends every complete legal move in the view, so the renderer only
 * filters them while the player selects a piece and then each landing square; it never computes
 * rules itself. Light pieces are cream with a ring marker, dark pieces are red with a dot; kings
 * carry a crown glyph.
 */
import { useState } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { GridBoard, LiveRegion } from '@patriki/ui';
import type { CheckersAction, CheckersEvent, CheckersView } from '../engine/rules.js';

export type CheckersBoardProps = GameRendererProps<CheckersView, CheckersAction, CheckersEvent>;

const square = (cell: number) => `${String.fromCharCode(97 + (cell % 8))}${8 - Math.floor(cell / 8)}`;

export function CheckersBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  recent,
  seat,
  pendingActionId,
  reducedMotion,
}: CheckersBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type === 'piece.moved') {
      const path = event.data.path.map((cell) => gridKey('checkers', cell, 8, seat === 1));
      const to = path.at(-1);
      if (to) {
        paint.travel(path.slice(0, -1), to, event.data.captured.length > 0);
        if (event.data.crowned) paint.ring(to, 'prize', 160);
      }
      event.data.captured.forEach((cell, i) => paint.burst(gridKey('checkers', cell, 8, seat === 1), i * 40));
    }
  });
  const [partial, setPartial] = useState<readonly number[]>([]);
  const flip = seat === 1;
  const enabled = canAct && pendingActionId === null;
  const prefix = (path: readonly number[]) => partial.every((cell, index) => path[index] === cell);
  const candidates = enabled ? view.legal.filter(prefix) : [];
  const nextSquares = new Set(
    partial.length === 0
      ? candidates.map((path) => path[0] ?? -1)
      : candidates.map((path) => path[partial.length] ?? -1),
  );
  const toCell = (row: number, column: number) => (flip ? (7 - row) * 8 + (7 - column) : row * 8 + column);
  const capturing = view.legal.some(
    (path) => path.length > 2 || Math.abs((path[1] ?? 0) - (path[0] ?? 0)) > 9,
  );

  const activate = (cell: number) => {
    if (partial.length > 0 && cell === partial[0]) {
      setPartial([]);
      return;
    }
    const startsHere = view.legal.some((path) => path[0] === cell);
    if (startsHere && partial.length <= 1) {
      setPartial([cell]);
      return;
    }
    const next = [...partial, cell];
    const complete = view.legal.find(
      (path) => path.length === next.length && path.every((c, index) => c === next[index]),
    );
    if (complete) {
      setPartial([]);
      dispatch({ type: 'move', path: [...complete] });
    } else setPartial(next);
  };

  const name = (s: number) => players.find((player) => player.seat === s)?.displayName ?? '';
  const moved = recent.at(-1)?.events.find((event) => event.type === 'piece.moved');
  let message = '';
  if (moved && moved.type === 'piece.moved') {
    message = t('checkers.announce', {
      player: name(moved.data.seat),
      from: square(moved.data.path[0] ?? 0),
      to: square(moved.data.path.at(-1) ?? 0),
    });
    if (moved.data.captured.length > 0)
      message += ` ${t('checkers.announce.capture', { player: name(moved.data.seat), count: moved.data.captured.length })}`;
    if (moved.data.crowned) message += ` ${t('checkers.announce.crown')}`;
  }
  const last = new Set(view.lastPath ?? []);
  return (
    <div
      ref={motion}
      data-game-surface="checkers"
      className="mx-auto w-full max-w-[min(92vw,34rem,calc(100dvh_-_22rem))] space-y-2"
    >
      <p className="text-sm text-muted-foreground">
        {enabled && capturing ? t('checkers.must-capture') : t('checkers.help')}
      </p>
      <GridBoard
        rows={8}
        columns={8}
        label={t('checkers.board.label')}
        testId="checkers"
        className="gap-0 overflow-hidden rounded-ui border-4 border-[#5b3a1a]"
        selected={
          partial.length > 0
            ? (() => {
                const cell = partial.at(-1) ?? 0;
                const row = Math.floor(cell / 8);
                const column = cell % 8;
                return flip ? ([7 - row, 7 - column] as const) : ([row, column] as const);
              })()
            : null
        }
        cellLabel={(row, column) => {
          const cell = toCell(row, column);
          const piece = view.board[cell] ?? 0;
          if (piece === 0 && nextSquares.has(cell) && partial.length > 0)
            return t('checkers.cell.target', { square: square(cell) });
          return t('checkers.cell', {
            square: square(cell),
            content: piece === 0 ? t('checkers.cell.empty') : t(`checkers.piece.${piece}`),
          });
        }}
        isEnabled={(row, column) => {
          const cell = toCell(row, column);
          return (
            nextSquares.has(cell) ||
            (partial.length > 0 && cell === partial[0]) ||
            (partial.length === 1 && view.legal.some((path) => path[0] === cell && enabled))
          );
        }}
        onActivate={(row, column) => activate(toCell(row, column))}
        cellClassName={(row, column) => {
          const cell = toCell(row, column);
          const dark = (Math.floor(cell / 8) + (cell % 8)) % 2 === 1;
          return [
            'rounded-none',
            dark ? 'bg-[#6b4a2b]' : 'bg-[#e9d3b0]',
            last.has(cell) ? 'shadow-[inset_0_0_0_4px_var(--disc-0)]' : '',
            nextSquares.has(cell) && partial.length > 0 ? 'shadow-[inset_0_0_0_4px_var(--primary)]' : '',
          ].join(' ');
        }}
        renderCell={(row, column) => {
          const piece = view.board[toCell(row, column)] ?? 0;
          if (piece === 0) return null;
          const dark = piece <= 2;
          return (
            <span
              aria-hidden="true"
              className={[
                'flex size-[78%] items-center justify-center rounded-full border-4 text-xl font-black shadow-md',
                dark
                  ? 'border-[#7d1f2b] bg-[var(--disc-1)] text-white'
                  : 'border-[#b8a07a] bg-[#f6f0e2] text-[#121526]',
              ].join(' ')}
            >
              {piece === 2 || piece === 4 ? '♛' : dark ? '•' : '◦'}
            </span>
          );
        }}
      />
      <LiveRegion message={message} />
    </div>
  );
}

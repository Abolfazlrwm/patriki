import { useBoardMotion, gridKey } from '@patriki/ui';
/**
 * Gomoku renderer: a 15×15 grid of intersections with black and white stones. The last stone and
 * the winning line are marked with rings, not only color.
 */
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { GridBoard, LiveRegion } from '@patriki/ui';
import type { GomokuAction, GomokuEvent, GomokuView } from '../engine/rules.js';

export type GomokuBoardProps = GameRendererProps<GomokuView, GomokuAction, GomokuEvent>;

export function GomokuBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  pendingActionId,
  recent,
  reducedMotion,
}: GomokuBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type === 'stone.placed') paint.effect(gridKey('gomoku', event.data.cell, view.size), 'settle');
    if (event.type === 'game.won')
      event.data.line
        .slice(0, 6)
        .forEach((c, i) => paint.ring(gridKey('gomoku', c, view.size), 'prize', i * 40));
  });
  const { size, board } = view;
  const winning = new Set(view.line ?? []);
  const name = (seat: number) =>
    players.find((player) => player.seat === seat)?.displayName ?? t(`gomoku.stone.${seat}`);
  const last = view.lastCell;
  return (
    <div
      ref={motion}
      data-game-surface="gomoku"
      className="mx-auto w-full max-w-[min(94vw,40rem,calc(100dvh_-_20rem))] space-y-3"
    >
      <GridBoard
        rows={size}
        columns={size}
        label={t('gomoku.board.label')}
        testId="gomoku"
        className="gap-px rounded-ui bg-[#b9874a] p-1"
        cellLabel={(row, column) => {
          const stone = board[row * size + column] ?? 0;
          return t('gomoku.cell', {
            row: row + 1,
            column: column + 1,
            content: stone === 0 ? t('gomoku.cell.empty') : t(`gomoku.stone.${stone - 1}`),
          });
        }}
        isEnabled={(row, column) => canAct && pendingActionId === null && board[row * size + column] === 0}
        onActivate={(row, column) => dispatch({ type: 'place', cell: row * size + column })}
        cellClassName={() => 'rounded-none bg-[#e3b878]'}
        renderCell={(row, column) => {
          const cell = row * size + column;
          const stone = board[cell] ?? 0;
          if (stone === 0) return null;
          return (
            <span
              aria-hidden="true"
              className={[
                'block size-[82%] rounded-full shadow',
                stone === 1 ? 'bg-[#121526]' : 'bg-[#f6f7fb] ring-1 ring-[#121526]',
                winning.has(cell) ? 'outline outline-3 outline-[var(--disc-1)]' : '',
                cell === last ? 'ring-2 ring-[var(--disc-0)]' : '',
              ].join(' ')}
            />
          );
        }}
      />
      <LiveRegion
        message={
          last === null
            ? ''
            : t('gomoku.announce', {
                player: name((board[last] ?? 1) - 1),
                row: Math.floor(last / size) + 1,
                column: (last % size) + 1,
              })
        }
      />
    </div>
  );
}

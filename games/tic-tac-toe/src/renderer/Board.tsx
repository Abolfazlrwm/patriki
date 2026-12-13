import { useBoardMotion, gridKey } from '@patriki/ui';
/**
 * Tic-Tac-Toe renderer: an accessible 3×3 grid. X and O differ by shape and color; the winning
 * line is outlined. The renderer only dispatches `mark` actions; the authority decides.
 */
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { GridBoard, LiveRegion } from '@patriki/ui';
import type { TicTacToeAction, TicTacToeEvent, TicTacToeView } from '../engine/rules.js';

export type TicTacToeBoardProps = GameRendererProps<TicTacToeView, TicTacToeAction, TicTacToeEvent>;

function Mark({ seat }: { readonly seat: number }) {
  return seat === 0 ? (
    <svg viewBox="0 0 100 100" className="size-3/4" aria-hidden="true">
      <path d="M22 22 L78 78 M78 22 L22 78" stroke="var(--disc-1)" strokeWidth="14" strokeLinecap="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 100 100" className="size-3/4" aria-hidden="true">
      <circle cx="50" cy="50" r="30" fill="none" stroke="var(--disc-0)" strokeWidth="14" />
    </svg>
  );
}

export function TicTacToeBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  pendingActionId,
  recent,
  reducedMotion,
}: TicTacToeBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type === 'mark.placed') paint.draw(gridKey('ttt', event.data.cell, 3));
    if (event.type === 'game.won') paint.draw('ttt-victory-line');
  });
  const winning = new Set(view.line ?? []);
  const name = (seat: number) =>
    players.find((player) => player.seat === seat)?.displayName ?? t(`tic-tac-toe.mark.${seat}`);
  const last = view.lastCell;
  const lastSeat = last === null ? null : (view.board[last] ?? 1) - 1;
  return (
    <div
      ref={motion}
      data-game-surface="tic-tac-toe"
      className="mx-auto w-full max-w-[min(92vw,26rem,calc(100dvh_-_24rem))] space-y-3"
    >
      <div className="relative" dir="ltr">
        <GridBoard
          rows={3}
          columns={3}
          label={t('tic-tac-toe.board.label')}
          testId="ttt"
          className="gap-2 rounded-ui bg-board p-2"
          cellLabel={(row, column) => {
            const cell = view.board[row * 3 + column] ?? 0;
            return t('tic-tac-toe.cell', {
              row: row + 1,
              column: column + 1,
              content: cell === 0 ? t('tic-tac-toe.cell.empty') : t(`tic-tac-toe.mark.${cell - 1}`),
            });
          }}
          isEnabled={(row, column) =>
            canAct && pendingActionId === null && view.board[row * 3 + column] === 0
          }
          onActivate={(row, column) => dispatch({ type: 'mark', cell: row * 3 + column })}
          cellClassName={(row, column) =>
            winning.has(row * 3 + column) ? 'bg-accent/40 ring-4 ring-accent' : 'bg-surface'
          }
          renderCell={(row, column) => {
            const cell = view.board[row * 3 + column] ?? 0;
            return cell === 0 ? null : <Mark seat={cell - 1} />;
          }}
        />
        {view.line && view.line.length >= 3 && (
          <svg className="win-strike" viewBox="0 0 3 3" aria-hidden="true">
            <line
              data-testid="ttt-victory-line"
              x1={((view.line[0] ?? 0) % 3) + 0.5}
              y1={Math.floor((view.line[0] ?? 0) / 3) + 0.5}
              x2={((view.line.at(-1) ?? 0) % 3) + 0.5}
              y2={Math.floor((view.line.at(-1) ?? 0) / 3) + 0.5}
              stroke="var(--accent)"
              strokeWidth=".065"
              strokeLinecap="round"
            />
          </svg>
        )}
      </div>
      <LiveRegion
        message={
          last === null || lastSeat === null
            ? ''
            : t('tic-tac-toe.announce', {
                player: name(lastSeat),
                row: Math.floor(last / 3) + 1,
                column: (last % 3) + 1,
              })
        }
      />
    </div>
  );
}

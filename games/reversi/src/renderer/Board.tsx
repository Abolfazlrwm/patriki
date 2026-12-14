import { useBoardMotion, gridKey } from '@patriki/ui';
/**
 * Reversi renderer: a green 8×8 board, legal squares marked with a small dot, the disc count and
 * announcements of flips and automatic passes. Square names (a1–h8) are shown in Latin script in
 * both languages, as in printed notation.
 */
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { GridBoard, LiveRegion } from '@patriki/ui';
import type { ReversiAction, ReversiEvent, ReversiView } from '../engine/rules.js';

export type ReversiBoardProps = GameRendererProps<ReversiView, ReversiAction, ReversiEvent>;

const square = (cell: number) => `${String.fromCharCode(97 + (cell % 8))}${8 - Math.floor(cell / 8)}`;

function announcement({ recent, players, t }: Pick<ReversiBoardProps, 'recent' | 'players' | 't'>): string {
  const name = (seat: number) =>
    players.find((player) => player.seat === seat)?.displayName ?? t(`reversi.disc.${seat}`);
  const batch = recent.at(-1);
  if (!batch) return '';
  const parts: string[] = [];
  for (const event of batch.events) {
    if (event.type === 'disc.placed')
      parts.push(
        t('reversi.announce', {
          player: name(event.data.seat),
          square: square(event.data.cell),
          count: event.data.flipped.length,
        }),
      );
    if (event.type === 'turn.passed') parts.push(t('reversi.passed', { player: name(event.data.seat) }));
  }
  return parts.join(' ');
}

export function ReversiBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  recent,
  pendingActionId,
  reducedMotion,
}: ReversiBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type === 'disc.placed') {
      paint.effect(gridKey('reversi', event.data.cell, 8), 'settle');
      event.data.flipped
        .slice(0, 12)
        .forEach((cell, i) => paint.effect(gridKey('reversi', cell, 8), 'flip', 12 * i));
    }
  });
  const legal = new Set(view.legal);
  return (
    <div
      ref={motion}
      data-game-surface="reversi"
      className="mx-auto w-full max-w-[min(92vw,34rem,calc(100dvh_-_22rem))] space-y-3"
    >
      <p className="text-center font-semibold" data-testid="reversi-score">
        {t('reversi.score', { dark: view.counts[0], light: view.counts[1] })}
      </p>
      <GridBoard
        rows={8}
        columns={8}
        label={t('reversi.board.label')}
        testId="reversi"
        className="gap-1 rounded-ui bg-[#0b5e3a] p-1.5"
        cellLabel={(row, column) => {
          const cell = row * 8 + column;
          const disc = view.board[cell] ?? 0;
          if (disc === 0 && legal.has(cell) && canAct)
            return t('reversi.cell.legal', { square: square(cell) });
          return t('reversi.cell', {
            square: square(cell),
            content: disc === 0 ? t('reversi.cell.empty') : t(`reversi.disc.${disc - 1}`),
          });
        }}
        isEnabled={(row, column) => canAct && pendingActionId === null && legal.has(row * 8 + column)}
        onActivate={(row, column) => dispatch({ type: 'place', cell: row * 8 + column })}
        cellClassName={() => 'rounded-sm bg-[#178a56]'}
        renderCell={(row, column) => {
          const cell = row * 8 + column;
          const disc = view.board[cell] ?? 0;
          if (disc === 0)
            return canAct && legal.has(cell) ? (
              <span aria-hidden="true" className="size-1/5 rounded-full bg-black/30" />
            ) : null;
          return (
            <span
              aria-hidden="true"
              className={[
                'block size-[80%] rounded-full border-2 shadow',
                disc === 1 ? 'border-[#f6f7fb] bg-[#121526]' : 'border-[#121526] bg-[#f6f7fb]',
                cell === view.lastCell ? 'ring-4 ring-[var(--disc-0)]' : '',
              ].join(' ')}
            />
          );
        }}
      />
      <LiveRegion message={announcement({ recent, players, t })} />
    </div>
  );
}

import { useBoardMotion } from '@patriki/ui';
/**
 * Nim renderer: one row per pile. Each object is a button: choosing the k-th object of a pile takes
 * that object and everything after it, so a whole move is one click and works with the keyboard.
 */
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { cx, LiveRegion } from '@patriki/ui';
import type { NimAction, NimEvent, NimView } from '../engine/rules.js';

export type NimBoardProps = GameRendererProps<NimView, NimAction, NimEvent>;

export function NimBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  recent,
  pendingActionId,
  reducedMotion,
}: NimBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type !== 'objects.taken') return;
    // The taken objects are gone, so the puff appears where the row now ends.
    const left = view.piles[event.data.pile] ?? 0;
    if (left > 0) paint.burst(`nim-take-${event.data.pile}-1`);
    else paint.ring(`nim-pile-${event.data.pile}`, 'impact');
  });
  const name = (seat: number) => players.find((player) => player.seat === seat)?.displayName ?? '';
  const taken = recent.at(-1)?.events.find((event) => event.type === 'objects.taken');
  return (
    <div ref={motion} data-game-surface="nim" className="mx-auto w-full max-w-2xl space-y-3">
      <p className="text-muted-foreground">{t('nim.choose')}</p>
      <ol aria-label={t('nim.board.label')} className="space-y-3">
        {view.piles.map((size, pile) => (
          <li
            key={pile}
            className="flex min-h-14 flex-wrap items-center gap-2 rounded-ui bg-surface-raised p-2"
            aria-label={t('nim.pile', { pile: pile + 1, count: size })}
            data-testid={`nim-pile-${pile}`}
          >
            <span className="w-8 text-center font-bold" aria-hidden="true">
              {pile + 1}
            </span>
            {Array.from({ length: size }, (_, index) => {
              const count = size - index;
              const enabled = canAct && pendingActionId === null;
              return (
                <button
                  key={index}
                  type="button"
                  aria-label={t('nim.take', { count, pile: pile + 1 })}
                  aria-disabled={!enabled}
                  data-testid={`nim-take-${pile}-${count}`}
                  onClick={() => {
                    if (enabled) dispatch({ type: 'take', pile, count });
                  }}
                  className={cx(
                    'peer size-10 rounded-full border-2 border-[#7a4a1f] bg-accent transition',
                    enabled
                      ? 'cursor-pointer hover:-translate-y-1 hover:bg-[var(--disc-1)]'
                      : 'cursor-default',
                  )}
                />
              );
            })}
          </li>
        ))}
      </ol>
      <LiveRegion
        message={
          taken && taken.type === 'objects.taken'
            ? t('nim.announce', {
                player: name(taken.data.seat),
                count: taken.data.count,
                pile: taken.data.pile + 1,
              })
            : ''
        }
      />
    </div>
  );
}

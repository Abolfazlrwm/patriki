import { useBoardMotion } from '@patriki/ui';
/**
 * Mancala renderer: the opponent's pits on the top row (right to left), yours on the bottom row
 * (left to right) with the stores at the ends, as on a real board. Seed counts are always shown as
 * numbers. Board orientation does not change with the UI language.
 */
import { useEffect, useRef } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { cx, LiveRegion } from '@patriki/ui';
import {
  STORE,
  pitIndex,
  type MancalaAction,
  type MancalaEvent,
  type MancalaView,
  type Seat,
} from '../engine/rules.js';

export type MancalaBoardProps = GameRendererProps<MancalaView, MancalaAction, MancalaEvent>;

export function MancalaBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  seat,
  recent,
  pendingActionId,
  reducedMotion,
}: MancalaBoardProps) {
  // The seed counts this device showed before the newest batch: how many seeds left the pit.
  const shown = useRef(view.board);
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type !== 'seeds.sown') return;
    const { seat: sower, pit, lastIndex } = event.data;
    const skipped = STORE[sower === 0 ? 1 : 0];
    // Retrace the sowing for display: one seed per hole, counter-clockwise, past the rival store.
    const path: number[] = [];
    let index = pitIndex(sower, pit);
    for (let left = shown.current[index] ?? 0; left > 0 && path.length < 48;) {
      index = (index + 1) % 14;
      if (index === skipped) continue;
      path.push(index);
      left -= 1;
    }
    // If this device cannot retrace it, only the landing hole the authority named is marked.
    const holes = path.at(-1) === lastIndex ? path.slice(-14) : [lastIndex];
    paint.ring(`mancala-pit-${sower}-${pit}`, 'gentle');
    holes.forEach((hole, order) => paint.effect(`mancala-count-${hole}`, 'score', 60 + order * 45));
    const landed = 80 + holes.length * 45;
    if (event.data.captured > 0) {
      paint.burst(`mancala-count-${lastIndex}`, landed);
      paint.ring(`mancala-store-${sower}`, 'prize', landed + 90);
    } else if (event.data.extraTurn) paint.ring(`mancala-store-${sower}`, 'prize', landed);
  });
  useEffect(() => {
    shown.current = view.board;
  }, [view.board]);
  // The local player sits at the bottom; in pass-and-play the player to move does.
  const bottom: Seat = seat === 1 ? 1 : seat === 0 ? 0 : view.turn;
  const top: Seat = bottom === 0 ? 1 : 0;
  const name = (s: number) => players.find((player) => player.seat === s)?.displayName ?? '';
  const pitButton = (owner: Seat, pit: number) => {
    const index = pitIndex(owner, pit);
    const seeds = view.board[index] ?? 0;
    const enabled = canAct && pendingActionId === null && owner === view.turn && seeds > 0;
    return (
      <button
        key={`${owner}-${pit}`}
        type="button"
        data-testid={`mancala-pit-${owner}-${pit}`}
        aria-disabled={!enabled}
        aria-label={t('mancala.pit', { owner: name(owner), pit: pit + 1, seeds })}
        onClick={() => {
          if (enabled) dispatch({ type: 'sow', pit });
        }}
        className={cx(
          'flex aspect-square items-center justify-center rounded-full border-2 text-xl font-bold',
          'border-[#7a4a1f] bg-[#c58b4a] text-[#121526]',
          enabled ? 'cursor-pointer hover:brightness-110' : 'cursor-default',
          view.lastPit === pit && view.turn !== owner ? 'ring-4 ring-accent' : '',
        )}
      >
        <span data-motion={`mancala-count-${index}`}>{seeds}</span>
      </button>
    );
  };
  const store = (owner: Seat) => (
    <div
      role="img"
      aria-label={t('mancala.store', { owner: name(owner), seeds: view.board[owner === 0 ? 6 : 13] ?? 0 })}
      data-testid={`mancala-store-${owner}`}
      className="row-span-2 flex items-center justify-center rounded-full border-2 border-[#7a4a1f] bg-[#a8713a] text-2xl font-extrabold"
    >
      <span data-motion={`mancala-count-${STORE[owner]}`}>{view.board[STORE[owner]] ?? 0}</span>
    </div>
  );
  const last = recent.at(-1)?.events.find((event) => event.type === 'seeds.sown');
  let message = '';
  if (last && last.type === 'seeds.sown') {
    message = t('mancala.announce', { player: name(last.data.seat), pit: last.data.pit + 1 });
    if (last.data.captured > 0)
      message += ` ${t('mancala.capture', { player: name(last.data.seat), seeds: last.data.captured })}`;
    if (last.data.extraTurn) message += ` ${t('mancala.extra', { player: name(last.data.seat) })}`;
  }
  return (
    <div ref={motion} data-game-surface="mancala" className="mx-auto w-full max-w-3xl space-y-3">
      <div
        role="group"
        aria-label={t('mancala.board.label')}
        dir="ltr"
        className="grid grid-cols-8 gap-2 rounded-[2rem] bg-[#8a5a2b] p-3"
      >
        {store(top)}
        {[5, 4, 3, 2, 1, 0].map((pit) => pitButton(top, pit))}
        {store(bottom)}
        {[0, 1, 2, 3, 4, 5].map((pit) => pitButton(bottom, pit))}
      </div>
      <LiveRegion message={message} />
    </div>
  );
}

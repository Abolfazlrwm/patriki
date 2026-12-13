import { useBoardMotion } from '@patriki/ui';
/**
 * FreeCell renderer: four free cells and four foundations on top, eight columns below. Select a card
 * (a free-cell card or any card of a column, which takes the cards below it too), then select a
 * column, an empty free cell or the foundations. "Collect" moves every card that can go up. Every
 * card is a button, so the game works with Tab and Enter.
 */
import { useState, useRef, useEffect } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { cardRank, cardSuit, rankLabel, SUITS } from '@patriki/game-sdk';
import { Button, CardSlot, LiveRegion, PlayingCard } from '@patriki/ui';
import type { FreecellAction, FreecellEvent, FreecellView, Pile, Target } from '../engine/rules.js';

export type FreecellBoardProps = GameRendererProps<FreecellView, FreecellAction, FreecellEvent>;

type Selection = { readonly from: Pile; readonly count: number };
const SYMBOLS = ['♣', '♦', '♥', '♠'] as const;
const COLUMN_PILES: readonly Pile[] = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'];
const COLUMN_TARGETS: readonly Target[] = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'];
const CELL_PILES: readonly Pile[] = ['r0', 'r1', 'r2', 'r3'];

export function FreecellBoard({
  view,
  canAct,
  dispatch,
  t,
  recent,
  pendingActionId,
  reducedMotion,
}: FreecellBoardProps) {
  const shown = useRef(view);
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    const before = shown.current;
    const grown = view.foundations.flatMap((count, i) => (count > (before.foundations[i] ?? 0) ? [i] : []));
    if (event.type === 'cards.moved') {
      const { from, to, count } = event.data;
      const index = Number(from.slice(1));
      const origin = from.startsWith('r')
        ? `freecell-cell-${index}`
        : view.cascades[index]?.length
          ? `freecell-top-${index}`
          : `freecell-column-${index}`;
      if (to === 'f') {
        for (const suit of grown) paint.travel([origin], `freecell-foundation-${suit}`);
        paint.effect('freecell-score', 'score', 140);
      } else if (to === 'r') {
        const filled = view.cells.findIndex((card, i) => card !== null && before.cells[i] === null);
        if (filled >= 0) paint.travel([origin], `freecell-cell-${filled}`);
      } else {
        const col = Number(to.slice(1));
        const cards = (view.cascades[col] ?? []).slice(-count);
        cards.forEach((card, i) =>
          paint.travel([origin], i === cards.length - 1 ? `freecell-top-${col}` : `freecell-card-${card}`),
        );
      }
    }
    if (event.type === 'cards.collected') {
      grown.forEach((suit, order) => paint.ring(`freecell-foundation-${suit}`, 'prize', order * 55));
      paint.effect('freecell-score', 'score');
    }
  });
  useEffect(() => {
    shown.current = view;
  }, [view]);
  const [selection, setSelection] = useState<Selection | null>(null);
  const enabled = canAct && pendingActionId === null && !view.over;
  const cardName = (card: number) =>
    t('card.name', { rank: t(`card.rank.${cardRank(card)}`), suit: t(`card.suit.${cardSuit(card)}`) });
  const select = (from: Pile, count: number) => {
    if (!enabled) return;
    setSelection(selection?.from === from && selection.count === count ? null : { from, count });
  };
  const moveTo = (to: Target) => {
    if (!enabled || !selection) return;
    dispatch({ type: 'move', from: selection.from, to, count: selection.count });
    setSelection(null);
  };
  const last = recent.at(-1)?.events[0];
  const message =
    last?.type === 'cards.moved'
      ? t('freecell.announce.moved', { count: last.data.count })
      : last?.type === 'cards.collected'
        ? t('freecell.announce.collected', { count: last.data.count })
        : '';
  return (
    <div
      ref={motion}
      data-game-surface="freecell"
      className="mx-auto w-full max-w-4xl space-y-4"
      data-testid="freecell"
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-semibold">
        <span data-testid="freecell-score">{t('freecell.score', { score: view.score })}</span>
        <span>{t('freecell.moves', { moves: view.moves })}</span>
        <span className="font-normal text-muted-foreground">
          {t('freecell.max-run', { count: view.maxRun })}
        </span>
        <Button
          variant="secondary"
          disabled={!enabled || !view.canAuto}
          onClick={() => dispatch({ type: 'auto' })}
          data-testid="freecell-auto"
        >
          {t('freecell.collect')}
        </Button>
        {selection && (
          <Button variant="ghost" onClick={() => setSelection(null)}>
            {t('freecell.clear')}
          </Button>
        )}
      </div>
      <div className="flex flex-wrap justify-between gap-4" dir="ltr">
        <div className="flex gap-2" role="group" aria-label={t('freecell.cells')}>
          {view.cells.map((card, index) => {
            const pile = CELL_PILES[index] ?? 'r0';
            return card === null ? (
              <CardSlot
                key={pile}
                label={t('freecell.cell-empty', { cell: index + 1 })}
                onClick={selection ? () => moveTo('r') : undefined}
                highlighted={selection !== null}
                testId={`freecell-cell-${index}`}
              />
            ) : (
              <PlayingCard
                key={pile}
                rank={rankLabel(card)}
                suit={SUITS[cardSuit(card)]}
                label={t('freecell.cell', { card: cardName(card), cell: index + 1 })}
                onClick={enabled ? () => select(pile, 1) : undefined}
                selected={selection?.from === pile}
                testId={`freecell-cell-${index}`}
              />
            );
          })}
        </div>
        <div className="flex gap-2" role="group" aria-label={t('freecell.foundations')}>
          {view.foundations.map((count, suit) => {
            const card = suit * 13 + count - 1;
            return count === 0 ? (
              <CardSlot
                key={suit}
                label={t('freecell.foundation-empty', { suit: t(`card.suit.${suit}`) })}
                onClick={selection ? () => moveTo('f') : undefined}
                highlighted={selection !== null}
                testId={`freecell-foundation-${suit}`}
              >
                {SYMBOLS[suit]}
              </CardSlot>
            ) : (
              <PlayingCard
                key={suit}
                rank={rankLabel(card)}
                suit={SUITS[suit]}
                label={t('freecell.foundation', { card: cardName(card) })}
                onClick={selection && enabled ? () => moveTo('f') : undefined}
                testId={`freecell-foundation-${suit}`}
              />
            );
          })}
        </div>
      </div>
      <div
        className="grid grid-cols-8 gap-1.5 sm:gap-2"
        dir="ltr"
        role="group"
        aria-label={t('freecell.columns')}
      >
        {view.cascades.map((cascade, index) => {
          const pile = COLUMN_PILES[index] ?? 'c0';
          const target = COLUMN_TARGETS[index] ?? 'c0';
          return (
            <div
              key={pile}
              className="relative"
              style={{ height: `${cascade.length * 1.6 + 6}rem` }}
              data-testid={`freecell-column-${index}`}
            >
              {cascade.length === 0 && (
                <CardSlot
                  label={t('freecell.column-empty', { column: index + 1 })}
                  onClick={selection ? () => moveTo(target) : undefined}
                  highlighted={selection !== null}
                />
              )}
              {cascade.map((card, i) => {
                const count = cascade.length - i;
                return (
                  <div
                    key={card}
                    className="absolute start-0"
                    style={{ top: `${i * 1.6}rem`, zIndex: 10 + i }}
                  >
                    <PlayingCard
                      rank={rankLabel(card)}
                      suit={SUITS[cardSuit(card)]}
                      label={t('freecell.column-card', { card: cardName(card), column: index + 1 })}
                      onClick={
                        enabled
                          ? () =>
                              selection && selection.from !== pile ? moveTo(target) : select(pile, count)
                          : undefined
                      }
                      selected={selection?.from === pile && i >= cascade.length - selection.count}
                      testId={i === cascade.length - 1 ? `freecell-top-${index}` : `freecell-card-${card}`}
                    />
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      <LiveRegion message={message} />
    </div>
  );
}

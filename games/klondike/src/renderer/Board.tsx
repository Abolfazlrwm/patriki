import { useBoardMotion } from '@patriki/ui';
/**
 * Klondike renderer: stock, waste and foundations on top, seven columns below. Select a card (the
 * waste top, a foundation top or any face-up tableau card, which takes the cards below it too), then
 * select a column or the foundations to move it. Selecting a card that can go to a foundation and
 * pressing the foundations moves it there; "Collect" moves every card that can go up. Every card is
 * a button, so the whole game works with Tab and Enter.
 */
import { useEffect, useRef, useState } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { cardRank, cardSuit, rankLabel, SUITS } from '@patriki/game-sdk';
import { Button, CardSlot, LiveRegion, PlayingCard } from '@patriki/ui';
import type { From, KlondikeAction, KlondikeEvent, KlondikeView, To } from '../engine/rules.js';

export type KlondikeBoardProps = GameRendererProps<KlondikeView, KlondikeAction, KlondikeEvent>;

type Selection = { readonly from: From; readonly count: number };
const SYMBOLS = ['♣', '♦', '♥', '♠'] as const;
const TABLEAU: readonly To[] = ['t0', 't1', 't2', 't3', 't4', 't5', 't6'];
const TABLEAU_FROM: readonly From[] = ['t0', 't1', 't2', 't3', 't4', 't5', 't6'];
const FOUNDATIONS: readonly From[] = ['f0', 'f1', 'f2', 'f3'];

export function KlondikeBoard({
  view,
  canAct,
  dispatch,
  t,
  recent,
  pendingActionId,
  reducedMotion,
}: KlondikeBoardProps) {
  // The layout this device showed before the newest batch: which foundation grew, which column
  // turned a card over. Cards travel from the pile the authority named.
  const shown = useRef(view);
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    const before = shown.current;
    const pileOf = (pile: From): string => {
      if (pile === 'w') return view.waste.length > 0 ? 'klondike-waste' : 'klondike-stock';
      const index = Number(pile.slice(1));
      if (pile.startsWith('f')) return `klondike-foundation-${index}`;
      return (view.tableau[index]?.up.length ?? 0) > 0 ? `klondike-top-${index}` : `klondike-column-${index}`;
    };
    const grown = view.foundations.flatMap((count, suit) =>
      count > (before.foundations[suit] ?? 0) ? [suit] : [],
    );
    if (event.type === 'stock.drawn') {
      if (event.data.recycled) paint.effect('klondike-stock', 'flip');
      else paint.travel(['klondike-stock'], 'klondike-waste');
    }
    if (event.type === 'cards.moved') {
      const source = pileOf(event.data.from);
      if (event.data.to === 'f') {
        for (const suit of grown) paint.travel([source], `klondike-foundation-${suit}`);
        paint.effect('klondike-score', 'score', 160);
      } else {
        const column = Number(event.data.to.slice(1));
        const run = (view.tableau[column]?.up ?? []).slice(-event.data.count);
        run.forEach((card, order) =>
          paint.travel(
            [source],
            order === run.length - 1 ? `klondike-top-${column}` : `klondike-card-${card}`,
          ),
        );
      }
      // A face-down card uncovered by the move turns over.
      view.tableau.forEach((pile, index) => {
        if (pile.down < (before.tableau[index]?.down ?? 0))
          paint.effect(`klondike-top-${index}`, 'flip', 150);
      });
    }
    if (event.type === 'cards.collected') {
      grown.forEach((suit, order) => {
        paint.effect(`klondike-foundation-${suit}`, 'settle', order * 70);
        paint.ring(`klondike-foundation-${suit}`, 'prize', 80 + order * 70);
      });
      paint.effect('klondike-score', 'score', 200);
    }
  });
  useEffect(() => {
    shown.current = view;
  }, [view]);
  const [selection, setSelection] = useState<Selection | null>(null);
  const enabled = canAct && pendingActionId === null && !view.over;
  const cardName = (card: number) =>
    t('card.name', { rank: t(`card.rank.${cardRank(card)}`), suit: t(`card.suit.${cardSuit(card)}`) });
  const isSelected = (from: From, count: number) => selection?.from === from && selection.count === count;
  const select = (from: From, count: number) => {
    if (!enabled) return;
    setSelection(isSelected(from, count) ? null : { from, count });
  };
  const moveTo = (to: To) => {
    if (!enabled || !selection) return;
    dispatch({ type: 'move', from: selection.from, to, count: selection.count });
    setSelection(null);
  };
  const last = recent.at(-1)?.events[0];
  const message =
    last?.type === 'cards.moved'
      ? t('klondike.announce.moved', { count: last.data.count })
      : last?.type === 'cards.collected'
        ? t('klondike.announce.collected', { count: last.data.count })
        : last?.type === 'stock.drawn'
          ? last.data.recycled
            ? t('klondike.announce.recycled')
            : t('klondike.announce.drew', { count: last.data.count })
          : '';
  return (
    <div
      ref={motion}
      data-game-surface="klondike"
      className="mx-auto w-full max-w-4xl space-y-4"
      data-testid="klondike"
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-semibold">
        <span data-testid="klondike-score">{t('klondike.score', { score: view.score })}</span>
        <span>{t('klondike.moves', { moves: view.moves })}</span>
        <Button
          variant="secondary"
          disabled={!enabled || !view.canAuto}
          onClick={() => dispatch({ type: 'auto' })}
          data-testid="klondike-auto"
        >
          {t('klondike.collect')}
        </Button>
        {selection && (
          <Button variant="ghost" onClick={() => setSelection(null)}>
            {t('klondike.clear')}
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-start justify-between gap-4" dir="ltr">
        <div className="flex gap-3">
          {view.stock > 0 ? (
            <PlayingCard
              faceDown
              label={t('klondike.stock', { count: view.stock })}
              onClick={enabled ? () => dispatch({ type: 'draw' }) : undefined}
              testId="klondike-stock"
            />
          ) : (
            <CardSlot
              label={t('klondike.recycle')}
              onClick={enabled && view.wasteCount > 0 ? () => dispatch({ type: 'draw' }) : undefined}
              testId="klondike-stock"
            >
              ↻
            </CardSlot>
          )}
          <div className="relative flex h-24 w-28">
            {view.waste.length === 0 && <CardSlot label={t('klondike.waste-empty')} />}
            {view.waste.map((card, index) => {
              const top = index === view.waste.length - 1;
              return (
                <div key={card} className="absolute top-0" style={{ insetInlineStart: `${index * 1.25}rem` }}>
                  <PlayingCard
                    rank={rankLabel(card)}
                    suit={SUITS[cardSuit(card)]}
                    label={top ? t('klondike.waste-top', { card: cardName(card) }) : cardName(card)}
                    onClick={top && enabled ? () => select('w', 1) : undefined}
                    selected={top && isSelected('w', 1)}
                    testId={top ? 'klondike-waste' : undefined}
                  />
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex gap-2" role="group" aria-label={t('klondike.foundations')}>
          {FOUNDATIONS.map((from, suit) => {
            const count = view.foundations[suit] ?? 0;
            const card = suit * 13 + count - 1;
            return count === 0 ? (
              <CardSlot
                key={from}
                label={t('klondike.foundation-empty', { suit: t(`card.suit.${suit}`) })}
                onClick={selection ? () => moveTo('f') : undefined}
                highlighted={selection !== null}
                testId={`klondike-foundation-${suit}`}
              >
                {SYMBOLS[suit]}
              </CardSlot>
            ) : (
              <PlayingCard
                key={from}
                rank={rankLabel(card)}
                suit={SUITS[suit]}
                label={t('klondike.foundation', { card: cardName(card) })}
                onClick={enabled ? () => (selection ? moveTo('f') : select(from, 1)) : undefined}
                selected={isSelected(from, 1)}
                testId={`klondike-foundation-${suit}`}
              />
            );
          })}
        </div>
      </div>
      <div className="grid grid-cols-7 gap-2" dir="ltr" role="group" aria-label={t('klondike.tableau')}>
        {view.tableau.map((column, index) => {
          const to = TABLEAU[index] ?? 't0';
          const from = TABLEAU_FROM[index] ?? 't0';
          const height = column.down * 0.75 + column.up.length * 1.6 + 6;
          return (
            <div
              key={to}
              className="relative"
              style={{ height: `${height}rem` }}
              data-testid={`klondike-column-${index}`}
            >
              {column.down === 0 && column.up.length === 0 && (
                <CardSlot
                  label={t('klondike.column-empty', { column: index + 1 })}
                  onClick={selection ? () => moveTo(to) : undefined}
                  highlighted={selection !== null}
                />
              )}
              {Array.from({ length: column.down }, (_, i) => (
                <div key={`d${i}`} className="absolute start-0" style={{ top: `${i * 0.75}rem` }}>
                  <PlayingCard faceDown label={t('card.faceDown')} />
                </div>
              ))}
              {column.up.map((card, i) => {
                const count = column.up.length - i;
                const isTop = i === column.up.length - 1;
                return (
                  <div
                    key={card}
                    className="absolute start-0"
                    style={{ top: `${column.down * 0.75 + i * 1.6}rem`, zIndex: 10 + i }}
                  >
                    <PlayingCard
                      rank={rankLabel(card)}
                      suit={SUITS[cardSuit(card)]}
                      label={t('klondike.column-card', { card: cardName(card), column: index + 1 })}
                      onClick={
                        enabled
                          ? () => (selection && selection.from !== from ? moveTo(to) : select(from, count))
                          : undefined
                      }
                      selected={selection?.from === from && i >= column.up.length - selection.count}
                      testId={isTop ? `klondike-top-${index}` : `klondike-card-${card}`}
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

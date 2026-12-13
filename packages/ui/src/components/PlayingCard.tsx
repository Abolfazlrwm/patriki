import type { CSSProperties, ReactNode } from 'react';
import { cx } from '../cx.js';

export type CardSuitName = 'clubs' | 'diamonds' | 'hearts' | 'spades';
export type PlayingCardSize = 'sm' | 'md';

const SYMBOL: Readonly<Record<CardSuitName, string>> = {
  clubs: '♣',
  diamonds: '♦',
  hearts: '♥',
  spades: '♠',
};

const SIZE: Readonly<Record<PlayingCardSize, string>> = {
  sm: 'h-[4.5rem] w-12 text-sm',
  md: 'h-24 w-16 text-base',
};

export interface PlayingCardProps {
  /** Printed rank (A, 2–10, J, Q, K); omit with `faceDown`. */
  readonly rank?: string | undefined;
  readonly suit?: CardSuitName | undefined;
  readonly faceDown?: boolean;
  /** Accessible name, for example "Queen of spades" (the game translates it). */
  readonly label: string;
  readonly selected?: boolean;
  /** Marks a card that can be played now. */
  readonly playable?: boolean;
  readonly disabled?: boolean;
  readonly onClick?: (() => void) | undefined;
  readonly size?: PlayingCardSize;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly testId?: string | undefined;
}

/**
 * An original, text-based playing card (rank and Unicode suit symbol, no artwork). Interactive
 * cards are buttons; the selected card is lifted and outlined, and `aria-pressed` reports it.
 */
export function PlayingCard({
  rank,
  suit,
  faceDown = false,
  label,
  selected = false,
  playable = false,
  disabled = false,
  onClick,
  size = 'md',
  className,
  style,
  testId,
}: PlayingCardProps) {
  const red = suit === 'hearts' || suit === 'diamonds';
  const symbol = suit ? SYMBOL[suit] : '';
  const body: ReactNode = faceDown ? (
    <span
      aria-hidden="true"
      className="absolute inset-1 rounded-md border border-white/40 bg-[repeating-linear-gradient(45deg,#0f766e_0_6px,#115e59_6px_12px)]"
    />
  ) : (
    <>
      <span
        aria-hidden="true"
        className="absolute start-1 top-0.5 flex flex-col items-center leading-none font-bold"
      >
        <span>{rank}</span>
        <span>{symbol}</span>
      </span>
      <span aria-hidden="true" className="text-[1.7em] leading-none">
        {symbol}
      </span>
      <span
        aria-hidden="true"
        className="absolute end-1 bottom-0.5 flex rotate-180 flex-col items-center leading-none font-bold"
      >
        <span>{rank}</span>
        <span>{symbol}</span>
      </span>
    </>
  );
  const classes = cx(
    'ink-card absolute inset-0 inline-flex select-none items-center justify-center rounded-lg border shadow-sm transition',
    faceDown ? 'border-teal-900 bg-teal-700' : 'border-slate-300 bg-white',
    red ? 'text-red-700' : 'text-slate-900',
    selected && '-translate-y-2 ring-4 ring-amber-400',
    playable && !selected && 'ring-2 ring-primary',
  );
  const face = (
    <span aria-hidden="true" className={classes} data-motion-ink="">
      {body}
    </span>
  );
  const slot = cx('relative inline-flex shrink-0 select-none rounded-lg', SIZE[size], className);
  if (!onClick) {
    return (
      <span role="img" aria-label={label} className={slot} style={style} data-testid={testId} dir="ltr">
        {face}
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        slot,
        'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary',
        disabled ? 'cursor-default' : 'cursor-pointer card-hot',
      )}
      style={style}
      data-testid={testId}
      dir="ltr"
    >
      {face}
    </button>
  );
}

export interface CardSlotProps {
  readonly label: string;
  readonly children?: ReactNode;
  readonly onClick?: (() => void) | undefined;
  readonly disabled?: boolean;
  readonly highlighted?: boolean;
  readonly size?: PlayingCardSize;
  readonly className?: string;
  readonly testId?: string | undefined;
}

/** An empty place for a card (a foundation, free cell or empty column); optionally a drop target. */
export function CardSlot({
  label,
  children,
  onClick,
  disabled = false,
  highlighted = false,
  size = 'md',
  className,
  testId,
}: CardSlotProps) {
  const classes = cx(
    'inline-flex shrink-0 items-center justify-center rounded-lg border-2 border-dashed text-2xl text-muted-foreground',
    SIZE[size],
    highlighted ? 'border-primary bg-primary/10' : 'border-input',
    className,
  );
  if (!onClick) {
    return (
      <span role="img" aria-label={label} className={classes} data-testid={testId}>
        <span aria-hidden="true">{children}</span>
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cx(classes, 'focus-visible:outline-3 focus-visible:outline-primary')}
      data-testid={testId}
    >
      <span aria-hidden="true">{children}</span>
    </button>
  );
}

import { useBoardMotion } from '@patriki/ui';
/**
 * Mastermind renderer: the guess history with black/white score pegs, and a code entry row. Pick a
 * colour from the palette to fill the next empty slot; click a slot to clear it. Colours also have
 * names (for screen readers and colour-blind players) and a letter on each peg.
 */
import { useState } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { Button, cx, LiveRegion } from '@patriki/ui';
import type { MastermindAction, MastermindEvent, MastermindView } from '../engine/rules.js';

export type MastermindBoardProps = GameRendererProps<MastermindView, MastermindAction, MastermindEvent>;

export const PEG_COLORS = [
  '#dc2626',
  '#2563eb',
  '#16a34a',
  '#eab308',
  '#9333ea',
  '#ea580c',
  '#0891b2',
  '#db2777',
] as const;
const LETTERS = ['R', 'B', 'G', 'Y', 'P', 'O', 'C', 'K'];

function Peg({
  color,
  label,
  size = 'h-8 w-8',
}: {
  readonly color: number | null;
  readonly label: string;
  readonly size?: string;
}) {
  return (
    <span
      role="img"
      aria-label={label}
      className={cx(
        'inline-flex items-center justify-center rounded-full border-2 border-[#0f172a] text-xs font-extrabold text-white',
        size,
      )}
      style={{ background: color === null ? 'transparent' : PEG_COLORS[color] }}
    >
      {color === null ? '' : LETTERS[color]}
    </span>
  );
}

export function MastermindBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  seat,
  recent,
  pendingActionId,
  reducedMotion,
}: MastermindBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type !== 'guess.scored') return;
    // The new row slides onto the record, then its score pegs settle.
    const row = view.guesses.length - 1;
    paint.effect(`mastermind-row-${row}`, 'lift');
    paint.effect(`mastermind-score-${row}`, 'settle', 140);
  });
  const [entry, setEntry] = useState<(number | null)[]>(() => Array.from({ length: view.pegs }, () => null));
  const enabled = canAct && pendingActionId === null && view.phase !== 'over';
  const name = (s: number) => players.find((player) => player.seat === s)?.displayName ?? '';
  const colorName = (color: number) => t(`mastermind.color.${color}`);
  const complete = entry.every((peg) => peg !== null);
  const submit = () => {
    if (!enabled || !complete) return;
    const code = entry.map((peg) => peg ?? 0);
    dispatch(view.phase === 'setting' ? { type: 'set', code } : { type: 'guess', code });
    setEntry(Array.from({ length: view.pegs }, () => null));
  };
  const pick = (color: number) => {
    const free = entry.findIndex((peg) => peg === null);
    if (!enabled || free < 0) return;
    setEntry(entry.map((peg, index) => (index === free ? color : peg)));
  };
  const last = recent.at(-1)?.events[0];
  const message =
    last?.type === 'guess.scored'
      ? t('mastermind.announce.score', { black: last.data.black, white: last.data.white })
      : last?.type === 'code.set'
        ? t('mastermind.announce.set', { player: name(last.data.seat) })
        : '';
  const showSecret = view.secret !== null && (view.phase === 'over' || seat === view.maker);
  return (
    <div ref={motion} data-game-surface="mastermind" className="mx-auto w-full max-w-xl space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#334155] p-3 text-white">
        <span className="font-semibold">{t('mastermind.secret')}</span>
        {Array.from({ length: view.pegs }, (_, index) => (
          <Peg
            key={index}
            color={showSecret ? (view.secret?.[index] ?? null) : null}
            label={showSecret ? colorName(view.secret?.[index] ?? 0) : t('mastermind.hidden')}
          />
        ))}
        {!showSecret && <span aria-hidden="true">🔒</span>}
      </div>
      <ol className="space-y-2" aria-label={t('mastermind.history')} data-testid="mastermind-history">
        {view.guesses.map((row, index) => (
          <li
            key={index}
            data-motion={`mastermind-row-${index}`}
            className="flex items-center gap-3 rounded-lg bg-[#e2e8f0] p-2 text-[#0f172a]"
          >
            <span className="w-6 text-end text-sm font-bold">{index + 1}</span>
            <span className="flex gap-1">
              {row.code.map((peg, i) => (
                <Peg key={i} color={peg} label={colorName(peg)} size="h-7 w-7" />
              ))}
            </span>
            <span className="ms-auto text-sm font-semibold" data-testid={`mastermind-score-${index}`}>
              {t('mastermind.score', { black: row.black, white: row.white })}
            </span>
          </li>
        ))}
        {view.guesses.length === 0 && (
          <li className="text-muted-foreground">{t('mastermind.no-guesses', { max: view.maxGuesses })}</li>
        )}
      </ol>
      {view.phase !== 'over' && (
        <div className="space-y-3 rounded-xl border border-border p-3">
          <p className="font-semibold">
            {view.phase === 'setting'
              ? t('mastermind.set-prompt')
              : t('mastermind.guess-prompt', { left: view.maxGuesses - view.guesses.length })}
          </p>
          <div className="flex gap-2" role="group" aria-label={t('mastermind.entry')}>
            {entry.map((peg, index) => (
              <button
                key={index}
                type="button"
                data-testid={`mastermind-slot-${index}`}
                aria-label={
                  peg === null
                    ? t('mastermind.empty-slot', { slot: index + 1 })
                    : t('mastermind.clear-slot', { slot: index + 1, color: colorName(peg) })
                }
                disabled={!enabled}
                onClick={() => setEntry(entry.map((value, i) => (i === index ? null : value)))}
                className="rounded-full"
              >
                <Peg color={peg} label="" size="h-10 w-10" />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('mastermind.palette')}>
            {Array.from({ length: view.colors }, (_, color) => (
              <button
                key={color}
                type="button"
                disabled={!enabled}
                onClick={() => pick(color)}
                data-testid={`mastermind-color-${color}`}
                aria-label={colorName(color)}
                className="rounded-full"
              >
                <Peg color={color} label="" size="h-10 w-10" />
              </button>
            ))}
          </div>
          <Button disabled={!enabled || !complete} onClick={submit} data-testid="mastermind-submit">
            {view.phase === 'setting' ? t('mastermind.set') : t('mastermind.guess')}
          </Button>
        </div>
      )}
      <LiveRegion message={message} />
    </div>
  );
}

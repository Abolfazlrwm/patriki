import { useBoardMotion } from '@patriki/ui';
/**
 * Hangman renderer. The setter sees a password-style input to hide the word; the guesser sees the
 * blanks, the gallows drawing and an on-screen keyboard for the word's alphabet. Persian words are
 * shown right to left and English words left to right, regardless of the UI language.
 */
import { useState, type FormEvent } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { Button, cx, LiveRegion } from '@patriki/ui';
import {
  LATIN,
  PERSIAN,
  ZWNJ,
  type HangmanAction,
  type HangmanEvent,
  type HangmanView,
} from '../engine/rules.js';

export type HangmanBoardProps = GameRendererProps<HangmanView, HangmanAction, HangmanEvent>;

function Gallows({ misses }: { readonly misses: number }) {
  const parts = [
    <circle key="head" data-motion="hangman-part-0" cx="150" cy="70" r="20" />,
    <line key="body" data-motion="hangman-part-1" x1="150" y1="90" x2="150" y2="150" />,
    <line key="arm-l" data-motion="hangman-part-2" x1="150" y1="105" x2="125" y2="130" />,
    <line key="arm-r" data-motion="hangman-part-3" x1="150" y1="105" x2="175" y2="130" />,
    <line key="leg-l" data-motion="hangman-part-4" x1="150" y1="150" x2="130" y2="185" />,
    <line key="leg-r" data-motion="hangman-part-5" x1="150" y1="150" x2="170" y2="185" />,
  ];
  return (
    <svg
      viewBox="0 0 220 220"
      className="mx-auto h-40 w-40"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="6"
      strokeLinecap="round"
    >
      <line x1="30" y1="210" x2="120" y2="210" />
      <line x1="60" y1="210" x2="60" y2="20" />
      <line x1="60" y1="20" x2="150" y2="20" />
      <line x1="150" y1="20" x2="150" y2="50" />
      {parts.slice(0, misses)}
    </svg>
  );
}

export function HangmanBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  seat,
  recent,
  pendingActionId,
  reducedMotion,
}: HangmanBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type !== 'letter.guessed') return;
    if (event.data.hit) paint.effect('hangman-pattern', 'lift');
    else {
      // A miss inks the next stroke of the drawing.
      paint.draw(`hangman-part-${view.misses - 1}`);
      paint.effect('hangman-misses', 'shake');
    }
  });
  const [word, setWord] = useState('');
  const name = (s: number) => players.find((player) => player.seat === s)?.displayName ?? '';
  const enabled = canAct && pendingActionId === null;

  if (view.phase === 'setting') {
    if (!(canAct && (seat === 0 || seat === null)))
      return <p role="status">{t('hangman.set.waiting', { player: name(0) })}</p>;
    const submit = (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (enabled && word.trim()) dispatch({ type: 'set-word', word });
      setWord('');
    };
    return (
      <form onSubmit={submit} className="mx-auto max-w-md space-y-3 rounded-ui bg-surface-raised p-4">
        <h2 className="text-xl font-bold">{t('hangman.set.title')}</h2>
        <p className="text-muted-foreground">{t('hangman.set.help')}</p>
        <label className="block font-semibold">
          {t('hangman.set.label')}
          <input
            type="password"
            dir="auto"
            autoComplete="off"
            spellCheck={false}
            value={word}
            maxLength={40}
            onChange={(event) => setWord(event.target.value)}
            data-testid="hangman-word"
            className="mt-1 w-full rounded-ui border border-input bg-surface px-3 py-2"
          />
        </label>
        <Button type="submit" disabled={!enabled || word.trim().length === 0}>
          {t('hangman.set.submit')}
        </Button>
      </form>
    );
  }

  const direction = view.script === 'persian' ? 'rtl' : 'ltr';
  const alphabet = view.script === 'persian' ? PERSIAN : LATIN;
  const spoken = view.pattern
    .map((char) => (char === null ? t('hangman.blank') : char === ZWNJ ? '' : char))
    .join(' ');
  const guess = recent.at(-1)?.events.find((event) => event.type === 'letter.guessed');
  return (
    <div ref={motion} data-game-surface="hangman" className="mx-auto w-full max-w-2xl space-y-4">
      <Gallows misses={view.misses} />
      <p className="text-center font-semibold" data-testid="hangman-misses">
        {t('hangman.misses', { misses: view.misses, max: view.maxMisses })}
      </p>
      <p
        dir={direction}
        aria-label={t('hangman.word.label', { pattern: spoken })}
        data-testid="hangman-pattern"
        className="flex flex-wrap justify-center gap-2 text-3xl font-bold"
      >
        {view.pattern.map((char, index) =>
          char === ZWNJ ? null : (
            <span
              key={index}
              aria-hidden="true"
              className="inline-flex h-12 w-10 items-end justify-center border-b-4 border-foreground"
            >
              {char ?? ''}
            </span>
          ),
        )}
      </p>
      {view.phase === 'guessing' && (
        <div
          role="group"
          aria-label={t('hangman.keyboard')}
          dir={direction}
          className="flex flex-wrap justify-center gap-2"
        >
          {alphabet.map((letter) => {
            const used = view.guessed.includes(letter);
            const can = enabled && !used && seat !== 0;
            return (
              <button
                key={letter}
                type="button"
                data-testid={`hangman-letter-${letter}`}
                aria-label={used ? t('hangman.letter.used', { letter }) : t('hangman.letter', { letter })}
                aria-disabled={!can}
                onClick={() => {
                  if (can) dispatch({ type: 'guess', letter });
                }}
                className={cx(
                  'size-11 rounded-ui border border-input text-lg font-bold',
                  used ? 'bg-surface-raised text-muted-foreground line-through' : 'bg-surface',
                  can ? 'cursor-pointer hover:bg-primary hover:text-primary-foreground' : 'cursor-default',
                )}
              >
                {letter}
              </button>
            );
          })}
        </div>
      )}
      {view.phase === 'over' && (
        <p className="text-center">{t('hangman.secret', { word: view.pattern.join('') })}</p>
      )}
      <LiveRegion
        message={
          guess && guess.type === 'letter.guessed'
            ? t(guess.data.hit ? 'hangman.announce.hit' : 'hangman.announce.miss', {
                letter: guess.data.letter,
              })
            : ''
        }
      />
    </div>
  );
}

import {
  winResult,
  type GameEvent,
  type GameRules,
  type GameStatus,
  type JsonValue,
  type LoggedAction,
  type RngState,
  type Validation,
  type Viewer,
} from '@patriki/game-sdk';

/**
 * Hangman for two people: seat 0 (the setter) types a secret word, seat 1 (the guesser) guesses
 * letters. Six wrong guesses lose. Words are English (a–z) or Persian letters; a Persian word may
 * contain a zero-width non-joiner, which is shown from the start. The secret never appears in the
 * guesser's or a spectator's view before the end. (No built-in word list: open question Q-07.)
 */
export type Seat = 0 | 1;
export type Script = 'latin' | 'persian';
export type HangmanConfig = Readonly<Record<string, never>>;
export type HangmanAction =
  { readonly type: 'set-word'; readonly word: string } | { readonly type: 'guess'; readonly letter: string };

export const MAX_MISSES = 6;
export const MIN_LETTERS = 3;
export const MAX_LETTERS = 16;
export const ZWNJ = '\u200c';
export const LATIN = 'abcdefghijklmnopqrstuvwxyz'.split('');
export const PERSIAN = 'ابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی'.split('');

export interface HangmanState {
  readonly word: readonly string[] | null;
  readonly script: Script | null;
  readonly guessed: readonly string[];
  readonly misses: number;
  readonly log: readonly LoggedAction<HangmanAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface HangmanView {
  readonly phase: 'setting' | 'guessing' | 'over';
  readonly script: Script | null;
  /** One entry per character: the letter when revealed (or always for the setter), else null. */
  readonly pattern: readonly (string | null)[];
  readonly guessed: readonly string[];
  readonly misses: number;
  readonly maxMisses: number;
  readonly solved: boolean;
}

export type HangmanEvent = GameEvent &
  (
    | { readonly type: 'word.set'; readonly data: { readonly length: number; readonly script: Script } }
    | { readonly type: 'letter.guessed'; readonly data: { readonly letter: string; readonly hit: boolean } }
  );

export const RESULT_KEYS = { solved: 'hangman.result.solved', hanged: 'hangman.result.hanged' } as const;
export const ERROR_CODES = {
  finished: 'hangman.finished',
  notYourTurn: 'hangman.not-your-turn',
  badWord: 'hangman.bad-word',
  badLetter: 'hangman.bad-letter',
  repeated: 'hangman.repeated',
} as const;

/** Letter used for matching: alef-madda counts as alef; Arabic yeh and kaf map to Persian. */
export const letterKey = (letter: string): string =>
  letter === 'آ' ? 'ا' : letter === 'ي' || letter === 'ى' ? 'ی' : letter === 'ك' ? 'ک' : letter.toLowerCase();

/** Normalizes and checks a secret word; returns its characters and script, or null. */
export function parseWord(raw: string): { letters: string[]; script: Script } | null {
  const word = raw.normalize('NFC').trim().replace(/ي|ى/g, 'ی').replace(/ك/g, 'ک').toLowerCase();
  const chars = [...word];
  const letters = chars.filter((char) => char !== ZWNJ);
  if (letters.length < MIN_LETTERS || letters.length > MAX_LETTERS) return null;
  if (chars[0] === ZWNJ || chars.at(-1) === ZWNJ || word.includes(ZWNJ + ZWNJ)) return null;
  if (letters.every((char) => LATIN.includes(char)) && !chars.includes(ZWNJ))
    return { letters: chars, script: 'latin' };
  if (letters.every((char) => PERSIAN.includes(letterKey(char))))
    return { letters: chars, script: 'persian' };
  return null;
}

export const initialState = (
  setup: JsonValue = null,
  _origin: RngState | null = null,
): HangmanState | null =>
  setup === null
    ? { word: null, script: null, guessed: [], misses: 0, log: [], setup: null, origin: null }
    : null;

const hidden = (state: HangmanState) =>
  (state.word ?? []).filter((char) => char !== ZWNJ && !state.guessed.includes(letterKey(char)));
export const isSolved = (state: HangmanState): boolean => state.word !== null && hidden(state).length === 0;
export const isOver = (state: HangmanState): boolean => isSolved(state) || state.misses >= MAX_MISSES;

export function validate(state: HangmanState, action: HangmanAction, actor: number): Validation {
  if (isOver(state)) return { ok: false, code: ERROR_CODES.finished };
  if (action.type === 'set-word') {
    if (state.word !== null || actor !== 0) return { ok: false, code: ERROR_CODES.notYourTurn };
    return parseWord(action.word) ? { ok: true } : { ok: false, code: ERROR_CODES.badWord };
  }
  if (state.word === null || actor !== 1) return { ok: false, code: ERROR_CODES.notYourTurn };
  const key = letterKey(action.letter);
  const alphabet = state.script === 'persian' ? PERSIAN : LATIN;
  if (!alphabet.includes(key)) return { ok: false, code: ERROR_CODES.badLetter };
  if (state.guessed.includes(key)) return { ok: false, code: ERROR_CODES.repeated };
  return { ok: true };
}

export function play(
  state: HangmanState,
  action: HangmanAction,
  actor: number,
): { state: HangmanState; events: HangmanEvent[] } {
  const seat: Seat = actor === 1 ? 1 : 0;
  const log = [...state.log, { seat, action }];
  if (action.type === 'set-word') {
    const parsed = parseWord(action.word);
    if (!parsed) return { state, events: [] };
    return {
      state: { ...state, word: parsed.letters, script: parsed.script, log },
      events: [{ type: 'word.set', data: { length: parsed.letters.length, script: parsed.script } }],
    };
  }
  const key = letterKey(action.letter);
  const hit = (state.word ?? []).some((char) => letterKey(char) === key);
  return {
    state: { ...state, guessed: [...state.guessed, key], misses: state.misses + (hit ? 0 : 1), log },
    events: [{ type: 'letter.guessed', data: { letter: key, hit } }],
  };
}

export const replayStep = (state: HangmanState, seat: number, action: HangmanAction): HangmanState | null =>
  validate(state, action, seat).ok ? play(state, action, seat).state : null;

export function viewOf(state: HangmanState, viewer: Viewer): HangmanView {
  const over = isOver(state);
  const reveal = over || viewer.kind === 'authority' || (viewer.kind === 'seat' && viewer.seat === 0);
  return {
    phase: state.word === null ? 'setting' : over ? 'over' : 'guessing',
    script: state.script,
    pattern: (state.word ?? []).map((char) =>
      reveal || char === ZWNJ || state.guessed.includes(letterKey(char)) ? char : null,
    ),
    guessed: state.guessed,
    misses: state.misses,
    maxMisses: MAX_MISSES,
    solved: isSolved(state),
  };
}

function status(state: HangmanState): GameStatus {
  if (!isOver(state)) return { phase: 'ongoing' };
  return isSolved(state)
    ? { phase: 'finished', result: winResult(1, 2, RESULT_KEYS.solved, { misses: state.misses }) }
    : { phase: 'finished', result: winResult(0, 2, RESULT_KEYS.hanged, { misses: state.misses }) };
}

export const rules: GameRules<HangmanConfig, HangmanState, HangmanAction, HangmanView, HangmanEvent> = {
  setup: () => {
    const state = initialState();
    if (!state) throw new Error('hangman setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (isOver(state) ? [] : state.word === null ? [0] : [1]),
  validate: (state, action, actor) => validate(state, action, actor),
  apply: (state, action, actor) => play(state, action, actor),
  view: viewOf,
  status,
  legalActions: (state, actor) => {
    if (isOver(state)) return [];
    if (state.word === null) return actor === 0 ? [{ type: 'set-word' as const, word: 'patriki' }] : [];
    if (actor !== 1) return [];
    return (state.script === 'persian' ? PERSIAN : LATIN)
      .filter((letter) => !state.guessed.includes(letter))
      .map((letter) => ({ type: 'guess' as const, letter }));
  },
};

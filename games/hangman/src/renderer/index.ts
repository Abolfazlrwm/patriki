import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { HangmanAction, HangmanEvent, HangmanView } from '../engine/rules.js';
import { HangmanBoard } from './Board.js';

export { HangmanBoard } from './Board.js';

export const renderer: ReactGameRenderer<HangmanView, HangmanAction, HangmanEvent> = {
  kind: 'react',
  Component: HangmanBoard,
};

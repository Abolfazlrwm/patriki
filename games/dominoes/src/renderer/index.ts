import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { DominoesAction, DominoesEvent, DominoesView } from '../engine/rules.js';
import { DominoesBoard } from './Board.js';

export { DominoesBoard } from './Board.js';

export const renderer: ReactGameRenderer<DominoesView, DominoesAction, DominoesEvent> = {
  kind: 'react',
  Component: DominoesBoard,
};

import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { SudokuAction, SudokuEvent, SudokuView } from '../engine/rules.js';
import { SudokuBoard } from './Board.js';

export { SudokuBoard } from './Board.js';

export const renderer: ReactGameRenderer<SudokuView, SudokuAction, SudokuEvent> = {
  kind: 'react',
  Component: SudokuBoard,
};

import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { TicTacToeAction, TicTacToeEvent, TicTacToeView } from '../engine/rules.js';
import { TicTacToeBoard } from './Board.js';

export { TicTacToeBoard } from './Board.js';

export const renderer: ReactGameRenderer<TicTacToeView, TicTacToeAction, TicTacToeEvent> = {
  kind: 'react',
  Component: TicTacToeBoard,
};

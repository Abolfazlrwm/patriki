import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { ChessAction, ChessEvent, ChessView } from '../engine/rules.js';
import { ChessBoard } from './Board.js';

export { ChessBoard } from './Board.js';

export const renderer: ReactGameRenderer<ChessView, ChessAction, ChessEvent> = {
  kind: 'react',
  Component: ChessBoard,
};

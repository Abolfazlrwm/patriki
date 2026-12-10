import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { CheckersAction, CheckersEvent, CheckersView } from '../engine/rules.js';
import { CheckersBoard } from './Board.js';

export { CheckersBoard } from './Board.js';

export const renderer: ReactGameRenderer<CheckersView, CheckersAction, CheckersEvent> = {
  kind: 'react',
  Component: CheckersBoard,
};

import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { GomokuAction, GomokuEvent, GomokuView } from '../engine/rules.js';
import { GomokuBoard } from './Board.js';

export { GomokuBoard } from './Board.js';

export const renderer: ReactGameRenderer<GomokuView, GomokuAction, GomokuEvent> = {
  kind: 'react',
  Component: GomokuBoard,
};

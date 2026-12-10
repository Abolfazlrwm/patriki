import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { SnakeAction, SnakeEvent, SnakeView } from '../engine/rules.js';
import { SnakeBoard } from './Board.js';

export { SnakeBoard } from './Board.js';

export const renderer: ReactGameRenderer<SnakeView, SnakeAction, SnakeEvent> = {
  kind: 'react',
  Component: SnakeBoard,
};

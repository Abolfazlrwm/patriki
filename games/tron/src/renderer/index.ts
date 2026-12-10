import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { TronAction, TronEvent, TronView } from '../engine/rules.js';
import { TronBoard } from './Board.js';

export { TronBoard } from './Board.js';

export const renderer: ReactGameRenderer<TronView, TronAction, TronEvent> = {
  kind: 'react',
  Component: TronBoard,
};

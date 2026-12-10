import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { BreakoutAction, BreakoutEvent, BreakoutView } from '../engine/rules.js';
import { BreakoutBoard } from './Board.js';

export { BreakoutBoard } from './Board.js';

export const renderer: ReactGameRenderer<BreakoutView, BreakoutAction, BreakoutEvent> = {
  kind: 'react',
  Component: BreakoutBoard,
};

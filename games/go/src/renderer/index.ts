import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { GoAction, GoEvent, GoView } from '../engine/rules.js';
import { GoBoard } from './Board.js';

export { GoBoard } from './Board.js';

export const renderer: ReactGameRenderer<GoView, GoAction, GoEvent> = {
  kind: 'react',
  Component: GoBoard,
};

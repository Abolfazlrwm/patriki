import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { DotsAndBoxesAction, DotsAndBoxesEvent, DotsAndBoxesView } from '../engine/rules.js';
import { DotsAndBoxesBoard } from './Board.js';

export { DotsAndBoxesBoard } from './Board.js';

export const renderer: ReactGameRenderer<DotsAndBoxesView, DotsAndBoxesAction, DotsAndBoxesEvent> = {
  kind: 'react',
  Component: DotsAndBoxesBoard,
};

import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { CrazyEightsAction, CrazyEightsEvent, CrazyEightsView } from '../engine/rules.js';
import { CrazyEightsBoard } from './Board.js';

export { CrazyEightsBoard } from './Board.js';

export const renderer: ReactGameRenderer<CrazyEightsView, CrazyEightsAction, CrazyEightsEvent> = {
  kind: 'react',
  Component: CrazyEightsBoard,
};

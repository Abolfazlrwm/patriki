import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { LudoAction, LudoEvent, LudoView } from '../engine/rules.js';
import { LudoBoard } from './Board.js';

export { LudoBoard } from './Board.js';

export const renderer: ReactGameRenderer<LudoView, LudoAction, LudoEvent> = {
  kind: 'react',
  Component: LudoBoard,
};

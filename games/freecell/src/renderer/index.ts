import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { FreecellAction, FreecellEvent, FreecellView } from '../engine/rules.js';
import { FreecellBoard } from './Board.js';

export { FreecellBoard } from './Board.js';

export const renderer: ReactGameRenderer<FreecellView, FreecellAction, FreecellEvent> = {
  kind: 'react',
  Component: FreecellBoard,
};

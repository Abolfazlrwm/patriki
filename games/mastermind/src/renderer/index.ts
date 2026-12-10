import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { MastermindAction, MastermindEvent, MastermindView } from '../engine/rules.js';
import { MastermindBoard } from './Board.js';

export { MastermindBoard } from './Board.js';

export const renderer: ReactGameRenderer<MastermindView, MastermindAction, MastermindEvent> = {
  kind: 'react',
  Component: MastermindBoard,
};

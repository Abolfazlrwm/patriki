import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { BackgammonAction, BackgammonEvent, BackgammonView } from '../engine/rules.js';
import { BackgammonBoard } from './Board.js';

export { BackgammonBoard } from './Board.js';

export const renderer: ReactGameRenderer<BackgammonView, BackgammonAction, BackgammonEvent> = {
  kind: 'react',
  Component: BackgammonBoard,
};

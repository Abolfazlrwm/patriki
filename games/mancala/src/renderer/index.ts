import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { MancalaAction, MancalaEvent, MancalaView } from '../engine/rules.js';
import { MancalaBoard } from './Board.js';

export { MancalaBoard } from './Board.js';

export const renderer: ReactGameRenderer<MancalaView, MancalaAction, MancalaEvent> = {
  kind: 'react',
  Component: MancalaBoard,
};

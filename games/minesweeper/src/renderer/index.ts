import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { MinesweeperAction, MinesweeperEvent, MinesweeperView } from '../engine/rules.js';
import { MinesweeperBoard } from './Board.js';

export { MinesweeperBoard } from './Board.js';

export const renderer: ReactGameRenderer<MinesweeperView, MinesweeperAction, MinesweeperEvent> = {
  kind: 'react',
  Component: MinesweeperBoard,
};

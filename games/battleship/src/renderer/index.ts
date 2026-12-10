import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { BattleshipAction, BattleshipEvent, BattleshipView } from '../engine/rules.js';
import { BattleshipBoard } from './Board.js';

export { BattleshipBoard } from './Board.js';

export const renderer: ReactGameRenderer<BattleshipView, BattleshipAction, BattleshipEvent> = {
  kind: 'react',
  Component: BattleshipBoard,
};

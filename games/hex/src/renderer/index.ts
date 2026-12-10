import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { HexAction, HexEvent, HexView } from '../engine/rules.js';
import { HexBoard } from './Board.js';

export { HexBoard } from './Board.js';

export const renderer: ReactGameRenderer<HexView, HexAction, HexEvent> = {
  kind: 'react',
  Component: HexBoard,
};

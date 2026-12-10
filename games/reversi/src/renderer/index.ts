import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { ReversiAction, ReversiEvent, ReversiView } from '../engine/rules.js';
import { ReversiBoard } from './Board.js';

export { ReversiBoard } from './Board.js';

export const renderer: ReactGameRenderer<ReversiView, ReversiAction, ReversiEvent> = {
  kind: 'react',
  Component: ReversiBoard,
};

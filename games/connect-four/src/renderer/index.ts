import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { ConnectFourAction, ConnectFourEvent, ConnectFourView } from '../engine/rules.js';
import { ConnectFourBoard } from './Board.js';

export { ConnectFourBoard, type ConnectFourBoardProps } from './Board.js';

export const renderer: ReactGameRenderer<ConnectFourView, ConnectFourAction, ConnectFourEvent> = {
  kind: 'react',
  Component: ConnectFourBoard,
};

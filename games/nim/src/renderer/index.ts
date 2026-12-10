import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { NimAction, NimEvent, NimView } from '../engine/rules.js';
import { NimBoard } from './Board.js';

export { NimBoard } from './Board.js';

export const renderer: ReactGameRenderer<NimView, NimAction, NimEvent> = {
  kind: 'react',
  Component: NimBoard,
};

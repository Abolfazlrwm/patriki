import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { QuoridorAction, QuoridorEvent, QuoridorView } from '../engine/rules.js';
import { QuoridorBoard } from './Board.js';

export { QuoridorBoard } from './Board.js';

export const renderer: ReactGameRenderer<QuoridorView, QuoridorAction, QuoridorEvent> = {
  kind: 'react',
  Component: QuoridorBoard,
};

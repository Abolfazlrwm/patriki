import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { Merge2048Action, Merge2048Event, Merge2048View } from '../engine/rules.js';
import { Merge2048Board } from './Board.js';

export { Merge2048Board } from './Board.js';

export const renderer: ReactGameRenderer<Merge2048View, Merge2048Action, Merge2048Event> = {
  kind: 'react',
  Component: Merge2048Board,
};

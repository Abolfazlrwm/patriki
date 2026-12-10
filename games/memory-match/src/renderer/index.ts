import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { MemoryMatchAction, MemoryMatchEvent, MemoryMatchView } from '../engine/rules.js';
import { MemoryMatchBoard } from './Board.js';

export { MemoryMatchBoard } from './Board.js';

export const renderer: ReactGameRenderer<MemoryMatchView, MemoryMatchAction, MemoryMatchEvent> = {
  kind: 'react',
  Component: MemoryMatchBoard,
};

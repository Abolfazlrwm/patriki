import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type {
  RockPaperScissorsAction,
  RockPaperScissorsEvent,
  RockPaperScissorsView,
} from '../engine/rules.js';
import { RockPaperScissorsBoard } from './Board.js';

export { RockPaperScissorsBoard } from './Board.js';

export const renderer: ReactGameRenderer<
  RockPaperScissorsView,
  RockPaperScissorsAction,
  RockPaperScissorsEvent
> = {
  kind: 'react',
  Component: RockPaperScissorsBoard,
};

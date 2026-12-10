import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { HeartsAction, HeartsEvent, HeartsView } from '../engine/rules.js';
import { HeartsBoard } from './Board.js';

export { HeartsBoard } from './Board.js';

export const renderer: ReactGameRenderer<HeartsView, HeartsAction, HeartsEvent> = {
  kind: 'react',
  Component: HeartsBoard,
};

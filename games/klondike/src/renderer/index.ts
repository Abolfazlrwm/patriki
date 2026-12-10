import type { ReactGameRenderer } from '@patriki/game-sdk/react';
import type { KlondikeAction, KlondikeEvent, KlondikeView } from '../engine/rules.js';
import { KlondikeBoard } from './Board.js';

export { KlondikeBoard } from './Board.js';

export const renderer: ReactGameRenderer<KlondikeView, KlondikeAction, KlondikeEvent> = {
  kind: 'react',
  Component: KlondikeBoard,
};

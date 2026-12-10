/**
 * Renderer contracts (types only). Kept in a separate entry so the engine entry never depends on React.
 */
import type { ComponentType } from 'react';
import type { CoreAction, GameEvent, GamePlayer, Locale, SeatIndex, SequencedEvents } from './types.js';

export interface GameRendererProps<V, A, E extends GameEvent = GameEvent> {
  readonly view: V;
  /** `null` for spectators and replay viewers. */
  readonly seat: SeatIndex | null;
  readonly players: readonly GamePlayer[];
  readonly canAct: boolean;
  /** Action sent and awaiting acknowledgement. */
  readonly pendingActionId: string | null;
  readonly recent: readonly SequencedEvents<E>[];
  dispatch(action: A | CoreAction): void;
  readonly locale: Locale;
  /** Direction of the surrounding UI. Boards stay direction-neutral. */
  readonly direction: 'rtl' | 'ltr';
  readonly theme: 'light' | 'dark';
  readonly reducedMotion: boolean;
  t(key: string, params?: Readonly<Record<string, string | number>>): string;
}

export interface ReactGameRenderer<V, A, E extends GameEvent = GameEvent> {
  readonly kind: 'react';
  readonly Component: ComponentType<GameRendererProps<V, A, E>>;
}

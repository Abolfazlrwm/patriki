/**
 * Renderer contracts (types only). Kept in a separate entry so the engine entry never depends on React.
 */
import type { ComponentType } from 'react';
import type {
  AnyGameDefinition,
  CoreAction,
  GameEvent,
  GameMetadata,
  GamePlayer,
  Locale,
  SeatIndex,
  SequencedEvents,
} from './types.js';

export interface GameRendererProps<V, A, E extends GameEvent = GameEvent> {
  readonly view: V;
  /** `null` for spectators and replay viewers. */
  readonly seat: SeatIndex | null;
  readonly players: readonly GamePlayer[];
  readonly canAct: boolean;
  /** Action sent and awaiting acknowledgement. */
  readonly pendingActionId: string | null;
  /** On a remote arcade seat the authority owns the clock; a player only selects their own direction. */
  readonly networkSteer?: (direction: 'up' | 'down' | 'left' | 'right') => void;
  readonly recent: readonly SequencedEvents<E>[];
  /** Sends an action to the authority, which validates it; the renderer never changes state itself. */
  readonly dispatch: (action: A | CoreAction) => void;
  readonly locale: Locale;
  /** Direction of the surrounding UI. Boards stay direction-neutral. */
  readonly direction: 'rtl' | 'ltr';
  readonly theme: 'light' | 'dark';
  readonly reducedMotion: boolean;
  /** Translation function of the app (ICU MessageFormat), including the game's own keys. */
  readonly t: (key: string, params?: Readonly<Record<string, string | number>>) => string;
}

export interface ReactGameRenderer<V, A, E extends GameEvent = GameEvent> {
  readonly kind: 'react';
  readonly Component: ComponentType<GameRendererProps<V, A, E>>;
}

/** A renderer whose type parameters are erased, for registries. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyReactGameRenderer = ReactGameRenderer<any, any, any>;

/** One game's UI strings (ICU MessageFormat), keyed by locale. Keys must match across locales. */
export type GameMessages = Readonly<Record<Locale, Readonly<Record<string, string>>>>;

/**
 * One game as listed in the generated client registry (GAME_SDK.md §4.3). Only the metadata is
 * bundled eagerly; the engine, renderer and strings are separate chunks loaded on demand. AI
 * entry points live in a separate registry that only the AI Web Worker imports.
 *
 * Entry-point conventions checked by the generated code: the package root exports `definition`,
 * `./manifest` exports `metadata`, `./renderer` exports `renderer`, `./i18n` exports `messages`
 * and the optional `./ai` exports `aiFactory`.
 */
export interface GameModule {
  readonly metadata: GameMetadata;
  loadEngine(): Promise<AnyGameDefinition>;
  loadRenderer(): Promise<AnyReactGameRenderer>;
  loadMessages(): Promise<GameMessages>;
}

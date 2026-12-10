import type { AnyGameDefinition, GamePlayer, SeatIndex } from '@patriki/game-sdk';
import { LocalAuthority, SessionClient, type SessionClientState } from '@patriki/net';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DisposableAIRunner } from '../ai/worker-runner';

export interface LocalGameOptions {
  readonly definition: AnyGameDefinition;
  /** Must be referentially stable for the lifetime of one game. */
  readonly players: readonly GamePlayer[];
  /** Game configuration (validated by the session); must be referentially stable. */
  readonly config?: unknown;
  /** Creates the AI runner for a new game; required when a seat is played by the AI. */
  readonly createAI?: (() => DisposableAIRunner) | undefined;
  /**
   * Hidden-information pass-and-play: one connection per human seat, each seeing only what that
   * seat may see. Otherwise all human seats share one connection.
   */
  readonly seatViews: boolean;
  /** Changing the key starts a new game. */
  readonly gameKey: number;
}

export type GameAction = { readonly type: string } & Readonly<Record<string, unknown>>;
type State = SessionClientState<unknown>;

export interface LocalGame {
  /** The shared connection's state, or (with seat views) the state of the lowest human seat. */
  readonly state: State | null;
  /** Per-seat states when `seatViews` is on (empty otherwise). */
  readonly seatStates: ReadonlyMap<SeatIndex, State>;
  /** Sends an action, as `seat` when seat views are on. */
  readonly dispatch: (action: GameAction, seat?: SeatIndex) => void;
  readonly resign: (seat?: SeatIndex) => void;
}

/** Pause before each AI move so the computer's reply is visible. */
const AI_DELAY_MS = 400;

/**
 * An offline game on this device: a LocalAuthority runs the shared rules and the session clients
 * render what the authority sends, exactly as they would for LAN or online play.
 */
export function useLocalGame({
  definition,
  players,
  config,
  createAI,
  seatViews,
  gameKey,
}: LocalGameOptions): LocalGame {
  const [state, setState] = useState<State | null>(null);
  const [seatStates, setSeatStates] = useState<ReadonlyMap<SeatIndex, State>>(new Map());
  const clientsRef = useRef<Map<SeatIndex | 'shared', SessionClient<unknown>>>(new Map());

  useEffect(() => {
    const ai = players.some((player) => player.kind === 'ai') ? createAI?.() : undefined;
    const authority = new LocalAuthority({
      definition,
      players,
      ...(config === undefined ? {} : { config }),
      ...(ai ? { ai, aiDelayMs: AI_DELAY_MS } : {}),
      onAIFailure: (error: unknown) => {
        console.warn('AI failure; a fallback move was played', error);
      },
    });
    const clients = new Map<SeatIndex | 'shared', SessionClient<unknown>>();
    const unsubscribers: (() => void)[] = [];
    const humanSeats = players.filter((player) => player.kind === 'human').map((player) => player.seat);
    if (seatViews) {
      const firstSeat = Math.min(...humanSeats);
      for (const seat of humanSeats) {
        const client = new SessionClient<unknown>(authority.connectSeat(seat), authority.sessionId);
        clients.set(seat, client);
        unsubscribers.push(
          client.subscribe((next) => {
            setSeatStates((previous) => new Map(previous).set(seat, next));
            if (seat === firstSeat) setState(next);
          }),
        );
      }
    } else {
      const client = new SessionClient<unknown>(authority.connect(), authority.sessionId);
      clients.set('shared', client);
      unsubscribers.push(client.subscribe(setState));
    }
    clientsRef.current = clients;
    for (const client of clients.values()) client.join();
    return () => {
      for (const unsubscribe of unsubscribers) unsubscribe();
      authority.dispose();
      ai?.dispose();
      clientsRef.current = new Map();
      setState(null);
      setSeatStates(new Map());
    };
  }, [definition, players, config, createAI, seatViews, gameKey]);

  const dispatch = useCallback((action: GameAction, seat?: SeatIndex) => {
    const clients = clientsRef.current;
    const client = (seat === undefined ? undefined : clients.get(seat)) ?? clients.get('shared');
    client?.dispatch(action);
  }, []);
  const resign = useCallback(
    (seat?: SeatIndex) => {
      dispatch({ type: 'core.resign' }, seat);
    },
    [dispatch],
  );

  return { state, seatStates, dispatch, resign };
}

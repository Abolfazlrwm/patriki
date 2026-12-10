import type { AnyGameDefinition, GamePlayer } from '@patriki/game-sdk';
import { LocalAuthority, SessionClient, type SessionClientState } from '@patriki/net';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DisposableAIRunner } from '../ai/worker-runner';

export interface LocalGameOptions {
  readonly definition: AnyGameDefinition;
  /** Must be referentially stable for the lifetime of one game. */
  readonly players: readonly GamePlayer[];
  /** Creates the AI runner for a new game; required when a seat is played by the AI. */
  readonly createAI?: (() => DisposableAIRunner) | undefined;
  /** Changing the key starts a new game. */
  readonly gameKey: number;
}

export type GameAction = { readonly type: string } & Readonly<Record<string, unknown>>;

export interface LocalGame {
  readonly state: SessionClientState<unknown> | null;
  readonly dispatch: (action: GameAction) => void;
  readonly resign: () => void;
}

/** Pause before each AI move so the computer's reply is visible. */
const AI_DELAY_MS = 400;

/**
 * An offline game on this device: a LocalAuthority runs the shared rules and the session client
 * renders what the authority sends, exactly as it would for LAN or online play.
 */
export function useLocalGame({ definition, players, createAI, gameKey }: LocalGameOptions): LocalGame {
  const [state, setState] = useState<SessionClientState<unknown> | null>(null);
  const clientRef = useRef<SessionClient<unknown> | null>(null);

  useEffect(() => {
    const ai = players.some((player) => player.kind === 'ai') ? createAI?.() : undefined;
    const authority = new LocalAuthority({
      definition,
      players,
      ...(ai ? { ai, aiDelayMs: AI_DELAY_MS } : {}),
      onAIFailure: (error: unknown) => {
        console.warn('AI failure; a fallback move was played', error);
      },
    });
    const client = new SessionClient<unknown>(authority.connect(), authority.sessionId);
    clientRef.current = client;
    const unsubscribe = client.subscribe(setState);
    client.join();
    return () => {
      unsubscribe();
      client.close();
      ai?.dispose();
      clientRef.current = null;
      setState(null);
    };
  }, [definition, players, createAI, gameKey]);

  const dispatch = useCallback((action: GameAction) => {
    clientRef.current?.dispatch(action);
  }, []);
  const resign = useCallback(() => {
    clientRef.current?.dispatch({ type: 'core.resign' });
  }, []);

  return { state, dispatch, resign };
}

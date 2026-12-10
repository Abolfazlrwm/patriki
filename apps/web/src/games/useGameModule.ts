import type { AnyGameDefinition } from '@patriki/game-sdk';
import type { AnyReactGameRenderer, GameModule } from '@patriki/game-sdk/react';
import { useCallback, useEffect, useState } from 'react';

export type LoadedGame =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly error: unknown }
  | {
      readonly status: 'ready';
      readonly definition: AnyGameDefinition;
      readonly renderer: AnyReactGameRenderer;
    };

/** Loads a game's engine and renderer chunks; `retry` reloads after a failure (for example offline). */
export function useGameModule(module: GameModule): { readonly game: LoadedGame; readonly retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [game, setGame] = useState<LoadedGame>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    setGame({ status: 'loading' });
    Promise.all([module.loadEngine(), module.loadRenderer()]).then(
      ([definition, renderer]) => {
        if (!cancelled) setGame({ status: 'ready', definition, renderer });
      },
      (error: unknown) => {
        console.error(`Could not load ${module.metadata.id}`, error);
        if (!cancelled) setGame({ status: 'error', error });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [module, attempt]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { game, retry };
}

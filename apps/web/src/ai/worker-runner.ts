import type { AIRunner } from '@patriki/net';
import type { AIWorkerRequest, AIWorkerResponse } from './game-ai.worker';

/** Thinking time offered to the AI per move; each game also caps its own search. */
const AI_TIME_BUDGET_MS = 2_000;

export type DisposableAIRunner = AIRunner<unknown, unknown> & { dispose(): void };

interface Pending {
  resolve(action: unknown): void;
  reject(error: Error): void;
}

/**
 * AI runner backed by a module Web Worker (one per game in progress). If the worker cannot load
 * or crashes, pending requests are rejected and the offline authority plays a legal fallback move.
 */
export function createWorkerAIRunner(gameId: string): DisposableAIRunner {
  const worker = new Worker(new URL('./game-ai.worker.ts', import.meta.url), {
    type: 'module',
    name: `${gameId}-ai`,
  });
  const pending = new Map<number, Pending>();
  let nextId = 1;

  const failAll = (error: Error) => {
    for (const request of pending.values()) request.reject(error);
    pending.clear();
  };

  worker.onmessage = (event: MessageEvent<AIWorkerResponse>) => {
    const response = event.data;
    const request = pending.get(response.id);
    if (!request) return;
    pending.delete(response.id);
    if ('error' in response) request.reject(new Error(response.error));
    else request.resolve(response.action);
  };
  worker.onerror = (event: ErrorEvent) => {
    event.preventDefault();
    failAll(new Error(event.message || 'The AI worker failed'));
  };

  return {
    choose: ({ seat, view, difficulty, seed }) =>
      new Promise<unknown>((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        const request: AIWorkerRequest = {
          id,
          gameId,
          seat,
          view,
          difficulty,
          seed,
          timeMs: AI_TIME_BUDGET_MS,
        };
        worker.postMessage(request);
      }),
    dispose: () => {
      worker.terminate();
      failAll(new Error('The game was closed'));
    },
  };
}

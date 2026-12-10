/// <reference lib="webworker" />
/**
 * Runs game AIs off the main thread so the UI never freezes while the computer thinks. The worker
 * only proposes an action; the offline authority validates it like any human move, so a buggy or
 * slow AI can never change the game state by itself.
 */
import type { AnyGameAIFactory, Difficulty } from '@patriki/game-sdk';
import { aiLoaders } from './ai-registry.generated';

export interface AIWorkerRequest {
  readonly id: number;
  readonly gameId: string;
  readonly seat: number;
  /** The AI seat's own view, never the authority state. */
  readonly view: unknown;
  readonly difficulty: Difficulty;
  readonly seed: number;
  readonly timeMs: number;
}

export type AIWorkerResponse =
  { readonly id: number; readonly action: unknown } | { readonly id: number; readonly error: string };

const factories = new Map<string, Promise<AnyGameAIFactory>>();

function factoryFor(gameId: string): Promise<AnyGameAIFactory> {
  const cached = factories.get(gameId);
  if (cached) return cached;
  const load = aiLoaders[gameId];
  if (!load) return Promise.reject(new Error(`No AI is registered for ${gameId}`));
  const factory = load();
  factories.set(gameId, factory);
  return factory;
}

async function handle(request: AIWorkerRequest): Promise<AIWorkerResponse> {
  const { id, gameId, seat, view, difficulty, seed, timeMs } = request;
  try {
    const factory = await factoryFor(gameId);
    const action: unknown = await factory
      .create(difficulty)
      .chooseAction({ observation: view, seat, seed, budget: { timeMs } });
    return { id, action };
  } catch (error) {
    return { id, error: error instanceof Error ? error.message : String(error) };
  }
}

self.onmessage = (event: MessageEvent<AIWorkerRequest>) => {
  void handle(event.data).then((response) => {
    self.postMessage(response);
  });
};

import type { KeyValueStore } from '@patriki/platform';
import { create } from 'zustand';

/** Recently started games on this device (ids only, newest first). Nothing leaves the device. */
const STORAGE_KEY = 'recent-games.v1';
const LIMIT = 6;

interface RecentStore {
  readonly ids: readonly string[];
  readonly add: (gameId: string) => void;
}

export function parseRecent(raw: string | null, known: ReadonlySet<string>): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    const ids = value.filter((id): id is string => typeof id === 'string' && known.has(id));
    return [...new Set(ids)].slice(0, LIMIT);
  } catch {
    return [];
  }
}

export async function loadRecent(storage: KeyValueStore, known: ReadonlySet<string>): Promise<string[]> {
  return parseRecent(await storage.get(STORAGE_KEY), known);
}

export function createRecentStore(initial: readonly string[], storage: KeyValueStore) {
  return create<RecentStore>((set, get) => ({
    ids: initial,
    add: (gameId) => {
      const ids = [gameId, ...get().ids.filter((id) => id !== gameId)].slice(0, LIMIT);
      set({ ids });
      void storage.set(STORAGE_KEY, JSON.stringify(ids));
    },
  }));
}

export type RecentHook = ReturnType<typeof createRecentStore>;

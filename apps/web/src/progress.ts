import type { KeyValueStore } from '@patriki/platform';
import { create } from 'zustand';

/**
 * Favourites, per-game statistics and recent results for games played on this device. Kept in local
 * storage only (nothing leaves the device, and online results are not mixed in). Only results the
 * local authority produced are recorded, so they describe this device's own games.
 */
const STORAGE_KEY = 'progress.v1';
const HISTORY_LIMIT = 20;

export type Outcome = 'won' | 'lost' | 'draw' | 'played';
export type PlayMode = 'solo' | 'ai' | 'local';

export interface GameStats {
  readonly played: number;
  readonly won: number;
  readonly lost: number;
  readonly drawn: number;
  /** Best score in single-player games that keep one. */
  readonly best: number | null;
}

export interface HistoryEntry {
  readonly gameId: string;
  readonly mode: PlayMode;
  readonly outcome: Outcome;
  readonly score: number | null;
  /** Epoch milliseconds. */
  readonly at: number;
}

export interface Progress {
  readonly favorites: readonly string[];
  readonly stats: Readonly<Record<string, GameStats>>;
  readonly history: readonly HistoryEntry[];
}

export const EMPTY_PROGRESS: Progress = { favorites: [], stats: {}, history: [] };
export const EMPTY_STATS: GameStats = { played: 0, won: 0, lost: 0, drawn: 0, best: null };

const count = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0;
const OUTCOMES: readonly Outcome[] = ['won', 'lost', 'draw', 'played'];
const MODES: readonly PlayMode[] = ['solo', 'ai', 'local'];
const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Parses stored progress, keeping only well-formed entries for known games. */
export function parseProgress(raw: string | null, known: ReadonlySet<string>): Progress {
  if (!raw) return EMPTY_PROGRESS;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return EMPTY_PROGRESS;
  }
  if (!isRecord(value)) return EMPTY_PROGRESS;
  const favorites = Array.isArray(value['favorites'])
    ? [...new Set(value['favorites'].filter((id): id is string => typeof id === 'string' && known.has(id)))]
    : [];
  const stats: Record<string, GameStats> = {};
  if (isRecord(value['stats'])) {
    for (const [id, entry] of Object.entries(value['stats'])) {
      if (!known.has(id) || !isRecord(entry)) continue;
      const best = entry['best'];
      stats[id] = {
        played: count(entry['played']),
        won: count(entry['won']),
        lost: count(entry['lost']),
        drawn: count(entry['drawn']),
        best: typeof best === 'number' && Number.isFinite(best) ? best : null,
      };
    }
  }
  const history: HistoryEntry[] = [];
  if (Array.isArray(value['history'])) {
    for (const entry of value['history']) {
      if (!isRecord(entry)) continue;
      const { gameId, mode, outcome, score, at } = entry;
      const knownMode = MODES.find((candidate) => candidate === mode);
      const knownOutcome = OUTCOMES.find((candidate) => candidate === outcome);
      if (typeof gameId !== 'string' || !known.has(gameId) || !knownMode || !knownOutcome) continue;
      if (typeof at !== 'number' || !Number.isFinite(at)) continue;
      history.push({
        gameId,
        mode: knownMode,
        outcome: knownOutcome,
        score: typeof score === 'number' && Number.isFinite(score) ? score : null,
        at,
      });
    }
  }
  return { favorites, stats, history: history.slice(0, HISTORY_LIMIT) };
}

/** Adds one finished game to the statistics and the history (newest first). */
export function withResult(progress: Progress, entry: HistoryEntry): Progress {
  const previous = progress.stats[entry.gameId] ?? EMPTY_STATS;
  const next: GameStats = {
    played: previous.played + 1,
    won: previous.won + (entry.outcome === 'won' ? 1 : 0),
    lost: previous.lost + (entry.outcome === 'lost' ? 1 : 0),
    drawn: previous.drawn + (entry.outcome === 'draw' ? 1 : 0),
    best: entry.score === null ? previous.best : Math.max(previous.best ?? entry.score, entry.score),
  };
  return {
    ...progress,
    stats: { ...progress.stats, [entry.gameId]: next },
    history: [entry, ...progress.history].slice(0, HISTORY_LIMIT),
  };
}

interface ProgressStore extends Progress {
  readonly toggleFavorite: (gameId: string) => void;
  readonly record: (entry: HistoryEntry) => void;
  readonly clear: () => void;
}

export async function loadProgress(storage: KeyValueStore, known: ReadonlySet<string>): Promise<Progress> {
  return parseProgress(await storage.get(STORAGE_KEY), known);
}

export function createProgressStore(initial: Progress, storage: KeyValueStore) {
  const save = (progress: Progress) => {
    void storage.set(STORAGE_KEY, JSON.stringify(progress));
  };
  return create<ProgressStore>((set, get) => {
    const snapshot = (): Progress => {
      const { favorites, stats, history } = get();
      return { favorites, stats, history };
    };
    return {
      ...initial,
      toggleFavorite: (gameId) => {
        const { favorites } = get();
        const next = favorites.includes(gameId)
          ? favorites.filter((id) => id !== gameId)
          : [gameId, ...favorites];
        set({ favorites: next });
        save({ ...snapshot(), favorites: next });
      },
      record: (entry) => {
        const next = withResult(snapshot(), entry);
        set(next);
        save(next);
      },
      clear: () => {
        const next: Progress = { ...snapshot(), stats: {}, history: [] };
        set(next);
        save(next);
      },
    };
  });
}

export type ProgressHook = ReturnType<typeof createProgressStore>;

/**
 * A tiny two-player test game ("race to 10"): players alternately add 1 or 2 to a shared total;
 * whoever reaches 10 wins. It exercises every SDK feature the session runtime depends on,
 * including seat-restricted events.
 */
import { z } from 'zod';
import type { GameDefinition, GameEvent, Viewer } from '../src/index.js';

export interface RaceConfig {
  readonly target: number;
}
export interface RaceState {
  readonly total: number;
  readonly turn: number;
  readonly winner: number | null;
  readonly history: readonly number[];
}
export type RaceAction = { readonly type: 'add'; readonly amount: 1 | 2 };
export interface RaceView {
  readonly total: number;
  readonly turn: number;
  readonly winner: number | null;
  readonly viewer: string;
}
export type RaceEvent = GameEvent & { readonly type: 'added' | 'secret' | 'won' };

const configSchema = z.object({ target: z.number().int().min(3).max(50) });
const actionSchema = z.object({ type: z.literal('add'), amount: z.union([z.literal(1), z.literal(2)]) });

export function createRaceGame(
  overrides: Partial<GameDefinition<RaceConfig, RaceState, RaceAction, RaceView, RaceEvent>['rules']> = {},
) {
  const definition: GameDefinition<RaceConfig, RaceState, RaceAction, RaceView, RaceEvent> = {
    metadata: {
      id: 'race-to-ten',
      engineVersion: '1.0.0',
      sdkApi: 1,
      nameKey: 'race.name',
      descriptionKey: 'race.description',
      rulesKey: 'race.rules',
      category: 'puzzle',
      players: { min: 2, max: 2 },
      tempo: 'turn-based',
      supportsAsync: false,
      supportsDrawOffer: false,
      hiddenInformation: false,
      randomness: 'none',
      modes: { online: true, lan: true, offlineAI: false, localMultiplayer: true },
      rankable: false,
      estimatedMinutes: { min: 1, max: 2 },
      rendererKind: 'react',
      replayPolicy: 'actions',
    },
    config: { schema: configSchema, defaults: { target: 10 } },
    actionSchema,
    rules: {
      setup: () => ({ state: { total: 0, turn: 0, winner: null, history: [] }, events: [] }),
      activeSeats: (state) => (state.winner === null ? [state.turn] : []),
      validate: (state, action) =>
        state.winner !== null
          ? { ok: false, code: 'race.finished' }
          : action.amount === 1 || action.amount === 2
            ? { ok: true }
            : { ok: false, code: 'race.amount' },
      apply: (state, action, actor) => {
        const total = Math.min(state.total + action.amount, 10);
        const winner = total >= 10 ? actor : null;
        const events: RaceEvent[] = [
          { type: 'added', data: { seat: actor, amount: action.amount } },
          { type: 'secret', visibility: { seats: [actor] }, data: { note: 'only the actor sees this' } },
        ];
        if (winner !== null) events.push({ type: 'won', data: { seat: winner } });
        return {
          state: { total, turn: actor === 0 ? 1 : 0, winner, history: [...state.history, action.amount] },
          events,
        };
      },
      view: (state, viewer: Viewer) => ({
        total: state.total,
        turn: state.turn,
        winner: state.winner,
        viewer: viewer.kind === 'seat' ? `seat-${viewer.seat}` : viewer.kind,
      }),
      status: (state) =>
        state.winner === null
          ? { phase: 'ongoing' }
          : {
              phase: 'finished',
              result: {
                outcome: 'decisive',
                placements: [
                  { seat: 0, rank: state.winner === 0 ? 1 : 2 },
                  { seat: 1, rank: state.winner === 1 ? 1 : 2 },
                ],
                reasonKey: 'race.reached-target',
              },
            },
      legalActions: (state, actor) =>
        state.winner === null && state.turn === actor
          ? [
              { type: 'add', amount: 1 },
              { type: 'add', amount: 2 },
            ]
          : [],
      ...overrides,
    },
    serializer: {
      stateVersion: 1,
      serialize: (state) => ({
        total: state.total,
        turn: state.turn,
        winner: state.winner,
        history: [...state.history],
      }),
      deserialize: (json) => {
        const parsed = z
          .object({
            total: z.number(),
            turn: z.number(),
            winner: z.number().nullable(),
            history: z.array(z.number()),
          })
          .parse(json);
        return parsed;
      },
    },
  };
  return definition;
}

export const PLAYERS = [
  { seat: 0, ref: 'test:a', kind: 'human', displayName: 'A' },
  { seat: 1, ref: 'test:b', kind: 'human', displayName: 'B' },
] as const;

export const SEED = 'ab'.repeat(32);

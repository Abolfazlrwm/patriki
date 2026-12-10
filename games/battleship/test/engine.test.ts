import { createSession, rngOrigin, SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  dealFleet,
  definition,
  ERROR_CODES,
  FLEET,
  initialState,
  MAX_SHUFFLES,
  play,
  rules,
  serializer,
  viewOf,
  type BattleshipState,
} from '../src/index.js';

const SEED = 'ab'.repeat(32);
const start = (): BattleshipState => {
  const state = initialState(null, rngOrigin(SEED));
  if (!state) throw new Error('setup');
  return state;
};
const readyBoth = (state: BattleshipState) =>
  play(play(state, { type: 'ready' }, 0).state, { type: 'ready' }, 1).state;

describe('battleship rules', () => {
  it('deals valid fleets deterministically from the seed', () => {
    const a = start();
    const b = start();
    expect(a.fleets).toEqual(b.fleets);
    for (const fleet of a.fleets) {
      expect(fleet.map((ship) => ship.size)).toEqual([...FLEET]);
      const cells = fleet.flatMap((ship) => ship.cells);
      expect(new Set(cells).size).toBe(17);
      for (const ship of fleet) {
        const rows = new Set(ship.cells.map((cell) => Math.floor(cell / 10)));
        const columns = new Set(ship.cells.map((cell) => cell % 10));
        expect(rows.size === 1 || columns.size === 1).toBe(true);
      }
    }
    expect(dealFleet(rngOrigin('cd'.repeat(32))).fleet).not.toEqual(a.fleets[0]);
  });

  it('never shows a fleet to the opponent or to spectators', () => {
    const state = start();
    const ownCells = state.fleets[0].flatMap((ship) => ship.cells);
    const opponentView = viewOf(state, { kind: 'seat', seat: 1 });
    expect(
      opponentView.ownShips
        .flatMap((ship) => ship.cells)
        .some((cell) => ownCells.includes(cell) && !state.fleets[1].some((s) => s.cells.includes(cell))),
    ).toBe(false);
    expect(viewOf(state, { kind: 'spectator' }).ownShips).toEqual([]);
    expect(JSON.stringify(viewOf(state, { kind: 'seat', seat: 1 }))).not.toContain(
      JSON.stringify(state.fleets[0][0]?.cells),
    );
  });

  it('re-deals only the acting fleet, limits re-deals and hides re-deal events from the opponent', () => {
    const state = start();
    const shuffled = play(state, { type: 'shuffle' }, 0);
    expect(shuffled.state.fleets[1]).toEqual(state.fleets[1]);
    expect(shuffled.state.fleets[0]).not.toEqual(state.fleets[0]);
    expect(shuffled.events[0]?.visibility).toEqual({ seats: [0] });
    let limited = state;
    for (let index = 0; index < MAX_SHUFFLES; index += 1)
      limited = play(limited, { type: 'shuffle' }, 0).state;
    expect(rules.validate(limited, { type: 'shuffle' }, 0, { now: 0 })).toMatchObject({
      code: ERROR_CODES.noShuffles,
    });
  });

  it('starts the battle when both are ready and alternates shots', () => {
    const state = start();
    expect(rules.activeSeats(state)).toEqual([0, 1]);
    expect(rules.validate(state, { type: 'fire', cell: 0 }, 0, { now: 0 })).toMatchObject({
      code: ERROR_CODES.phase,
    });
    const battle = readyBoth(state);
    expect(battle.phase).toBe('battle');
    expect(rules.validate(battle, { type: 'fire', cell: 0 }, 1, { now: 0 })).toMatchObject({
      code: ERROR_CODES.notYourTurn,
    });
    const after = play(battle, { type: 'fire', cell: 0 }, 0).state;
    expect(after.turn).toBe(1);
    expect(
      rules.validate(play(after, { type: 'fire', cell: 5 }, 1).state, { type: 'fire', cell: 0 }, 0, {
        now: 0,
      }),
    ).toMatchObject({ code: ERROR_CODES.repeated });
  });

  it('reports hits and sunk ships, and wins when the whole fleet is sunk', () => {
    let state = readyBoth(start());
    const targets = state.fleets[1].flatMap((ship) => ship.cells);
    const misses = Array.from({ length: 100 }, (_, cell) => cell).filter(
      (cell) => !state.fleets[0].some((ship) => ship.cells.includes(cell)),
    );
    let sunkSeen = 0;
    for (const [index, cell] of targets.entries()) {
      const shot = play(state, { type: 'fire', cell }, 0);
      expect(shot.events[0]).toMatchObject({ data: { hit: true } });
      if (shot.events[0]?.type === 'shot.fired' && shot.events[0].data.sunk) sunkSeen += 1;
      state = shot.state;
      if (state.phase === 'over') break;
      state = play(state, { type: 'fire', cell: misses[index] ?? 0 }, 1).state;
    }
    expect(sunkSeen).toBe(5);
    expect(state.winner).toBe(0);
    expect(viewOf(state, { kind: 'seat', seat: 1 }).sunk[1]).toHaveLength(5);
    expect(rules.status(state)).toMatchObject({
      phase: 'finished',
      result: {
        placements: [
          { seat: 0, rank: 1 },
          { seat: 1, rank: 2 },
        ],
      },
    });
  });

  it('round-trips through the serializer, rejects bad logs and passes conformance', () => {
    const state = play(play(start(), { type: 'shuffle' }, 1).state, { type: 'ready' }, 0).state;
    const json = serializer.serialize(state);
    expect(serializer.serialize(serializer.deserialize(json, 1))).toEqual(json);
    expect(serializer.deserialize(json, 1).fleets).toEqual(state.fleets);
    expect(() =>
      serializer.deserialize({ ...(json as object), log: [{ s: 0, a: { type: 'fire', cell: 3 } }] }, 1),
    ).toThrow(SerializationError);
    expect(() => serializer.deserialize({ ...(json as object), origin: null }, 1)).toThrow(
      SerializationError,
    );
    expect(
      runConformance(definition, { playouts: 4, invalidActions: [{ type: 'fire', cell: 100 }] }).failures,
    ).toEqual([]);
    const session = createSession({
      id: 's',
      definition,
      config: {},
      players: [
        { seat: 0, ref: 'a', kind: 'human', displayName: 'A' },
        { seat: 1, ref: 'b', kind: 'human', displayName: 'B' },
      ],
      seed: SEED,
      now: 0,
    });
    expect(JSON.stringify(session.viewFor({ kind: 'seat', seat: 1 }))).not.toContain(
      JSON.stringify(session.state.fleets[0][0]?.cells),
    );
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});

import { createSession, rngOrigin, SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  definition,
  ERROR_CODES,
  fits,
  initialState,
  pips,
  play,
  rules,
  serializer,
  TILES,
  viewOf,
  type DominoesState,
} from '../src/index.js';

const SEED = 'cd'.repeat(32);
const start = (seed = SEED): DominoesState => {
  const state = initialState(null, rngOrigin(seed));
  if (!state) throw new Error('setup');
  return state;
};
const tileOf = (a: number, b: number) =>
  TILES.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a));
const ctx = { now: 0 };

describe('dominoes rules', () => {
  it('deals 7 + 7 tiles and a 14-tile boneyard deterministically, without duplicates', () => {
    const state = start();
    expect(TILES).toHaveLength(28);
    expect(state.hands[0]).toHaveLength(7);
    expect(state.hands[1]).toHaveLength(7);
    expect(state.boneyard).toHaveLength(14);
    expect(new Set([...state.hands[0], ...state.hands[1], ...state.boneyard]).size).toBe(28);
    expect(start()).toEqual(state);
    expect(start('ef'.repeat(32)).hands).not.toEqual(state.hands);
    expect(initialState(null, null)).toBeNull();
  });

  it('starts with the highest double held, played by its holder', () => {
    for (const seed of ['01', '02', '03', '04', '05'].map((s) => s.repeat(32))) {
      const state = start(seed);
      const held = [...state.hands[0], ...state.hands[1]];
      const doubles = held.filter((tile) => TILES[tile]?.[0] === TILES[tile]?.[1]);
      if (doubles.length > 0) {
        const highest = Math.max(...doubles.map((tile) => TILES[tile]?.[0] ?? 0));
        expect(TILES[state.lead]).toEqual([highest, highest]);
      }
      expect(state.hands[state.turn]).toContain(state.lead);
      const other = state.turn === 0 ? 1 : 0;
      expect(
        rules.validate(state, { type: 'play', tile: state.lead, end: 'left' }, other, ctx),
      ).toMatchObject({ code: ERROR_CODES.notYourTurn });
      const wrong = state.hands[state.turn].find((tile) => tile !== state.lead);
      if (wrong !== undefined)
        expect(
          rules.validate(state, { type: 'play', tile: wrong, end: 'left' }, state.turn, ctx),
        ).toMatchObject({ code: ERROR_CODES.mustLead });
      expect(rules.legalActions?.(state, state.turn)).toEqual([
        { type: 'play', tile: state.lead, end: 'left' },
      ]);
    }
  });

  it('places matching tiles on the correct end and rejects tiles that do not match or are not held', () => {
    const base: DominoesState = {
      ...start(),
      hands: [
        [tileOf(6, 6), tileOf(6, 2), tileOf(1, 1)],
        [tileOf(3, 3), tileOf(6, 3), tileOf(0, 1)],
      ],
      boneyard: [tileOf(4, 4)],
      lead: tileOf(6, 6),
      turn: 0,
    };
    const first = play(base, { type: 'play', tile: tileOf(6, 6), end: 'left' }, 0).state;
    expect(viewOf(first, { kind: 'spectator' }).ends).toEqual([6, 6]);
    expect(fits(first, tileOf(6, 3))).toEqual(['left', 'right']);
    expect(rules.validate(first, { type: 'play', tile: tileOf(0, 1), end: 'left' }, 1, ctx)).toMatchObject({
      code: ERROR_CODES.noMatch,
    });
    expect(rules.validate(first, { type: 'play', tile: tileOf(6, 2), end: 'left' }, 1, ctx)).toMatchObject({
      code: ERROR_CODES.notInHand,
    });
    expect(rules.validate(first, { type: 'draw' }, 1, ctx)).toMatchObject({ code: ERROR_CODES.canPlay });
    const second = play(first, { type: 'play', tile: tileOf(6, 3), end: 'right' }, 1).state;
    expect(viewOf(second, { kind: 'spectator' }).ends).toEqual([6, 3]);
    const third = play(second, { type: 'play', tile: tileOf(6, 2), end: 'left' }, 0).state;
    expect(third.line.map((p) => [p.left, p.right])).toEqual([
      [2, 6],
      [6, 6],
      [6, 3],
    ]);
  });

  it('forces drawing before passing and records numbers a player lacks', () => {
    const base: DominoesState = {
      ...start(),
      hands: [
        [tileOf(5, 5), tileOf(0, 0)],
        [tileOf(1, 2), tileOf(1, 3)],
      ],
      boneyard: [tileOf(2, 4)],
      lead: tileOf(5, 5),
      turn: 0,
    };
    const led = play(base, { type: 'play', tile: tileOf(5, 5), end: 'left' }, 0).state;
    expect(rules.validate(led, { type: 'pass' }, 1, ctx)).toMatchObject({ code: ERROR_CODES.mustDraw });
    expect(rules.legalActions?.(led, 1)).toEqual([{ type: 'draw' }]);
    const drew = play(led, { type: 'draw' }, 1).state;
    expect(drew.hands[1]).toContain(tileOf(2, 4));
    expect(drew.lacks[1]).toEqual([5]);
    expect(drew.turn).toBe(1);
    expect(rules.validate(drew, { type: 'draw' }, 1, ctx)).toMatchObject({ code: ERROR_CODES.boneyardEmpty });
    const passed = play(drew, { type: 'pass' }, 1).state;
    expect(passed.turn).toBe(0);
    expect(rules.status(passed)).toEqual({ phase: 'ongoing' });
  });

  it('wins by emptying the hand and scores the opponent pips', () => {
    const base: DominoesState = {
      ...start(),
      hands: [[tileOf(4, 4)], [tileOf(6, 5), tileOf(0, 1)]],
      boneyard: [],
      lead: tileOf(4, 4),
      turn: 0,
    };
    const done = play(base, { type: 'play', tile: tileOf(4, 4), end: 'left' }, 0).state;
    expect(done.winner).toBe(0);
    expect(rules.activeSeats(done)).toEqual([]);
    expect(rules.status(done)).toMatchObject({
      phase: 'finished',
      result: {
        placements: [
          { seat: 0, rank: 1 },
          { seat: 1, rank: 2 },
        ],
      },
    });
    expect(JSON.stringify(rules.status(done))).toContain(String(pips(tileOf(6, 5)) + pips(tileOf(0, 1))));
    expect(rules.validate(done, { type: 'pass' }, 1, ctx)).toMatchObject({ code: ERROR_CODES.finished });
    expect(viewOf(done, { kind: 'seat', seat: 1 }).revealed?.[1]).toEqual([tileOf(6, 5), tileOf(0, 1)]);
  });

  it('ends a blocked game after two passes: lighter hand wins, equal hands draw', () => {
    const blockedBase = (hand0: number[], hand1: number[]): DominoesState => ({
      ...start(),
      hands: [hand0, hand1],
      boneyard: [],
      line: [{ tile: tileOf(3, 3), left: 3, right: 3 }],
      lead: tileOf(3, 3),
      turn: 0,
    });
    const twoPasses = (state: DominoesState) =>
      play(play(state, { type: 'pass' }, 0).state, { type: 'pass' }, 1).state;
    const lighter = twoPasses(blockedBase([tileOf(0, 1)], [tileOf(6, 6)]));
    expect(lighter.blocked).toBe(true);
    expect(rules.status(lighter)).toMatchObject({
      phase: 'finished',
      result: {
        placements: [
          { seat: 0, rank: 1 },
          { seat: 1, rank: 2 },
        ],
      },
    });
    const even = twoPasses(blockedBase([tileOf(0, 2)], [tileOf(1, 1)]));
    expect(rules.status(even)).toMatchObject({
      phase: 'finished',
      result: {
        placements: [
          { seat: 0, rank: 1 },
          { seat: 1, rank: 1 },
        ],
      },
    });
  });

  it('hides the opponent hand and the boneyard order from every viewer', () => {
    const state = start();
    const view = viewOf(state, { kind: 'seat', seat: 0 });
    expect(view.hand).toEqual(state.hands[0]);
    expect(view.handSizes).toEqual([7, 7]);
    expect(view.revealed).toBeNull();
    expect(viewOf(state, { kind: 'spectator' }).hand).toEqual([]);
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
    const leaked = JSON.stringify(session.viewFor({ kind: 'seat', seat: 1 }));
    expect(leaked).not.toContain(JSON.stringify(session.state.hands[0]));
    expect(leaked).not.toContain(JSON.stringify(session.state.boneyard));
  });

  it('round-trips through the serializer, rejects forged logs and passes conformance', () => {
    let state = start();
    for (let step = 0; step < 6; step += 1) {
      const action = rules.legalActions?.(state, state.turn)?.[0];
      if (!action) break;
      state = play(state, action, state.turn).state;
    }
    const json = serializer.serialize(state);
    const restored = serializer.deserialize(json, 1);
    expect(restored.hands).toEqual(state.hands);
    expect(serializer.serialize(restored)).toEqual(json);
    expect(() =>
      serializer.deserialize({ ...(json as object), log: [{ s: 0, a: { type: 'pass' } }] }, 1),
    ).toThrow(SerializationError);
    expect(() => serializer.deserialize({ ...(json as object), origin: null }, 1)).toThrow(
      SerializationError,
    );
    expect(
      runConformance(definition, { playouts: 6, invalidActions: [{ type: 'play', tile: 28, end: 'left' }] })
        .failures,
    ).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});

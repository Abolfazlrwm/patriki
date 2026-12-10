import { rngOrigin, SerializationError, type GamePlayer } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import { TRACK_CELLS, tokenCell } from '../src/renderer/Board.js';
import {
  ACTION_LIMIT,
  definition,
  ERROR_CODES,
  HOME,
  initialState,
  play,
  rules,
  serializer,
  squareOf,
  YARD,
  type LudoState,
} from '../src/index.js';

const ctx = { now: 0 };
const start = (players = 2, seed = '3c'.repeat(32)): LudoState => {
  const state = initialState({ players }, rngOrigin(seed));
  if (!state) throw new Error('setup');
  return state;
};
const withDie = (state: LudoState, die: number, tokens?: number[][], turn = 0): LudoState => ({
  ...state,
  tokens: tokens ?? state.tokens,
  turn,
  phase: 'move',
  die,
  sixes: die === 6 ? 1 : 0,
});
const seats = (count: number): GamePlayer[] =>
  Array.from({ length: count }, (_, seat) => ({
    seat,
    ref: `p${seat}`,
    kind: 'human',
    displayName: `P${seat}`,
  }));

describe('ludo rules', () => {
  it('sets up 2–4 players with the right colours and rejects other counts', () => {
    expect(start(2).colors).toEqual([0, 2]);
    expect(start(3).colors).toEqual([0, 1, 2]);
    expect(start(4).colors).toEqual([0, 1, 2, 3]);
    expect(
      start(4)
        .tokens.flat()
        .every((progress) => progress === YARD),
    ).toBe(true);
    expect(initialState({ players: 1 }, rngOrigin('3c'.repeat(32)))).toBeNull();
    expect(initialState({ players: 5 }, rngOrigin('3c'.repeat(32)))).toBeNull();
    expect(initialState({ players: 2 }, null)).toBeNull();
  });

  it('draws a board whose track has 52 distinct squares with colour starts 13 apart', () => {
    expect(new Set(TRACK_CELLS.map(([x, y]) => `${x},${y}`)).size).toBe(52);
    for (const [x, y] of TRACK_CELLS) expect(x >= 6 && x <= 8 ? true : y >= 6 && y <= 8).toBe(true);
    for (let index = 0; index < 52; index += 1) {
      const [ax, ay] = TRACK_CELLS[index] ?? [0, 0];
      const [bx, by] = TRACK_CELLS[(index + 1) % 52] ?? [0, 0];
      expect(Math.abs(ax - bx) + Math.abs(ay - by)).toBeLessThanOrEqual(2);
    }
    expect(squareOf(1, 0)).toBe(13);
    expect(squareOf(3, 20)).toBe((39 + 20) % 52);
    expect(squareOf(0, 51)).toBeNull();
    expect(tokenCell(0, 51, 0)).toEqual([1, 7]);
    expect(tokenCell(2, 55, 0)).toEqual([9, 7]);
  });

  it('requires a roll first and a 6 to leave the yard; otherwise the turn passes', () => {
    const state = start();
    expect(rules.validate(state, { type: 'move', token: 0 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.mustRoll,
    });
    expect(rules.validate(state, { type: 'roll' }, 1, ctx)).toMatchObject({ code: ERROR_CODES.notYourTurn });
    let current = state;
    let sawPass = false;
    let sawSix = false;
    for (let roll = 0; roll < 40 && !(sawPass && sawSix); roll += 1) {
      const seat = current.turn;
      const result = play(current, { type: 'roll' }, seat);
      const rolled = result.events[0];
      if (rolled?.type !== 'die.rolled') throw new Error('expected a roll');
      if (rolled.data.value !== 6) {
        expect(result.events[1]).toMatchObject({ type: 'turn.passed', data: { reason: 'no-move' } });
        expect(result.state.turn).toBe((seat + 1) % 2);
        sawPass = true;
        current = result.state;
      } else {
        expect(result.state.phase).toBe('move');
        expect(rules.validate(result.state, { type: 'roll' }, seat, ctx)).toMatchObject({
          code: ERROR_CODES.mustMove,
        });
        const out = play(result.state, { type: 'move', token: 2 }, seat).state;
        expect(out.tokens[seat]?.[2]).toBe(0);
        expect(out.turn).toBe(seat);
        expect(out.phase).toBe('roll');
        sawSix = true;
        current = out;
      }
    }
    expect(sawPass && sawSix).toBe(true);
  });

  it('moves exactly, refuses overshooting home and gives another roll on reaching home', () => {
    const base = start();
    const near = withDie(base, 3, [
      [53, 54, YARD, YARD],
      [YARD, YARD, YARD, YARD],
    ]);
    expect(rules.validate(near, { type: 'move', token: 1 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.cannotMove,
    });
    expect(rules.validate(near, { type: 'move', token: 2 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.cannotMove,
    });
    const home = play(near, { type: 'move', token: 0 }, 0).state;
    expect(home.tokens[0]?.[0]).toBe(HOME);
    expect(home.turn).toBe(0);
    expect(home.phase).toBe('roll');
    const blocked = withDie(base, 5, [
      [54, 55, HOME, HOME],
      [YARD, YARD, YARD, YARD],
    ]);
    expect(rules.legalActions?.(blocked, 0)).toEqual([]);
  });

  it('captures on ordinary squares (with another roll) but not on safe squares', () => {
    const base = start();
    // Red token at progress 2 moves 3 to square 5; yellow (colour 2) is on square 5 at progress (5 - 26 + 52) % 52 = 31.
    const capture = play(
      withDie(base, 3, [
        [2, YARD, YARD, YARD],
        [31, YARD, YARD, YARD],
      ]),
      { type: 'move', token: 0 },
      0,
    );
    expect(capture.events[0]).toMatchObject({
      type: 'token.moved',
      data: { captured: [{ seat: 1, token: 0 }] },
    });
    expect(capture.state.tokens[1]?.[0]).toBe(YARD);
    expect(capture.state.turn).toBe(0);
    // Square 8 is a star: yellow at progress (8 - 26 + 52) % 52 = 34 survives.
    const safe = play(
      withDie(base, 3, [
        [5, YARD, YARD, YARD],
        [34, YARD, YARD, YARD],
      ]),
      { type: 'move', token: 0 },
      0,
    );
    expect(safe.events[0]).toMatchObject({ data: { captured: [] } });
    expect(safe.state.tokens[1]?.[0]).toBe(34);
    expect(safe.state.turn).toBe(1);
  });

  it('forfeits the turn on a third six', () => {
    const base = { ...start(), sixes: 2 };
    let found = false;
    // Find an RNG position where the next roll is a 6.
    let probe: LudoState = base;
    for (let attempt = 0; attempt < 60 && !found; attempt += 1) {
      const result = play(probe, { type: 'roll' }, 0);
      if (result.events[0]?.type === 'die.rolled' && result.events[0].data.value === 6) {
        expect(result.events[1]).toMatchObject({ type: 'turn.passed', data: { reason: 'three-sixes' } });
        expect(result.state.turn).toBe(1);
        found = true;
      }
      probe = { ...base, rng: result.state.rng };
    }
    expect(found).toBe(true);
  });

  it('wins when all four tokens are home and ranks by progress at the action limit', () => {
    const last = withDie(start(4), 2, [
      [54, HOME, HOME, HOME],
      [10, YARD, YARD, YARD],
      [YARD, YARD, YARD, YARD],
      [3, 4, YARD, YARD],
    ]);
    const won = play(last, { type: 'move', token: 0 }, 0).state;
    expect(won.winner).toBe(0);
    expect(rules.activeSeats(won)).toEqual([]);
    expect(rules.status(won)).toMatchObject({
      phase: 'finished',
      result: {
        placements: [
          { seat: 0, rank: 1 },
          { seat: 1, rank: 2 },
          { seat: 2, rank: 2 },
          { seat: 3, rank: 2 },
        ],
      },
    });
    expect(rules.validate(won, { type: 'roll' }, 1, ctx)).toMatchObject({ code: ERROR_CODES.finished });
    const filler = Array.from({ length: ACTION_LIMIT - 1 }, () => ({
      seat: 0,
      action: { type: 'roll' as const },
    }));
    const limited = play(
      {
        ...withDie(start(2), 1, [
          [10, YARD, YARD, YARD],
          [20, YARD, YARD, YARD],
        ]),
        log: filler,
      },
      { type: 'move', token: 0 },
      0,
    ).state;
    expect(limited.limitReached).toBe(true);
    expect(rules.status(limited)).toMatchObject({
      phase: 'finished',
      result: {
        reasonKey: 'ludo.result.limit',
        placements: [
          { seat: 0, rank: 2 },
          { seat: 1, rank: 1 },
        ],
      },
    });
  });

  it('round-trips through the serializer and passes conformance with 2 and 4 players', () => {
    let state = start(3);
    for (let step = 0; step < 60; step += 1) {
      const action = rules.legalActions?.(state, state.turn)?.[0];
      if (!action) break;
      state = play(state, action, state.turn).state;
    }
    const json = serializer.serialize(state);
    const restored = serializer.deserialize(json, 1);
    expect(restored.tokens).toEqual(state.tokens);
    expect(restored.players).toBe(3);
    expect(serializer.serialize(restored)).toEqual(json);
    expect(() => serializer.deserialize({ ...(json as object), setup: { players: 7 } }, 1)).toThrow(
      SerializationError,
    );
    expect(() =>
      serializer.deserialize({ ...(json as object), log: [{ s: 0, a: { type: 'move', token: 0 } }] }, 1),
    ).toThrow(SerializationError);
    expect(
      runConformance(definition, { playouts: 2, invalidActions: [{ type: 'move', token: 4 }] }).failures,
    ).toEqual([]);
    expect(runConformance(definition, { playouts: 2, players: seats(4) }).failures).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});

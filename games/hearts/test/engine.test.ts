import { makeCard, rngOrigin, SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  definition,
  ERROR_CODES,
  initialState,
  legalActions,
  play,
  QUEEN_OF_SPADES,
  rules,
  serializer,
  TWO_OF_CLUBS,
  viewOf,
  type HeartsState,
} from '../src/index.js';

const ctx = { now: 0 };
const seed = (n: number) => n.toString(16).padStart(64, '0');
const start = (n = 1, target = 50): HeartsState => {
  const state = initialState({ target }, rngOrigin(seed(n)));
  if (!state) throw new Error('setup');
  return state;
};
const passAll = (state: HeartsState) =>
  [0, 1, 2, 3].reduce((current, seat) => {
    const action = legalActions(current, seat)[0];
    if (!action) throw new Error('no pass');
    return play(current, action, seat).state;
  }, state);
/** A play-phase position with the given hands (13 tricks' worth not required). */
const position = (hands: number[][], extra: Partial<HeartsState> = {}): HeartsState => ({
  ...start(),
  hands,
  phase: 'play',
  turn: 0,
  ...extra,
});

describe('hearts rules', () => {
  it('deals 13 cards each and starts with a simultaneous pass to the left', () => {
    const state = start();
    expect(state.hands.map((hand) => hand.length)).toEqual([13, 13, 13, 13]);
    expect(new Set(state.hands.flat()).size).toBe(52);
    expect(state.phase).toBe('pass');
    expect(rules.activeSeats(state)).toEqual([0, 1, 2, 3]);
    const mine = state.hands[0] ?? [];
    expect(rules.validate(state, { type: 'pass', cards: mine.slice(0, 2) }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.passThree,
    });
    expect(
      rules.validate(state, { type: 'pass', cards: [mine[0] ?? 0, mine[0] ?? 0, mine[1] ?? 0] }, 0, ctx),
    ).toMatchObject({ code: ERROR_CODES.passThree });
    expect(
      rules.validate(state, { type: 'pass', cards: (state.hands[1] ?? []).slice(0, 3) }, 0, ctx),
    ).toMatchObject({ code: ERROR_CODES.notInHand });
    const once = play(state, { type: 'pass', cards: mine.slice(0, 3) }, 0).state;
    expect(rules.validate(once, { type: 'pass', cards: mine.slice(3, 6) }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.alreadyPassed,
    });
    expect(rules.activeSeats(once)).toEqual([1, 2, 3]);
    // Other seats cannot see what seat 0 chose.
    expect(viewOf(once, { kind: 'seat', seat: 1 }).myPass).toBeNull();
    expect(viewOf(once, { kind: 'seat', seat: 1 }).passed).toEqual([true, false, false, false]);
    expect(JSON.stringify(viewOf(once, { kind: 'seat', seat: 1 }))).not.toContain(
      JSON.stringify(mine.slice(0, 3)),
    );
    const passed = [1, 2, 3].reduce((current, seat) => {
      const action = legalActions(current, seat)[0];
      return action ? play(current, action, seat).state : current;
    }, once);
    expect(passed.phase).toBe('play');
    // Seat 1 received seat 0's cards (passing left).
    for (const card of mine.slice(0, 3)) expect(passed.hands[1]).toContain(card);
    expect(viewOf(passed, { kind: 'seat', seat: 1 }).received).toEqual(
      [...mine.slice(0, 3)].sort((a, b) => a - b),
    );
    expect(passed.hands[passed.turn]).toContain(TWO_OF_CLUBS);
  });

  it('enforces the opening lead, following suit, broken hearts and the first-trick point rule', () => {
    const clubs = (rank: number) => makeCard(0, rank);
    const hearts = (rank: number) => makeCard(2, rank);
    let state = position([
      [TWO_OF_CLUBS, clubs(5), hearts(3)],
      [clubs(9), hearts(9), QUEEN_OF_SPADES],
      [hearts(10), QUEEN_OF_SPADES - 1, makeCard(1, 4)],
      [clubs(12), makeCard(1, 9), hearts(12)],
    ]);
    expect(rules.validate(state, { type: 'play', card: clubs(5) }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.leadTwo,
    });
    state = play(state, { type: 'play', card: TWO_OF_CLUBS }, 0).state;
    expect(rules.validate(state, { type: 'play', card: hearts(9) }, 1, ctx)).toMatchObject({
      code: ERROR_CODES.followSuit,
    });
    state = play(state, { type: 'play', card: clubs(9) }, 1).state;
    // Seat 2 has no clubs: it must avoid points on the first trick.
    expect(rules.validate(state, { type: 'play', card: hearts(10) }, 2, ctx)).toMatchObject({
      code: ERROR_CODES.noPointsFirst,
    });
    state = play(state, { type: 'play', card: makeCard(1, 4) }, 2).state;
    state = play(state, { type: 'play', card: clubs(12) }, 3).state;
    // King of clubs (seat 3) wins and leads; hearts are not broken yet.
    expect(state.turn).toBe(3);
    expect(state.tricks).toHaveLength(1);
    expect(rules.validate(state, { type: 'play', card: hearts(12) }, 3, ctx)).toMatchObject({
      code: ERROR_CODES.heartsNotBroken,
    });
    state = play(state, { type: 'play', card: makeCard(1, 9) }, 3).state;
    state = play(state, { type: 'play', card: hearts(3) }, 0).state;
    expect(state.heartsBroken).toBe(true);
  });

  it('scores hearts and the queen, and shooting the moon gives everyone else 26', () => {
    // Last trick of a hand: seat 0 has taken 23 points so far and wins the final trick with the ace of hearts.
    const tricks = Array.from({ length: 12 }, () => ({ winner: 0, plays: [] }));
    const final = position([[makeCard(2, 0)], [makeCard(2, 5)], [makeCard(2, 6)], [makeCard(0, 3)]], {
      tricks,
      taken: [23, 0, 0, 0],
      heartsBroken: true,
      scores: [0, 0, 0, 0],
    });
    let state = final;
    for (const seat of [0, 1, 2, 3])
      state = play(state, { type: 'play', card: state.hands[seat]?.[0] ?? 0 }, seat).state;
    expect(state.history.at(-1)).toEqual([0, 26, 26, 26]);
    expect(state.scores).toEqual([0, 26, 26, 26]);
    expect(state.handNo).toBe(1);
    // Hand two passes to the right.
    expect(state.phase).toBe('pass');
    // Without the moon, points go to the taker; reaching the target ends the game.
    const normal = position([[makeCard(2, 0)], [makeCard(2, 5)], [makeCard(2, 6)], [makeCard(0, 3)]], {
      tricks,
      taken: [10, 13, 0, 0],
      heartsBroken: true,
      scores: [40, 0, 0, 0],
    });
    let end = normal;
    for (const seat of [0, 1, 2, 3])
      end = play(end, { type: 'play', card: end.hands[seat]?.[0] ?? 0 }, seat).state;
    expect(end.scores).toEqual([53, 13, 0, 0]);
    expect(end.phase).toBe('over');
    expect(rules.status(end)).toMatchObject({
      phase: 'finished',
      result: {
        placements: [
          { seat: 0, rank: 4 },
          { seat: 1, rank: 3 },
          { seat: 2, rank: 1 },
          { seat: 3, rank: 1 },
        ],
      },
    });
  });

  it('never shows a seat another seat’s hand', () => {
    const state = passAll(start(4));
    for (const seat of [0, 1, 2, 3]) {
      const view = viewOf(state, { kind: 'seat', seat });
      expect(view.hand).toEqual(state.hands[seat]);
      const others = [0, 1, 2, 3].filter((s) => s !== seat).flatMap((s) => state.hands[s] ?? []);
      for (const card of others) expect(view.hand).not.toContain(card);
      expect(JSON.stringify(view)).not.toContain('rng');
    }
    expect(viewOf(state, { kind: 'spectator' }).hand).toEqual([]);
  });

  it('round-trips through the serializer and passes conformance', () => {
    let state = passAll(start(2));
    for (let i = 0; i < 9; i += 1) {
      const action = legalActions(state, state.turn)[0];
      if (action) state = play(state, action, state.turn).state;
    }
    const json = serializer.serialize(state);
    expect(serializer.deserialize(json, 1).hands).toEqual(state.hands);
    expect(() => serializer.deserialize({ ...(json as object), setup: { target: 70 } }, 1)).toThrow(
      SerializationError,
    );
    const seats = [0, 1, 2, 3].map((seat) => ({
      seat,
      ref: `t:${seat}`,
      kind: 'human' as const,
      displayName: `P${seat}`,
    }));
    expect(
      runConformance(definition, {
        playouts: 1,
        players: seats,
        invalidActions: [{ type: 'play', card: 99 }],
      }).failures,
    ).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  }, 120_000);
});

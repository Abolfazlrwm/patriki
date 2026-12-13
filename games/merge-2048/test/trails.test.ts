import { rngOrigin } from '@patriki/game-sdk';
import { describe, expect, it } from 'vitest';
import { initialState, movableDirections, play, slide, type Direction } from '../src/index.js';
import { slideTrails, trailsMatch } from '../src/renderer/trails.js';

const DIRECTIONS: readonly Direction[] = ['up', 'down', 'left', 'right'];

describe('2048 slide trails (animation only)', () => {
  it('merges the two tiles nearest the wall and reports both sources', () => {
    const before = [2, 2, 2, 0, 0, 0, 0, 0, 4, 0, 0, 4, 0, 0, 0, 0];
    expect(slideTrails(before, 'left')).toEqual([
      { to: 0, from: [0, 1] },
      { to: 1, from: [2] },
      { to: 8, from: [8, 11] },
    ]);
    expect(slideTrails(before, 'right')).toEqual([
      { to: 3, from: [2, 1] },
      { to: 2, from: [0] },
      { to: 11, from: [11, 8] },
    ]);
  });

  it('never merges a tile twice in one slide', () => {
    const trails = slideTrails([2, 2, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'left');
    expect(trails).toEqual([
      { to: 0, from: [0, 1] },
      { to: 1, from: [2, 3] },
    ]);
  });

  it('reproduces the board the engine computes along whole seeded games', () => {
    let checked = 0;
    for (const seed of ['11', '5a', 'c3', 'ee']) {
      let state = initialState({ target: 2048 }, rngOrigin(seed.repeat(32)));
      if (!state) throw new Error('setup');
      for (let move = 0; move < 400 && !state.over; move += 1) {
        const options = movableDirections(state.board);
        const direction = options[move % options.length];
        if (!direction) break;
        for (const probe of DIRECTIONS) {
          const slid = slide(state.board, probe);
          const rebuilt: number[] = Array.from({ length: 16 }, () => 0);
          for (const trail of slideTrails(state.board, probe))
            rebuilt[trail.to] = trail.from.reduce((sum, cell) => sum + (state?.board[cell] ?? 0), 0);
          expect(rebuilt).toEqual(slid.board);
          checked += 1;
        }
        const before = state.board;
        const next = play(state, { type: 'slide', direction });
        const event = next.events[0];
        if (event?.type !== 'tiles.slid') throw new Error('event');
        expect(
          trailsMatch(slideTrails(before, direction), before, next.state.board, event.data.spawned),
        ).toBe(true);
        state = next.state;
      }
    }
    expect(checked).toBeGreaterThan(400);
  });

  it('refuses to describe a board that did not come from the previous one', () => {
    const before = [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const unrelated = [0, 0, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2];
    expect(trailsMatch(slideTrails(before, 'right'), before, unrelated, 15)).toBe(false);
  });
});

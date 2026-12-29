import { describe, expect, it } from 'vitest';
import { GLICKO2_DEFAULT, updateGlicko2 } from '../src/modules/leaderboards/glicko2.js';

describe('Glicko-2', () => {
  it.each([0, Number.NaN, Number.POSITIVE_INFINITY])('rejects invalid tau %s', (tau) => {
    const games = [{ opponent: GLICKO2_DEFAULT, score: 1 }] as const;
    expect(() => updateGlicko2(GLICKO2_DEFAULT, games, tau)).toThrow(RangeError);
  });

  it.each([0, -0.06, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects invalid volatility %s before calculating a rating',
    (volatility) => {
      expect(() => updateGlicko2({ ...GLICKO2_DEFAULT, volatility }, [])).toThrow(RangeError);
    },
  );

  it('rejects a negative volatility constraint', () => {
    expect(() => updateGlicko2(GLICKO2_DEFAULT, [{ opponent: GLICKO2_DEFAULT, score: 0 }], -0.5)).toThrow(
      RangeError,
    );
  });

  it('rejects invalid player and opponent values before updating the rating', () => {
    expect(() => updateGlicko2({ ...GLICKO2_DEFAULT, rating: Number.NaN }, [])).toThrow(RangeError);
    const opponent = { ...GLICKO2_DEFAULT, rd: -10 };
    expect(() => updateGlicko2(GLICKO2_DEFAULT, [{ opponent, score: 0.5 }])).toThrow(RangeError);
  });

  it('matches the worked example in Glickman (2013)', () => {
    const updated = updateGlicko2({ rating: 1500, rd: 200, volatility: 0.06 }, [
      { opponent: { rating: 1400, rd: 30, volatility: 0.06 }, score: 1 },
      { opponent: { rating: 1550, rd: 100, volatility: 0.06 }, score: 0 },
      { opponent: { rating: 1700, rd: 300, volatility: 0.06 }, score: 0 },
    ]);
    expect(updated.rating).toBeCloseTo(1464.06, 1);
    expect(updated.rd).toBeCloseTo(151.52, 1);
    expect(updated.volatility).toBeCloseTo(0.05999, 4);
  });

  it('only widens the deviation when no games were played', () => {
    const updated = updateGlicko2({ rating: 1700, rd: 80, volatility: 0.06 }, []);
    expect(updated.rating).toBe(1700);
    expect(updated.rd).toBeGreaterThan(80);
    expect(updated.volatility).toBe(0.06);
  });

  it('is symmetric for a draw between equal players', () => {
    const a = updateGlicko2(GLICKO2_DEFAULT, [{ opponent: GLICKO2_DEFAULT, score: 0.5 }]);
    expect(a.rating).toBeCloseTo(1500, 6);
    expect(a.rd).toBeLessThan(350);
  });
});

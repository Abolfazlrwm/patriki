/**
 * Glicko-2 rating update (Mark E. Glickman, "Example of the Glicko-2 system", 2013). Pure and
 * deterministic. Only verified, rated online results may be fed into it: never LAN or offline games.
 */
export interface Glicko2Rating {
  /** Glicko scale, default 1500. */
  readonly rating: number;
  /** Rating deviation, default 350. */
  readonly rd: number;
  /** Volatility, default 0.06. */
  readonly volatility: number;
}

export interface Glicko2Game {
  readonly opponent: Glicko2Rating;
  /** 1 for a win, 0.5 for a draw, 0 for a loss. */
  readonly score: 0 | 0.5 | 1;
}

export const GLICKO2_DEFAULT: Glicko2Rating = { rating: 1500, rd: 350, volatility: 0.06 };

const SCALE = 173.7178;
const CONVERGENCE = 0.000001;

const g = (phi: number) => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
const expected = (mu: number, muJ: number, phiJ: number) => 1 / (1 + Math.exp(-g(phiJ) * (mu - muJ)));

function validateRating(player: Glicko2Rating): void {
  if (!Number.isFinite(player.rating) || !Number.isFinite(player.rd) || player.rd < 0) {
    throw new RangeError('Glicko-2 requires a finite rating and a finite, non-negative deviation');
  }
  if (!Number.isFinite(player.volatility) || player.volatility <= 0) {
    throw new RangeError('Glicko-2 volatility must be finite and positive');
  }
}

/**
 * The player's rating after one rating period. With no games, only the deviation grows.
 * `tau` constrains volatility changes; Glickman suggests 0.3 to 1.2.
 */
export function updateGlicko2(
  player: Glicko2Rating,
  games: readonly Glicko2Game[],
  tau = 0.5,
): Glicko2Rating {
  if (!Number.isFinite(tau) || tau <= 0) {
    throw new RangeError('Glicko-2 tau must be finite and positive');
  }
  validateRating(player);
  const mu = (player.rating - 1500) / SCALE;
  const phi = player.rd / SCALE;
  const sigma = player.volatility;
  if (games.length === 0) {
    return { rating: player.rating, rd: Math.sqrt(phi * phi + sigma * sigma) * SCALE, volatility: sigma };
  }

  let inverseV = 0;
  let deltaSum = 0;
  for (const game of games) {
    validateRating(game.opponent);
    const muJ = (game.opponent.rating - 1500) / SCALE;
    const phiJ = game.opponent.rd / SCALE;
    const e = expected(mu, muJ, phiJ);
    inverseV += g(phiJ) ** 2 * e * (1 - e);
    deltaSum += g(phiJ) * (game.score - e);
  }
  const v = 1 / inverseV;
  const delta = v * deltaSum;

  // New volatility: root of f with the Illinois algorithm (step 5 of the paper).
  const a = Math.log(sigma * sigma);
  const f = (x: number) => {
    const ex = Math.exp(x);
    return (
      (ex * (delta * delta - phi * phi - v - ex)) / (2 * (phi * phi + v + ex) ** 2) - (x - a) / (tau * tau)
    );
  };
  let A = a;
  let B: number;
  if (delta * delta > phi * phi + v) {
    B = Math.log(delta * delta - phi * phi - v);
  } else {
    let k = 1;
    // Stop if floating-point precision prevents a usable lower bracket.
    while (f(a - k * tau) < 0) {
      if (k >= 100) throw new RangeError('Cannot bracket a Glicko-2 volatility update');
      k += 1;
    }
    B = a - k * tau;
  }
  let fA = f(A);
  let fB = f(B);
  for (let iteration = 0; Math.abs(B - A) > CONVERGENCE && iteration < 100; iteration += 1) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA /= 2;
    }
    B = C;
    fB = fC;
  }
  const newSigma = Math.exp(A / 2);

  const phiStar = Math.sqrt(phi * phi + newSigma * newSigma);
  const newPhi = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const newMu = mu + newPhi * newPhi * deltaSum;
  return { rating: newMu * SCALE + 1500, rd: newPhi * SCALE, volatility: newSigma };
}

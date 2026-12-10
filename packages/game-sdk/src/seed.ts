import { bytesToHex } from '@noble/hashes/utils.js';
import { GameSdkError } from './errors.js';
import type { RngSeed } from './types.js';

/** Minimal Web Crypto surface available in browsers, WebViews and Node.js 24. */
interface RandomSource {
  getRandomValues<T extends Uint8Array>(array: T): T;
}

/**
 * Creates a fresh 256-bit seed from the platform CSPRNG. Only authorities call this; engines
 * receive the seed through `SetupContext` and never touch entropy themselves.
 */
export function randomSeed(): RngSeed {
  // `globalThis.crypto` is typed by DOM or @types/node; this package targets neither, so the
  // shape is declared locally and checked at runtime.
  const source = (globalThis as { crypto?: RandomSource }).crypto;
  if (!source) throw new GameSdkError('rng.no-entropy', 'No Web Crypto random source is available.');
  return bytesToHex(source.getRandomValues(new Uint8Array(32)));
}

/** Random identifier for sessions and actions (128 bits, hex). */
export function randomId(): string {
  const source = (globalThis as { crypto?: RandomSource }).crypto;
  if (!source) throw new GameSdkError('rng.no-entropy', 'No Web Crypto random source is available.');
  return bytesToHex(source.getRandomValues(new Uint8Array(16)));
}

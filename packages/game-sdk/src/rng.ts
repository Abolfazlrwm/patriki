import { chacha20 } from '@noble/ciphers/chacha.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { GameSdkError } from './errors.js';
import type { RngSeed } from './types.js';

/**
 * Deterministic, cryptographically strong random stream (ChaCha20 keystream, ADR-0009, D-31).
 * The state lives inside the game state, advances purely and must never appear in a view.
 */
export interface RngState {
  readonly algorithm: 'chacha20';
  /** 32-byte key derived from the seed, lowercase hex. */
  readonly key: string;
  /** Number of 32-bit words consumed so far. */
  readonly counter: number;
}

const SEED_PATTERN = /^[0-9a-f]{64}$/;
const RNG_DOMAIN = utf8ToBytes('patriki-rng');
const COMMITMENT_SEPARATOR = new Uint8Array([0]);
const NONCE = new Uint8Array(12);
const WORDS_PER_BLOCK = 16;

export function assertSeed(seed: RngSeed): void {
  if (!SEED_PATTERN.test(seed)) {
    throw new GameSdkError(
      'rng.invalid-seed',
      'An RNG seed is 64 lowercase hexadecimal characters (256 bits).',
    );
  }
}

/** Derives the stream key from the authority secret: key = SHA-256(utf8("patriki-rng") ‖ seed bytes). */
export function rngFromSeed(seed: RngSeed): RngState {
  assertSeed(seed);
  const key = sha256(concatBytes(RNG_DOMAIN, hexToBytes(seed)));
  return { algorithm: 'chacha20', key: bytesToHex(key), counter: 0 };
}

/** Pure step: the next unsigned 32-bit value and the advanced state. */
export function nextUint32(rng: RngState): readonly [value: number, next: RngState] {
  const block = Math.floor(rng.counter / WORDS_PER_BLOCK);
  const word = rng.counter % WORDS_PER_BLOCK;
  const keystream = chacha20(hexToBytes(rng.key), NONCE, new Uint8Array(64), undefined, block);
  const offset = word * 4;
  const value =
    ((keystream[offset] ?? 0) |
      ((keystream[offset + 1] ?? 0) << 8) |
      ((keystream[offset + 2] ?? 0) << 16) |
      ((keystream[offset + 3] ?? 0) << 24)) >>>
    0;
  return [value, { ...rng, counter: rng.counter + 1 }];
}

/** Unbiased integer in [0, maxExclusive) by rejection sampling (a die: `nextInt(rng, 6)`). */
export function nextInt(rng: RngState, maxExclusive: number): readonly [value: number, next: RngState] {
  if (!Number.isInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > 2 ** 32) {
    throw new GameSdkError(
      'rng.invalid-range',
      `maxExclusive must be an integer in [1, 2^32], got ${maxExclusive}`,
    );
  }
  const limit = 2 ** 32 - (2 ** 32 % maxExclusive);
  let state = rng;
  for (;;) {
    const [value, next] = nextUint32(state);
    state = next;
    if (value < limit) return [value % maxExclusive, state];
  }
}

/** Commitment published when an online session starts: hex(SHA-256(utf8(sessionId) ‖ 0x00 ‖ seed bytes)). */
export function seedCommitment(sessionId: string, seed: RngSeed): string {
  assertSeed(seed);
  return bytesToHex(sha256(concatBytes(utf8ToBytes(sessionId), COMMITMENT_SEPARATOR, hexToBytes(seed))));
}

/** Verifies a revealed seed against the commitment published at session start. */
export function verifySeedCommitment(sessionId: string, seed: RngSeed, commitment: string): boolean {
  return SEED_PATTERN.test(seed) && seedCommitment(sessionId, seed) === commitment;
}

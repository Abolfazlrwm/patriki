/**
 * Room codes: 6 symbols from a 31-symbol alphabet without look-alikes (no I, L, O, 0, 1),
 * drawn from a CSPRNG with rejection sampling so every symbol is equally likely (SECURITY.md S-H4).
 */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;

export type RandomBytes = (length: number) => Uint8Array;

interface RandomSource {
  getRandomValues<T extends Uint8Array>(array: T): T;
}

/** Platform CSPRNG (browsers, WebViews and Node.js 24 all provide Web Crypto). */
export const secureRandomBytes: RandomBytes = (length) => {
  // Declared locally: this package does not depend on DOM or Node typings.
  const source = (globalThis as { crypto?: RandomSource }).crypto;
  if (!source) throw new Error('No Web Crypto random source is available');
  return source.getRandomValues(new Uint8Array(length));
};

export function generateRoomCode(randomBytes: RandomBytes = secureRandomBytes): string {
  const limit = 256 - (256 % ROOM_CODE_ALPHABET.length);
  let code = '';
  while (code.length < ROOM_CODE_LENGTH) {
    for (const byte of randomBytes(16)) {
      if (byte < limit && code.length < ROOM_CODE_LENGTH)
        code += ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length];
    }
  }
  return code;
}

/** Normalizes user input: uppercase, removes spaces and hyphens. Returns null when invalid. */
export function normalizeRoomCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, '');
  return ROOM_CODE_PATTERN.test(code) ? code : null;
}

/** URL-safe random token (join and resume tokens), 128 bits by default. */
export function generateToken(randomBytes: RandomBytes = secureRandomBytes, bytes = 16): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let token = '';
  for (const byte of randomBytes(Math.ceil((bytes * 4) / 3))) token += alphabet[byte & 63];
  return token;
}

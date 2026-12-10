import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { ApiError } from '../common/errors.js';

// Argon2 v19. Accept only this parameter profile; corrupted database values cannot request arbitrary work.
const profile = '$argon2id$v=19$m=65536,t=3,p=1$';
const dummySalt = randomBytes(16);
let running = 0;
async function derive(password: string, nonce: Buffer): Promise<Buffer> {
  if (running >= 4) throw new ApiError(503, 'auth.busy');
  running++;
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      argon2(
        'argon2id',
        { message: password, nonce, memory: 65536, passes: 3, parallelism: 1, tagLength: 32 },
        (error, result) => (error ? reject(error) : resolve(result)),
      );
    });
  } finally {
    running--;
  }
}
const encode = (value: Buffer) => value.toString('base64').replace(/=+$/, '');
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${profile}${encode(salt)}$${encode(await derive(password, salt))}`;
}
export async function matchesPassword(password: string, stored?: string): Promise<boolean> {
  const fields = stored?.startsWith(profile)
    ? /^([A-Za-z0-9+/]{22})\$([A-Za-z0-9+/]{43})$/.exec(stored.slice(profile.length))
    : null;
  const derived = await derive(password, fields?.[1] ? Buffer.from(fields[1], 'base64') : dummySalt);
  return !!fields?.[2] && timingSafeEqual(derived, Buffer.from(fields[2], 'base64'));
}

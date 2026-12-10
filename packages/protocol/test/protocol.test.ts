import { describe, expect, it } from 'vitest';
import {
  decodeClientFrame,
  decodeServerFrame,
  displayNameSchema,
  encodeFrame,
  ERROR_CODES,
  generateRoomCode,
  generateToken,
  LIMITS,
  normalizeRoomCode,
  PROTOCOL_VERSION,
  ROOM_CODE_ALPHABET,
  utf8Length,
  validateClientMessage,
} from '../src/index.js';

const action = (overrides: Record<string, unknown> = {}) => ({
  t: 'session.action',
  d: {
    sessionId: 'session-0001',
    actionId: 'action-0001',
    baseSeq: 0,
    action: { type: 'drop', column: 3 },
    ...overrides,
  },
});

describe('client message validation', () => {
  it('accepts a well-formed action envelope', () => {
    const result = decodeClientFrame(JSON.stringify(action()));
    expect(result).toMatchObject({ ok: true, message: { t: 'session.action' } });
  });

  it('rejects malformed JSON, unknown types and extra fields', () => {
    expect(decodeClientFrame('{not json')).toMatchObject({ ok: false, code: ERROR_CODES.malformed });
    expect(decodeClientFrame(JSON.stringify({ t: 'session.cheat', d: {} }))).toMatchObject({ ok: false });
    expect(decodeClientFrame(JSON.stringify({ ...action(), extra: 1 }))).toMatchObject({ ok: false });
    expect(validateClientMessage(action({ playerId: 'someone-else' }))).toMatchObject({ ok: false });
  });

  it('never accepts a client-supplied player identity or seat in an action', () => {
    expect(validateClientMessage(action({ seat: 1 }))).toMatchObject({ ok: false });
    expect(validateClientMessage(action({ actor: 0 }))).toMatchObject({ ok: false });
  });

  it('rejects bad identifiers, negative sequence numbers and oversized actions', () => {
    expect(validateClientMessage(action({ actionId: 'short' }))).toMatchObject({ ok: false });
    expect(validateClientMessage(action({ actionId: 'has spaces in it' }))).toMatchObject({ ok: false });
    expect(validateClientMessage(action({ baseSeq: -1 }))).toMatchObject({ ok: false });
    expect(validateClientMessage(action({ baseSeq: 1.5 }))).toMatchObject({ ok: false });
    const big = { type: 'drop', padding: 'x'.repeat(LIMITS.actionPayloadMaxBytes) };
    expect(validateClientMessage(action({ action: big }))).toMatchObject({ ok: false });
  });

  it('rejects frames larger than the LAN limit before parsing them', () => {
    const huge = JSON.stringify({ t: 'ping', d: { sentAt: 1 }, pad: 'x'.repeat(LIMITS.lanFrameMaxBytes) });
    expect(decodeClientFrame(huge)).toMatchObject({ ok: false, code: ERROR_CODES.tooLarge });
  });

  it('validates the LAN hello handshake', () => {
    const hello = {
      t: 'hello',
      d: {
        protocolVersion: PROTOCOL_VERSION,
        appVersion: '0.1.0',
        platform: 'windows',
        profile: { localId: 'profile-0001', displayName: 'مهمان' },
        roomCode: 'ABC234',
      },
    };
    expect(validateClientMessage(hello)).toMatchObject({ ok: true });
    expect(validateClientMessage({ ...hello, d: { ...hello.d, roomCode: 'ABC10O' } })).toMatchObject({
      ok: false,
    });
    expect(
      validateClientMessage({ ...hello, d: { ...hello.d, profile: { localId: 'p', displayName: '' } } }),
    ).toMatchObject({
      ok: false,
    });
  });
});

describe('server message validation', () => {
  it('round-trips an events message', () => {
    const message = {
      t: 'session.events' as const,
      d: {
        sessionId: 'session-0001',
        batches: [{ seq: 1, at: 5, events: [{ type: 'disc.dropped', data: { column: 3 } }] }],
        view: { board: [] },
        activeSeats: [1],
      },
    };
    expect(decodeServerFrame(encodeFrame(message))).toEqual({ ok: true, message });
  });

  it('rejects events without active seats and out-of-range seats', () => {
    const base = {
      sessionId: 'session-0001',
      batches: [{ seq: 1, at: 5, events: [{ type: 'disc.dropped' }] }],
      view: null,
    };
    expect(decodeServerFrame(JSON.stringify({ t: 'session.events', d: base })).ok).toBe(false);
    expect(
      decodeServerFrame(JSON.stringify({ t: 'session.events', d: { ...base, activeSeats: [32] } })).ok,
    ).toBe(false);
    expect(
      decodeServerFrame(JSON.stringify({ t: 'session.events', d: { ...base, activeSeats: [0] } })).ok,
    ).toBe(true);
  });
});

describe('room codes and tokens', () => {
  it('generates codes from the 31-symbol alphabet', () => {
    for (let i = 0; i < 200; i += 1) {
      const code = generateRoomCode();
      expect(code).toHaveLength(6);
      for (const symbol of code) expect(ROOM_CODE_ALPHABET).toContain(symbol);
    }
    expect(ROOM_CODE_ALPHABET).toHaveLength(31);
  });

  it('uses rejection sampling (bytes 248–255 are discarded)', () => {
    let call = 0;
    const bytes = () => {
      call += 1;
      return call === 1 ? new Uint8Array(16).fill(250) : new Uint8Array(16).fill(0);
    };
    expect(generateRoomCode(bytes)).toBe('AAAAAA');
    expect(call).toBe(2);
  });

  it('normalizes user input', () => {
    expect(normalizeRoomCode(' abc-234 ')).toBe('ABC234');
    expect(normalizeRoomCode('abc23')).toBeNull();
    expect(normalizeRoomCode('ABCIO1')).toBeNull();
  });

  it('creates URL-safe tokens of at least 128 bits', () => {
    const token = generateToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{22,}$/);
    expect(generateToken()).not.toBe(token);
  });

  it('measures UTF-8 bytes', () => {
    expect(utf8Length('abc')).toBe(3);
    expect(utf8Length('ی')).toBe(2);
    expect(utf8Length('🙂')).toBe(4);
  });
});

describe('display names', () => {
  it('normalizes to NFC, trims and keeps the Persian zero-width non-joiner', () => {
    expect(displayNameSchema.parse('  Cafe\u0301  ')).toBe('Caf\u00e9');
    expect(displayNameSchema.parse('\u0645\u06cc\u200c\u062e\u0648\u0627\u0647\u0645')).toBe(
      '\u0645\u06cc\u200c\u062e\u0648\u0627\u0647\u0645',
    );
  });

  it('rejects control, direction-changing and invisible characters', () => {
    for (const name of [
      'evil\u202egnp.exe',
      'a\u200bb',
      'tab\there',
      'b\ufeffom',
      'x\u2066y\u2069',
      '\u061cname',
    ]) {
      expect(displayNameSchema.safeParse(name).success, JSON.stringify(name)).toBe(false);
    }
  });

  it('drops leading and trailing whitespace, including a byte order mark', () => {
    expect(displayNameSchema.parse('\ufeffname\ufeff')).toBe('name');
  });

  it('rejects empty and over-long names', () => {
    expect(displayNameSchema.safeParse('   ').success).toBe(false);
    expect(displayNameSchema.safeParse('x'.repeat(33)).success).toBe(false);
    expect(displayNameSchema.safeParse('x'.repeat(32)).success).toBe(true);
  });
});

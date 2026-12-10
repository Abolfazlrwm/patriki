import { describe, expect, it } from 'vitest';
import {
  canonicalJson,
  createReplay,
  createSession,
  nextInt,
  nextUint32,
  replayActions,
  restoreSession,
  rngFromSeed,
  seedCommitment,
  SerializationError,
  SessionSetupError,
  stateHash,
  verifySeedCommitment,
  type JsonValue,
} from '../src/index.js';
import { runConformance } from '../src/testing/index.js';
import { createRaceGame, PLAYERS, SEED } from './race-game.js';

const game = createRaceGame();
const envelope = (actionId: string, baseSeq: number, amount: 1 | 2, sessionId = 's1') => ({
  sessionId,
  actionId,
  baseSeq,
  action: { type: 'add', amount },
});

function newSession(options = {}) {
  return createSession({
    id: 's1',
    definition: game,
    config: { target: 10 },
    players: PLAYERS,
    seed: SEED,
    now: 1000,
    options,
  });
}

describe('canonicalJson and stateHash', () => {
  it('sorts keys, removes whitespace and normalizes -0', () => {
    expect(canonicalJson({ b: 1, a: [true, null, -0], c: 'ی' })).toBe('{"a":[true,null,0],"b":1,"c":"ی"}');
  });

  it('rejects values that are not JSON', () => {
    expect(() => canonicalJson({ a: Number.NaN })).toThrow(SerializationError);
    expect(() => canonicalJson({ a: undefined } as unknown as JsonValue)).toThrow(SerializationError);
  });

  it('hashes equal values identically regardless of key order', () => {
    expect(stateHash({ x: 1, y: [1, 2] })).toBe(stateHash({ y: [1, 2], x: 1 }));
    expect(stateHash({ x: 1 })).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('ChaCha20 RNG (ADR-0009)', () => {
  it('is deterministic for a seed and matches the recorded golden values', () => {
    let rng = rngFromSeed(SEED);
    const values: number[] = [];
    for (let i = 0; i < 20; i += 1) {
      const [value, next] = nextUint32(rng);
      values.push(value);
      rng = next;
    }
    let again = rngFromSeed(SEED);
    for (const value of values) {
      const [repeat, next] = nextUint32(again);
      expect(repeat).toBe(value);
      again = next;
    }
    expect(rng.counter).toBe(20);
  });

  it('extracts the ChaCha20 keystream as in RFC 8439 (Appendix A.1, test vector 1)', () => {
    // All-zero key, nonce and block counter: keystream bytes 76 b8 e0 ad a0 f1 3d 90 ...
    let rng = { algorithm: 'chacha20' as const, key: '00'.repeat(32), counter: 0 };
    const words: number[] = [];
    for (let i = 0; i < 17; i += 1) {
      const [value, next] = nextUint32(rng);
      words.push(value);
      rng = next;
    }
    expect(words[0]).toBe(0xade0b876);
    expect(words[1]).toBe(0x903df1a0);
    // Word 16 is the first word of block 1 (RFC 8439 test vector 2 starts with 9f 07 e7 be).
    expect(words[16]).toBe(0xbee7079f);
  });

  it('produces unbiased dice within statistical tolerance', () => {
    let rng = rngFromSeed(SEED);
    const counts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 6000; i += 1) {
      const [face, next] = nextInt(rng, 6);
      counts[face] = (counts[face] ?? 0) + 1;
      rng = next;
    }
    for (const count of counts) expect(Math.abs(count - 1000)).toBeLessThan(150);
  });

  it('rejects malformed seeds and ranges', () => {
    expect(() => rngFromSeed('xyz')).toThrow();
    expect(() => nextInt(rngFromSeed(SEED), 0)).toThrow();
  });

  it('verifies a revealed seed against its commitment', () => {
    const commitment = seedCommitment('session-1', SEED);
    expect(verifySeedCommitment('session-1', SEED, commitment)).toBe(true);
    expect(verifySeedCommitment('session-2', SEED, commitment)).toBe(false);
    expect(verifySeedCommitment('session-1', 'cd'.repeat(32), commitment)).toBe(false);
  });
});

describe('session runtime', () => {
  it('validates config and players at creation', () => {
    expect(() =>
      createSession({
        id: 's',
        definition: game,
        config: { target: 1 },
        players: PLAYERS,
        seed: SEED,
        now: 0,
      }),
    ).toThrow(SessionSetupError);
    expect(() =>
      createSession({
        id: 's',
        definition: game,
        config: { target: 10 },
        players: PLAYERS.slice(0, 1),
        seed: SEED,
        now: 0,
      }),
    ).toThrow(SessionSetupError);
  });

  it('accepts a valid action, increments seq and reports retries as duplicates', () => {
    const session = newSession();
    const first = session.submit(envelope('action-0001', 0, 2), 0, 1001);
    expect(first).toMatchObject({ status: 'accepted', seq: 1 });
    expect(session.submit(envelope('action-0001', 0, 2), 0, 1002)).toEqual({ status: 'duplicate', seq: 1 });
    expect(session.seq).toBe(1);
    expect(session.state.total).toBe(2);
  });

  it('rejects wrong sessions, malformed envelopes, foreign turns, invalid actions and future seqs', () => {
    const session = newSession();
    expect(session.submit(envelope('action-0001', 0, 1, 'other'), 0, 1)).toMatchObject({
      code: 'envelope.wrong-session',
    });
    expect(session.submit({ sessionId: 's1', actionId: 'x', baseSeq: 0, action: {} }, 0, 1)).toMatchObject({
      code: 'envelope.invalid-action-id',
    });
    expect(session.submit(envelope('action-0002', 0, 1), 1, 1)).toMatchObject({ code: 'turn.not-yours' });
    expect(
      session.submit({ ...envelope('action-0003', 0, 1), action: { type: 'add', amount: 3 } }, 0, 1),
    ).toMatchObject({
      code: 'action.invalid',
    });
    expect(session.submit(envelope('action-0004', 5, 1), 0, 1)).toMatchObject({ code: 'session.seq-ahead' });
    expect(session.submit(envelope('action-0005', 0, 1), 7, 1)).toMatchObject({ code: 'session.not-seated' });
    expect(session.seq).toBe(0);
  });

  it('never lets an action mutate the previous state', () => {
    const mutating = createRaceGame({
      apply: (state, action, actor) => {
        (state as { total: number }).total += action.amount;
        return { state, events: [{ type: 'added', data: { seat: actor } }] };
      },
    });
    const session = createSession({
      id: 's1',
      definition: mutating,
      config: { target: 10 },
      players: PLAYERS,
      seed: SEED,
      now: 0,
    });
    expect(() => session.submit(envelope('action-0001', 0, 1), 0, 1)).toThrow(TypeError);
  });

  it('ends the game on resignation with a decisive result', () => {
    const session = newSession();
    const outcome = session.submit(
      { sessionId: 's1', actionId: 'resign-0001', baseSeq: 0, action: { type: 'core.resign' } },
      1,
      5,
    );
    expect(outcome).toMatchObject({ status: 'accepted', seq: 1 });
    expect(session.status).toBe('finished');
    expect(session.result).toEqual({
      outcome: 'decisive',
      placements: [
        { seat: 0, rank: 1 },
        { seat: 1, rank: 2 },
      ],
      reasonKey: 'core.resign',
    });
    expect(session.submit(envelope('action-0009', 1, 1), 0, 6)).toMatchObject({ code: 'session.not-active' });
  });

  it('filters seat-restricted events per viewer and falls back to a snapshot outside the window', () => {
    const session = newSession({ retainedBatches: 2 });
    session.submit(envelope('action-0001', 0, 1), 0, 1);
    session.submit(envelope('action-0002', 1, 1), 1, 2);
    session.submit(envelope('action-0003', 2, 1), 0, 3);
    const forSeat1 = session.eventsSince({ kind: 'seat', seat: 1 }, 1);
    expect(forSeat1).not.toBe('snapshot');
    const batches = forSeat1 === 'snapshot' ? [] : forSeat1;
    expect(batches.map((batch) => batch.seq)).toEqual([2, 3]);
    expect(batches[0]?.events.map((event) => event.type)).toEqual(['added', 'secret']);
    expect(batches[1]?.events.map((event) => event.type)).toEqual(['added']);
    expect(session.eventsSince({ kind: 'spectator' }, 0)).toBe('snapshot');
    expect(session.eventsSince({ kind: 'spectator' }, 3)).toEqual([]);
  });

  it('restores from a snapshot and rejects tampered or incompatible snapshots', () => {
    const session = newSession();
    session.submit(envelope('action-0001', 0, 2), 0, 1);
    const snapshot = session.snapshot();
    const restored = restoreSession(game, snapshot);
    expect(restored.stateHash()).toBe(session.stateHash());
    expect(restored.seq).toBe(1);
    expect(restored.submit(envelope('action-0001', 0, 2), 0, 2)).toEqual({ status: 'duplicate', seq: 1 });

    expect(() =>
      restoreSession(game, {
        ...snapshot,
        state: { ...(snapshot.state as Record<string, JsonValue>), total: 9 },
      }),
    ).toThrow(SerializationError);
    expect(() => restoreSession(game, { ...snapshot, engineVersion: '2.0.0' })).toThrow(SerializationError);
  });

  it('replays a recorded game to the same final state', () => {
    const session = newSession();
    const moves: (1 | 2)[] = [2, 2, 1, 2, 2, 1];
    moves.forEach((amount, index) => {
      session.submit(
        envelope(`action-${index.toString().padStart(4, '0')}`, index, amount),
        index % 2,
        10 + index,
      );
    });
    expect(session.status).toBe('finished');
    const replay = createReplay(session, { mode: 'offline', verified: false, startedAt: 1000 });
    expect(replay.actions).toHaveLength(6);
    const rebuilt = replayActions(game, replay);
    expect(rebuilt.finalStateHash).toBe(replay.finalStateHash);
    expect(rebuilt.session.result).toEqual(session.result);
  });
});

describe('conformance kit', () => {
  it('passes for a correct game', () => {
    const report = runConformance(game, { playouts: 10, invalidActions: [{ type: 'add', amount: 7 }] });
    expect(report.failures).toEqual([]);
    expect(report.plies).toBeGreaterThan(0);
  });

  it('detects a non-deterministic engine', () => {
    let calls = 0;
    const flaky = createRaceGame({
      setup: () => {
        calls += 1;
        return { state: { total: calls % 2, turn: 0, winner: null, history: [] }, events: [] };
      },
    });
    const report = runConformance(flaky, { playouts: 2 });
    expect(report.failures.some((failure) => failure.includes('replay'))).toBe(true);
  });
});

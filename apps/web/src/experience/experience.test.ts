import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  encodeExpression,
  isExpression,
  isStickerId,
  parseExpression,
  stickers,
  emoji,
  displayNameSchema,
} from '@patriki/protocol';
import {
  defaultAudio,
  AudioDirector,
  readAudio,
  scoreFor,
  type Score,
  type Sound,
  type SoundDevice,
} from './audio';
import { projectFeed, type FeedRow } from './Expressions';
import { StickerArt } from './StickerArt';
import { cueFor } from './MatchFeedback';
import { createSettingsStore, loadSettings } from '../settings';
import { localMilestones, readStandings } from './Standings';
import { EMPTY_STATS } from '../progress';

function rig() {
  let now = 0;
  const tracks: (Score | null)[] = [];
  const effects: Sound[] = [];
  const output: SoundDevice = {
    running: vi.fn(() => true),
    resume: vi.fn(() => Promise.resolve(true)),
    suspend: vi.fn(),
    dispose: vi.fn(),
    levels: vi.fn(),
    track: (score) => tracks.push(score),
    effect: (sound) => effects.push(sound),
  };
  const create = vi.fn(() => output);
  const director = new AudioDirector(create, () => now);
  return {
    director,
    tracks,
    effects,
    output,
    create,
    advance: () => {
      now += 200;
    },
  };
}
describe('Pavilion audio lifecycle', () => {
  it('does not initialize on navigation and coalesces concurrent unlocks; each game owns exactly one score', async () => {
    const { director, output, tracks, create } = rig();
    director.configure({ ...defaultAudio, musicEnabled: true });
    director.match('chess', 'first', false);
    expect(create).not.toHaveBeenCalled();
    expect(tracks).toEqual([]);
    await Promise.all([director.unlock(), director.unlock()]);
    expect(create).toHaveBeenCalledTimes(1);
    expect(output.resume).toHaveBeenCalledTimes(1);
    director.match('chess', 'first', false);
    director.match('connect-four', 'next', false);
    director.leave('first');
    director.match('connect-four', 'next', true);
    director.leave('next');
    expect(tracks).toEqual(['strategy', 'gravity', null, 'pavilion']);
    director.dispose();
    expect(output.dispose).toHaveBeenCalledTimes(1);
  });
  it('gates effects and tracks independently, handles per-game silence and foreground recovery', async () => {
    const { director, output, tracks, effects } = rig();
    const prefs = { ...defaultAudio, musicEnabled: true, quietGames: ['chess'] };
    director.configure(prefs);
    await director.unlock();
    director.match('chess', 'one', false);
    director.play('move');
    director.configure({ ...prefs, muted: true });
    director.play('win');
    director.home();
    expect(tracks).toEqual(['pavilion', null]);
    director.configure({ ...prefs, sfxEnabled: false });
    director.play('score');
    director.background(true);
    expect(output.suspend).toHaveBeenCalledTimes(1);
    director.background(false);
    await director.unlock();
    expect(tracks).toEqual(['pavilion', null, 'pavilion', null, 'pavilion']);
    expect(effects).toEqual(['move']);
    expect(output.levels).toHaveBeenLastCalledWith(prefs.master, prefs.music, 0);
  });
  it('does not let a late resume from before a hide/show suspend the new owner', async () => {
    const { director, output, tracks } = rig();
    let resolvePrevious!: (value: boolean) => void;
    const previous = new Promise<boolean>((resolve) => {
      resolvePrevious = resolve;
    });
    vi.mocked(output.resume).mockReturnValueOnce(previous);
    director.configure({ ...defaultAudio, musicEnabled: true });
    const pending = director.unlock();
    director.background(true);
    director.background(false);
    expect(await director.unlock()).toBe(true);
    resolvePrevious(true);
    expect(await pending).toBe(false);
    expect(output.suspend).toHaveBeenCalledTimes(1);
    expect(output.resume).toHaveBeenCalledTimes(2);
    expect(tracks).toEqual(['pavilion']);
  });
  it('recovers the right score after an OS interruption without a visibility event', async () => {
    const { director, output, tracks } = rig();
    director.configure({ ...defaultAudio, musicEnabled: true });
    director.match('ludo', 'room', false);
    await director.unlock();
    vi.mocked(output.running).mockReturnValueOnce(false);
    await director.unlock();
    await director.unlock();
    expect(output.resume).toHaveBeenCalledTimes(2);
    expect(tracks).toEqual(['dice', null, 'dice']);
  });
  it('never replays a snapshot, duplicate, gap or terminal sound twice', async () => {
    const { director, effects, advance } = rig();
    await director.unlock();
    director.committed('a', 54, 'move', null, false);
    director.committed('a', 55, 'capture', null, true);
    advance();
    director.committed('a', 55, 'capture', null, true);
    director.committed('a', 61, 'check', null, true);
    director.committed('a', 62, 'move', null, false);
    director.committed('a', 63, 'check', 'win', true);
    advance();
    director.committed('a', 63, 'check', 'win', true);
    director.committed('b', 3, 'roll', 'lose', false);
    expect(effects).toEqual(['capture', 'win']);
  });
  it('suppresses tick noise and selects capture, check, card, and dice cues from public event metadata', async () => {
    const { director, effects, advance } = rig();
    expect(cueFor('tick', {})).toBeNull();
    expect(cueFor('piece.moved', { capture: true })).toBe('capture');
    expect(cueFor('piece.moved', { check: true })).toBe('check');
    expect(cueFor('stock.drawn', {})).toBe('deal');
    expect(cueFor('die.rolled', {})).toBe('roll');
    expect(scoreFor('backgammon')).toBe('dice');
    await director.unlock();
    for (let i = 0; i < 40; i++) director.play('impact');
    advance();
    director.play('impact');
    expect(effects).toEqual(['impact', 'impact']);
  });
  it('stays playable when audio is missing or denied, including suspension during an unlock', async () => {
    const none = new AudioDirector(() => null);
    expect(await none.unlock()).toBe(false);
    const unsupported = new AudioDirector(() => {
      throw new Error('disabled');
    });
    expect(await unsupported.unlock()).toBe(false);
    const { director, tracks } = rig();
    director.configure({ ...defaultAudio, musicEnabled: true });
    const pending = director.unlock();
    director.background(true);
    expect(await pending).toBe(false);
    expect(tracks).toEqual([]);
  });
  it('keeps legacy locale, theme, mute preferences and disabled decorative motion through an actual store reload', async () => {
    const data = new Map<string, string>([
      ['settings.v1', JSON.stringify({ locale: 'fa', theme: 'dark', digits: 'latin' })],
    ]);
    const storage = {
      get: (k: string) => Promise.resolve(data.get(k) ?? null),
      set: (k: string, v: string) => {
        data.set(k, v);
        return Promise.resolve();
      },
      remove: (k: string) => {
        data.delete(k);
        return Promise.resolve();
      },
    };
    const old = await loadSettings(storage, ['en']);
    expect(old).toMatchObject({
      theme: 'dark',
      locale: 'fa',
      digits: 'latin',
      decorativeMotion: true,
      audio: { musicEnabled: false },
    });
    const store = createSettingsStore(old, storage);
    store.getState().update({
      decorativeMotion: false,
      audio: { ...defaultAudio, muted: true, master: 0.37, quietGames: ['chess'] },
    });
    expect(await loadSettings(storage, [])).toMatchObject({
      decorativeMotion: false,
      audio: { muted: true, master: 0.37, quietGames: ['chess'] },
    });
    expect(
      readAudio({ master: 8, music: -1, sfx: NaN, quietGames: ['chess', 'chess', false, '#'] }),
    ).toMatchObject({ master: 1, music: 0, sfx: defaultAudio.sfx, quietGames: ['chess'] });
  });
});

describe('Expressions on the existing authorized text channel', () => {
  it('round trips each local id and renders distinct self-contained sticker bodies with readable labels', () => {
    const renders = new Set<string>();
    for (const id of Object.keys(stickers)) {
      const ref = `s.${id}`;
      if (!isExpression(ref) || !Object.hasOwn(stickers, id)) throw new Error('Unknown sticker');
      expect(parseExpression(encodeExpression(ref))).toEqual({ id: ref, target: null });
      const key = id;
      if (!isStickerId(key)) throw new Error('No art');
      const svg = renderToStaticMarkup(createElement(StickerArt, { id: key, label: 'ناری' }));
      expect(svg).toContain('aria-label="ناری"');
      expect(svg).not.toMatch(/<script|<image|href=|<foreignObject/i);
      renders.add(svg.replace(/data-sticker="[^"]+"/g, ''));
    }
    expect(renders.size).toBeGreaterThanOrEqual(24);
    expect(renders.size).toBe(Object.keys(stickers).length);
    expect(displayNameSchema.safeParse(`نیلوفر ${emoji.leaf}`).success).toBe(true);
  });
  it('keeps remote URLs, unsupported commands, identifiers and oversized markers as literal text', () => {
    for (const text of [
      '[patriki:1:s.unknown]',
      '[patriki:1:https://example.invalid/a.svg]',
      '[patriki:1:s.hello:bad]',
      '[patriki:1:e.heart] tail',
      '<img src="a">',
      'a'.repeat(481),
    ])
      expect(parseExpression(text)).toBeNull();
    expect(() => encodeExpression('s.hello', 'no-such-reference')).toThrow();
    expect(isExpression('__proto__')).toBe(false);
  });
  it('deduplicates an actor’s linked reaction and cannot import a target from a different page', () => {
    const original = '00000000-0000-4000-b000-000000000001';
    const missing = '00000000-0000-4000-b000-000000000002';
    const row = (id: string, body: string, actor: string): FeedRow => ({
      id,
      body,
      actor,
      mine: false,
      name: 'Player',
      at: '2026-01-01T00:00:00Z',
    });
    const reaction = encodeExpression('e.heart', original);
    const projected = projectFeed([
      row(original, 'سلام', 'A'),
      row('r1', reaction, 'B'),
      row('r2', reaction, 'B'),
      row('r3', reaction, 'C'),
      row('r4', encodeExpression('s.hello', missing), 'B'),
    ]);
    expect(projected.reactions.get(original)?.get('e.heart')?.size).toBe(2);
    expect(projected.conversation.map((item) => item.id)).toEqual([original, 'r4']);
  });
});

describe('Progress surfaces', () => {
  it('counts distinct played titles and device wins independently, without empty records', () => {
    const stats = {
      chess: { ...EMPTY_STATS, played: 4, won: 2 },
      go: { ...EMPTY_STATS, played: 1, won: 1 },
      nim: EMPTY_STATS,
    };
    expect(localMilestones(stats).map(({ name, value }) => [name, value])).toEqual([
      ['first', 5],
      ['explore', 2],
      ['wins', 3],
    ]);
  });
  it('presents the server order and rejects malformed or unrelated rating tables', () => {
    const first = { rank: 1, displayName: 'نیلوفر', rating: 1600, rd: 180, gamesPlayed: 6 };
    const rows = [first, { ...first, displayName: 'Ali', rank: 2, rating: 1602 }];
    const response = { pool: 'connect-four', entries: rows };
    expect(readStandings(response)).toEqual(rows);
    expect(readStandings({ ...response, pool: 'other' })).toBeNull();
    expect(readStandings({ ...response, entries: [first, { ...first, rd: NaN }] })).toBeNull();
    expect(readStandings({ ...response, entries: Array.from({ length: 51 }, () => first) })).toBeNull();
  });
});

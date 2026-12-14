import { describe, expect, it } from 'vitest';
import { initialLocale, parseSettings } from './settings';
import { defaultAudio } from './experience/audio';
import { parseRoute } from './router';

describe('settings', () => {
  const fallback = {
    locale: 'fa',
    theme: 'system',
    digits: 'native',
    decorativeMotion: true,
    audio: defaultAudio,
  } as const;

  it('defaults to Persian unless the browser prefers only other languages', () => {
    expect(initialLocale(['fa-IR', 'en-US'])).toBe('fa');
    expect(initialLocale(['en-US'])).toBe('en');
    expect(initialLocale([])).toBe('fa');
  });

  it('ignores corrupted or unknown stored values', () => {
    expect(parseSettings('{not json', fallback)).toEqual(fallback);
    expect(parseSettings(JSON.stringify({ locale: 'de', theme: 'neon', digits: 'latin' }), fallback)).toEqual(
      {
        ...fallback,
        digits: 'latin',
      },
    );
  });
});

describe('routing', () => {
  it('parses hash routes', () => {
    expect(parseRoute('#/play/connect-four')).toEqual({ name: 'play', gameId: 'connect-four' });
    expect(parseRoute('#/settings')).toEqual({ name: 'settings' });
    expect(parseRoute('#/unknown/../')).toEqual({ name: 'home' });
    expect(parseRoute('')).toEqual({ name: 'home' });
  });
});

import { describe, expect, it } from 'vitest';
import en from '../src/resources/en.json' with { type: 'json' };
import fa from '../src/resources/fa.json' with { type: 'json' };
import {
  createI18n,
  directionOf,
  formatDate,
  formatNumber,
  normalizePersian,
  toAsciiDigits,
  toPersianDigits,
} from '../src/index.js';

describe('i18n', () => {
  it('has the same keys in both locales', () => {
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });

  it('formats ICU messages with Persian digits in Persian', async () => {
    const i18n = await createI18n('fa');
    expect(i18n.t('game.player.numbered', { number: 2 })).toBe('بازیکن ۲');
    await i18n.changeLanguage('en');
    expect(i18n.t('game.player.numbered', { number: 2 })).toBe('Player 2');
  });

  it('merges game messages', async () => {
    const i18n = await createI18n('en', [
      { en: { 'demo.key': 'Demo {n}' }, fa: { 'demo.key': 'نمونه {n}' } },
    ]);
    expect(i18n.t('demo.key', { n: 1 })).toBe('Demo 1');
  });

  it('knows the writing direction', () => {
    expect(directionOf('fa')).toBe('rtl');
    expect(directionOf('en')).toBe('ltr');
  });

  it('formats numbers and Solar Hijri dates', () => {
    expect(formatNumber(1405, 'fa')).toBe('۱٬۴۰۵');
    expect(formatNumber(1405, 'fa', 'latin')).toBe('1,405');
    expect(formatDate(new Date(Date.UTC(2026, 11, 10, 12)), 'fa')).toBe('۱۹ آذر ۱۴۰۵');
    expect(formatDate(new Date(Date.UTC(2026, 11, 10, 12)), 'en')).toBe('December 10, 2026');
  });
});

describe('Persian normalization', () => {
  it('maps Arabic yeh and kaf to Persian forms and folds digits and diacritics', () => {
    expect(normalizePersian('كتابي ۱۲۳ ٤٥')).toBe('کتابی 123 45');
    expect(normalizePersian('مَدرِسه')).toBe('مدرسه');
    expect(normalizePersian('نامـــه')).toBe('نامه');
  });

  it('tidies zero-width non-joiners', () => {
    expect(normalizePersian('می\u200c\u200cروم')).toBe('می\u200cروم');
    expect(normalizePersian('کتاب \u200cها')).toBe('کتاب ها');
  });

  it('converts digits both ways', () => {
    expect(toPersianDigits('Q-05 2026')).toBe('Q-۰۵ ۲۰۲۶');
    expect(toAsciiDigits('۱۹ آذر ۱۴۰۵')).toBe('19 آذر 1405');
  });
});

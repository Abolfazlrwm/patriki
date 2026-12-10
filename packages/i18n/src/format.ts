import type { Locale } from './locales.js';

export type DigitStyle = 'native' | 'latin';

/** BCP 47 tag for Intl: Persian uses Persian digits unless the user prefers Latin digits. */
export function intlLocale(locale: Locale, digits: DigitStyle = 'native'): string {
  if (locale === 'fa') return digits === 'latin' ? 'fa-IR-u-nu-latn' : 'fa-IR';
  return 'en-US';
}

export function formatNumber(value: number, locale: Locale, digits: DigitStyle = 'native'): string {
  return new Intl.NumberFormat(intlLocale(locale, digits)).format(value);
}

/** Dates use the Solar Hijri calendar in Persian and the Gregorian calendar in English. */
export function formatDate(date: Date, locale: Locale, digits: DigitStyle = 'native'): string {
  const tag =
    locale === 'fa'
      ? `${intlLocale(locale, digits)}${digits === 'latin' ? '-ca-persian' : '-u-ca-persian'}`
      : 'en-US';
  return new Intl.DateTimeFormat(tag, { year: 'numeric', month: 'long', day: 'numeric' }).format(date);
}

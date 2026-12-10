/**
 * Persian text utilities (UI_GUIDELINES.md §7, GAME_CATALOG.md): normalization for search,
 * usernames and word games, and digit conversion. Display strings are never normalized in place.
 */
const ARABIC_YEH = /[\u064A\u0649]/g; // ي ى
const ARABIC_KAF = /\u0643/g; // ك
const TATWEEL = /\u0640/g; // ـ
const DIACRITICS = /[\u064B-\u065F\u0670]/g;
const ZWNJ = '\u200C';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export interface NormalizeOptions {
  /** Remove short vowels and other diacritics (default true). */
  readonly stripDiacritics?: boolean;
  /** Convert Persian and Arabic-Indic digits to ASCII (default true). */
  readonly asciiDigits?: boolean;
}

/** Canonical form for comparison: Persian ی/ک, no tatweel, tidy ZWNJ, optional digit and diacritic folding. */
export function normalizePersian(text: string, options: NormalizeOptions = {}): string {
  let result = text.normalize('NFC').replace(ARABIC_YEH, 'ی').replace(ARABIC_KAF, 'ک').replace(TATWEEL, '');
  if (options.stripDiacritics ?? true) result = result.replace(DIACRITICS, '');
  if (options.asciiDigits ?? true) result = toAsciiDigits(result);
  // A ZWNJ next to whitespace or another ZWNJ has no effect; collapse it.
  result = result
    .replace(new RegExp(`${ZWNJ}+`, 'g'), ZWNJ)
    .replace(new RegExp(`\\s${ZWNJ}|${ZWNJ}\\s`, 'g'), ' ');
  return result.replace(/\s+/g, ' ').trim();
}

export function toAsciiDigits(text: string): string {
  return text.replace(/[۰-۹٠-٩]/g, (digit) => {
    const persian = PERSIAN_DIGITS.indexOf(digit);
    return String(persian >= 0 ? persian : ARABIC_INDIC_DIGITS.indexOf(digit));
  });
}

export function toPersianDigits(text: string): string {
  return text.replace(/[0-9]/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

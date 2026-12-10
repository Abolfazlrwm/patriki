import type { Locale } from '@patriki/game-sdk';
import en from './en.json' with { type: 'json' };
import fa from './fa.json' with { type: 'json' };

/** rock-paper-scissors UI strings (ICU message format). Keys are identical in both locales (checked in CI). */
export const messages: Readonly<Record<Locale, Readonly<Record<string, string>>>> = { en, fa };

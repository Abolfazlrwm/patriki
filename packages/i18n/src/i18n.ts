import i18next, { type i18n as I18nInstance } from 'i18next';
import ICU from 'i18next-icu';
import en from './resources/en.json' with { type: 'json' };
import fa from './resources/fa.json' with { type: 'json' };
import { DEFAULT_LOCALE, type Locale } from './locales.js';

export type Messages = Readonly<Record<string, string>>;

export const appMessages: Readonly<Record<Locale, Messages>> = { en, fa };

/**
 * Creates an isolated i18next instance with ICU message format. Game packages contribute their own
 * messages (for example `@patriki/game-connect-four/i18n`), merged into the same namespace.
 */
export async function createI18n(
  locale: Locale = DEFAULT_LOCALE,
  extra: readonly Readonly<Record<Locale, Messages>>[] = [],
): Promise<I18nInstance> {
  const instance = i18next.createInstance();
  const resources = Object.fromEntries(
    (['en', 'fa'] as const).map((code) => [
      code,
      {
        translation: Object.assign({}, appMessages[code], ...extra.map((bundle) => bundle[code])) as Messages,
      },
    ]),
  );
  await instance.use(ICU).init({
    lng: locale,
    fallbackLng: 'en',
    resources,
    interpolation: { escapeValue: false },
    returnNull: false,
  });
  return instance;
}

import { DEFAULT_LOCALE, isLocale, type DigitStyle, type Locale } from '@patriki/i18n';
import type { KeyValueStore } from '@patriki/platform';
import { create } from 'zustand';

export type ThemePreference = 'light' | 'dark' | 'system';

export interface Settings {
  readonly locale: Locale;
  readonly theme: ThemePreference;
  readonly digits: DigitStyle;
}

interface SettingsStore extends Settings {
  readonly update: (patch: Partial<Settings>) => void;
}

const STORAGE_KEY = 'settings.v1';

/** Persian unless the browser prefers another language and the user has not chosen yet. */
export function initialLocale(languages: readonly string[]): Locale {
  if (languages.length === 0 || languages.some((language) => language.toLowerCase().startsWith('fa')))
    return DEFAULT_LOCALE;
  return 'en';
}

export function parseSettings(raw: string | null, fallback: Settings): Settings {
  if (!raw) return fallback;
  try {
    const value = JSON.parse(raw) as Partial<Record<keyof Settings, unknown>>;
    return {
      locale: isLocale(value.locale) ? value.locale : fallback.locale,
      theme:
        value.theme === 'light' || value.theme === 'dark' || value.theme === 'system'
          ? value.theme
          : fallback.theme,
      digits: value.digits === 'latin' || value.digits === 'native' ? value.digits : fallback.digits,
    };
  } catch {
    return fallback;
  }
}

export function createSettingsStore(initial: Settings, storage: KeyValueStore) {
  return create<SettingsStore>((set, get) => ({
    ...initial,
    update: (patch) => {
      set(patch);
      const { locale, theme, digits } = get();
      void storage.set(STORAGE_KEY, JSON.stringify({ locale, theme, digits }));
    },
  }));
}

export async function loadSettings(storage: KeyValueStore, languages: readonly string[]): Promise<Settings> {
  const fallback: Settings = { locale: initialLocale(languages), theme: 'system', digits: 'native' };
  return parseSettings(await storage.get(STORAGE_KEY), fallback);
}

export type SettingsHook = ReturnType<typeof createSettingsStore>;

import { toAsciiDigits } from '@patriki/i18n';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { SettingsHook } from './settings';

/** Translation function handed to screens and game renderers. */
export type Translate = (key: string, params?: Readonly<Record<string, string | number>>) => string;

/** Translation with the user's digit preference applied (Persian or Latin digits in Persian). */
export function useT(useSettings: SettingsHook): Translate {
  const { t } = useTranslation();
  const digits = useSettings((settings) => settings.digits);
  const locale = useSettings((settings) => settings.locale);
  return useCallback<Translate>(
    (key, params) => {
      const text = t(key, params ?? {});
      return locale === 'fa' && digits === 'latin' && !key.startsWith('settings.digits')
        ? toAsciiDigits(text)
        : text;
    },
    [t, digits, locale],
  );
}

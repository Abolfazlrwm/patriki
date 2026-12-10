import { Button, Card, SegmentedControl } from '@patriki/ui';
import { directionOf } from '@patriki/i18n';
import type { Translate } from '../translate';
import type { ProgressHook } from '../progress';
import type { SettingsHook, ThemePreference } from '../settings';

export function SettingsScreen({
  t,
  useSettings,
  useProgress,
}: {
  readonly t: Translate;
  readonly useSettings: SettingsHook;
  readonly useProgress: ProgressHook;
}) {
  const { locale, theme, digits, update } = useSettings();
  const played = useProgress((store) =>
    Object.values(store.stats).reduce((sum, stats) => sum + stats.played, 0),
  );
  const clearProgress = useProgress((store) => store.clear);
  const direction = directionOf(locale);
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold">{t('settings.title')}</h1>
      <Card className="space-y-6">
        <div className="space-y-2">
          <h2 className="font-bold">{t('settings.language')}</h2>
          <SegmentedControl
            name="language"
            label={t('settings.language')}
            direction={direction}
            value={locale}
            onChange={(value) => update({ locale: value })}
            options={[
              { value: 'fa', label: t('language.fa') },
              { value: 'en', label: t('language.en') },
            ]}
          />
        </div>
        <div className="space-y-2">
          <h2 className="font-bold">{t('settings.theme')}</h2>
          <SegmentedControl<ThemePreference>
            name="theme"
            label={t('settings.theme')}
            direction={direction}
            value={theme}
            onChange={(value) => update({ theme: value })}
            options={[
              { value: 'system', label: t('settings.theme.system') },
              { value: 'light', label: t('settings.theme.light') },
              { value: 'dark', label: t('settings.theme.dark') },
            ]}
          />
        </div>
        <div className="space-y-2">
          <h2 className="font-bold">{t('settings.digits')}</h2>
          <SegmentedControl
            name="digits"
            label={t('settings.digits')}
            direction={direction}
            value={digits}
            onChange={(value) => update({ digits: value })}
            options={[
              { value: 'native', label: t('settings.digits.native') },
              { value: 'latin', label: t('settings.digits.latin') },
            ]}
          />
        </div>
      </Card>
      <Card className="space-y-3" data-testid="settings-progress">
        <h2 className="font-bold">{t('settings.progress')}</h2>
        <p className="text-muted-foreground">{t('settings.progress.summary', { count: played })}</p>
        <Button
          variant="secondary"
          disabled={played === 0}
          onClick={clearProgress}
          data-testid="settings-clear-progress"
        >
          {t('settings.progress.clear')}
        </Button>
      </Card>
    </div>
  );
}

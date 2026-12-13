import { useState } from 'react';
import { Milestones } from '../experience/Standings';
import { audio, type AudioPrefs } from '../experience/audio';
import { gameModules } from '../games/registry.generated';
import { Button, Card, Medallion, SegmentedControl } from '@patriki/ui';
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
  const { locale, theme, digits, update, audio: prefs, decorativeMotion } = useSettings();
  const [quietGame, setQuietGame] = useState('connect-four');
  const [unavailable, setUnavailable] = useState(false);
  function changeAudio(patch: Partial<AudioPrefs>) {
    const next = { ...prefs, ...patch };
    update({ audio: next });
    audio.configure(next);
    if (!next.muted && (next.musicEnabled || next.sfxEnabled))
      void audio.unlock().then((ok) => setUnavailable(!ok));
  }
  const played = useProgress((store) =>
    Object.values(store.stats).reduce((sum, stats) => sum + stats.played, 0),
  );
  const clearProgress = useProgress((store) => store.clear);
  const stats = useProgress((state) => state.stats);
  const finish = useSettings((state) => state.finish ?? 'classic');
  const direction = directionOf(locale);
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold">{t('settings.title')}</h1>
      <Card className="settings-preferences">
        <div className="space-y-2">
          <h2 className="font-bold">{t('pavilion.skin')}</h2>
          <SegmentedControl
            name="table-finish"
            label={t('pavilion.skin')}
            value={finish}
            direction={direction}
            options={(['classic', 'ocean', 'wood'] as const).map((value) => ({
              value,
              label: t(`pavilion.skin.${value}`),
            }))}
            onChange={(value) => update({ finish: value })}
          />
          <p className="text-sm text-muted-foreground">{t('pavilion.skinHelp')}</p>
        </div>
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
      <Card className="sound-studio space-y-4" data-testid="audio-settings" aria-labelledby="sound-title">
        <div className="flex items-center gap-3">
          <Medallion kind="moon" />
          <div>
            <div className="eyebrow text-muted-foreground">{t('pavilion.series')}</div>
            <h2 id="sound-title" className="text-2xl font-extrabold">
              {t('sound.title')}
            </h2>
          </div>
        </div>
        <p className="text-muted-foreground">{t('sound.intro')}</p>
        <div className="sound-switches">
          {(['musicEnabled', 'sfxEnabled', 'muted'] as const).map((key) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={prefs[key]}
                onChange={(event) => changeAudio({ [key]: event.target.checked })}
              />
              {t(`sound.${key}`)}
            </label>
          ))}
        </div>
        <div className="sound-faders">
          {(['master', 'music', 'sfx'] as const).map((key) => (
            <label key={key}>
              <span>
                {t(`sound.${key}`)}{' '}
                <bdi>{new Intl.NumberFormat(locale, { style: 'percent' }).format(prefs[key])}</bdi>
              </span>
              <input
                aria-label={t(`sound.${key}`)}
                type="range"
                min="0"
                max="100"
                value={Math.round(prefs[key] * 100)}
                onChange={(event) => changeAudio({ [key]: Number(event.target.value) / 100 })}
              />
            </label>
          ))}
        </div>
        <div>
          <h3 className="font-bold">{t('sound.mode')}</h3>
          <SegmentedControl
            name="gameMusic"
            label={t('sound.mode')}
            direction={direction}
            value={prefs.gameMusic}
            options={(['arranged', 'theme', 'quiet'] as const).map((value) => ({
              value,
              label: t(`sound.${value}`),
            }))}
            onChange={(gameMusic) => changeAudio({ gameMusic })}
          />
        </div>
        <div className="sound-switches">
          <label>
            {t('sound.pickGame')}{' '}
            <select
              value={quietGame}
              onChange={(e) => setQuietGame(e.target.value)}
              aria-label={t('sound.pickGame')}
            >
              {gameModules.map((m) => (
                <option key={m.metadata.id} value={m.metadata.id}>
                  {t(m.metadata.nameKey)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={prefs.quietGames.includes(quietGame)}
              onChange={(e) =>
                changeAudio({
                  quietGames: e.target.checked
                    ? [...prefs.quietGames, quietGame]
                    : prefs.quietGames.filter((id) => id !== quietGame),
                })
              }
            />
            {t('sound.quietGame')}
          </label>
        </div>
        <Button
          variant="secondary"
          disabled={prefs.muted || !prefs.sfxEnabled || !prefs.master || !prefs.sfx}
          onClick={() =>
            void audio.unlock().then((ok) => {
              setUnavailable(!ok);
              if (ok) audio.play('win');
            })
          }
        >
          {t('sound.preview')}
        </Button>
        {unavailable && <p role="status">{t('sound.unavailable')}</p>}
      </Card>
      <Card className="space-y-2">
        <h2 className="text-xl font-bold">{t('motion.title')}</h2>
        <label className="sound-check">
          <input
            type="checkbox"
            checked={decorativeMotion}
            onChange={(e) => update({ decorativeMotion: e.target.checked })}
          />
          {t('motion.enabled')}
        </label>
        <p className="text-sm text-muted-foreground">{t('motion.help')}</p>
      </Card>
      <Card className="space-y-3" data-testid="settings-progress">
        <h2 className="font-bold">{t('settings.progress')}</h2>
        <p className="text-muted-foreground">{t('settings.progress.summary', { count: played })}</p>
        <Milestones stats={stats} t={t} />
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

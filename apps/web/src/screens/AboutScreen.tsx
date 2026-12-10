import type { PlatformServices } from '@patriki/platform';
import { Card } from '@patriki/ui';
import type { Translate } from '../translate';

/** Diagnostic data is deliberately allowlisted. No free-form errors, URLs, identity or device IDs. */
export function AboutScreen({
  t,
  platform,
  locale,
  online,
}: {
  readonly t: Translate;
  readonly platform: PlatformServices;
  readonly locale: string;
  readonly online: boolean;
}) {
  const { shell, appVersion } = platform.device;
  const summary = `patriki ${appVersion} | ${shell} | ${locale} | ${online ? 'network-present' : 'offline'}`;
  return (
    <section className="mx-auto max-w-xl space-y-4">
      <h1 className="text-3xl font-extrabold">{t('about.title')}</h1>
      <Card className="space-y-4">
        <h2 className="text-xl font-bold">
          {t('app.name')} <bdi dir="ltr">{appVersion}</bdi>
        </h2>
        <p>{t('about.modes')}</p>
        <p>{t(online ? 'about.network' : 'status.offline')}</p>
        <p>{t('about.support')}</p>
        <label className="block space-y-1">
          <span>{t('about.diagnostics')}</span>
          <input
            readOnly
            dir="ltr"
            value={summary}
            onFocus={(event) => event.currentTarget.select()}
            className="block w-full rounded-ui border border-input bg-surface px-3 py-2"
          />
        </label>
      </Card>
    </section>
  );
}

import { useState, type FormEvent } from 'react';
import { Button, Card } from '@patriki/ui';
import type { Translate } from '../translate';

/** No default host, network probe, account transfer or automatic reconnect to a different origin. */
export function ServerPicker({
  t,
  gameId,
  open,
}: {
  t: Translate;
  gameId: string | null;
  open: (origin: string, game: string | null) => Promise<void>;
}) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const origin = new FormData(e.currentTarget).get('origin');
    if (typeof origin !== 'string') return;
    setBusy(true);
    try {
      await open(origin.trim(), gameId);
      setMessage('server.opened');
    } catch (error) {
      setMessage(error === 'online.already-open' ? 'server.already' : 'server.invalid');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">{t('server.title')}</h1>
      <p>{t('server.note')}</p>
      <form className="space-y-3" onSubmit={(e) => void submit(e)}>
        <label className="block">
          {t('server.origin')}
          <input
            dir="ltr"
            name="origin"
            type="url"
            required
            maxLength={512}
            autoComplete="off"
            spellCheck={false}
            className="block min-h-11 w-full rounded-ui border border-input bg-surface px-3"
          />
        </label>
        <Button disabled={busy} type="submit">
          {t('server.connect')}
        </Button>
      </form>
      <p role="status">{message && t(message)}</p>
    </Card>
  );
}

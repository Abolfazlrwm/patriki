import { useState, type FormEvent } from 'react';
import { Button } from '@patriki/ui';
import { apiRequest } from '../online/api';
import type { Translate } from '../translate';

// Each export page is owner-scoped. Do not retain exported data in browser storage or telemetry.
const sections = [
  'profile',
  'devices',
  'matches',
  'contacts',
  'blocks',
  'notifications',
  'messages',
  'rooms',
  'ratings',
  'rating-history',
  'audit',
] as const;

export function AccountDataPanel({
  token,
  t,
  onDeleted,
}: {
  token: string;
  t: Translate;
  onDeleted: () => void;
}) {
  const [section, setSection] = useState<string>('profile');
  const [content, setContent] = useState<string | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function fetchPage(after?: string) {
    setBusy(true);
    setMessage('');
    try {
      const query = new URLSearchParams({ section });
      if (after) query.set('after', after);
      const response = await apiRequest<{ items: unknown[]; next: string | null }>(
        `/users/me/export?${query}`,
        { token },
      );
      if (!response.body) {
        setContent(null);
        setNext(null);
        setMessage('account.unavailable');
        return;
      }
      setContent(JSON.stringify(response.body.items, null, 2));
      setNext(response.body.next);
    } catch {
      setMessage('online.error.unreachable');
    } finally {
      setBusy(false);
    }
  }

  async function erase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const password = fields.get('password');
    if (typeof password !== 'string' || !fields.has('confirm')) return;
    form.reset();
    setBusy(true);
    setMessage('');
    try {
      const result = await apiRequest('/auth/account/delete', { token, body: { password, confirm: true } });
      if (result.status === 204) onDeleted();
      else
        setMessage(
          result.status === 409
            ? 'data.leave'
            : result.status === 401
              ? 'account.invalid'
              : 'account.unavailable',
        );
    } catch {
      setMessage('online.error.unreachable');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 rounded-ui border border-border p-4">
      <h2 className="text-xl font-bold">{t('data.title')}</h2>
      <label className="block">
        {t('data.section')}{' '}
        <select
          disabled={busy}
          value={section}
          onChange={(event) => {
            setSection(event.target.value);
            setContent(null);
            setNext(null);
          }}
        >
          {sections.map((key) => (
            <option key={key} value={key}>
              {t(`data.section.${key}`)}
            </option>
          ))}
        </select>
      </label>
      <Button disabled={busy} onClick={() => void fetchPage()}>
        {t('data.export')}
      </Button>
      {content !== null && (
        <label className="block">
          {t('data.json')}
          <textarea dir="ltr" rows={8} className="block w-full" readOnly value={content} />
        </label>
      )}
      {next && (
        <Button disabled={busy} onClick={() => void fetchPage(next)}>
          {t('rooms.next')}
        </Button>
      )}
      <form onSubmit={(event) => void erase(event)} className="space-y-2">
        <h3 className="font-bold">{t('data.delete')}</h3>
        <p>{t('data.warning')}</p>
        <label className="block">
          {t('account.password')}{' '}
          <input name="password" type="password" autoComplete="current-password" required maxLength={512} />
        </label>
        <label className="block">
          <input type="checkbox" name="confirm" required /> {t('data.confirm')}
        </label>
        <Button disabled={busy} type="submit">
          {t('data.delete')}
        </Button>
      </form>
      {message && <p role="alert">{t(message)}</p>}
    </section>
  );
}

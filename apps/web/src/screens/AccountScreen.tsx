import type { AccountBridge } from '@patriki/platform';
import { useEffect, useState, type FormEvent } from 'react';
import type { Translate } from '../translate';

import { AccountDataPanel } from './AccountDataPanel';
import { SocialPanel } from './SocialPanel';
import { apiRequest } from '../online/api';

type FormMode = 'login' | 'register' | 'forgot' | 'reset' | 'verify' | 'resend';
const routes = {
  login: 'login',
  register: 'register',
  forgot: 'password/forgot',
  reset: 'password/reset',
  verify: 'email/verify',
  resend: 'email/request',
} as const;
type Operation = FormMode | 'resume' | 'logout' | 'revokeAll';
const sessionRoutes = {
  resume: 'session/refresh',
  logout: 'session/logout',
  revokeAll: 'session/revoke-all',
} as const;
const labels: Record<string, string> = {
  'auth.invalid': 'account.invalid',
  'auth.mail-unavailable': 'account.mailUnavailable',
  'auth.password-policy': 'account.policy',
  'request.invalid': 'account.input',
  'rate-limited': 'account.limited',
  'auth.busy': 'account.busy',
};
const button = 'min-h-11 rounded-ui border border-input bg-surface px-4 py-2 font-semibold';
const input = 'mt-1 w-full rounded-ui border border-input bg-surface px-3 py-2 text-foreground';

export function AccountScreen({
  t,
  bridge,
}: {
  readonly t: Translate;
  readonly bridge?: AccountBridge | undefined;
}) {
  const [mode, setMode] = useState<FormMode>('login');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  // Access is volatile; refresh is an opaque, HttpOnly cookie. Nothing goes in settings/storage.
  const [access, setAccess] = useState<string | null>(null);
  const [showData, setShowData] = useState(false);
  const [social, setSocial] = useState(false);
  useEffect(() => {
    if (!access || bridge) return;
    const beat = () => {
      if (document.visibilityState === 'visible')
        void apiRequest('/social/heartbeat', { token: access, body: {} }).catch(() => undefined);
    };
    beat();
    const timer = window.setInterval(beat, 30_000);
    return () => window.clearInterval(timer);
  }, [access, bridge]);
  async function request(op: Operation, body?: Record<string, string>) {
    setBusy(true);
    setMessage('');
    const route = op === 'resume' || op === 'logout' || op === 'revokeAll' ? sessionRoutes[op] : routes[op];
    try {
      const send = () =>
        bridge
          ? bridge.request(op, body, access)
          : fetch(`/api/auth/${route}`, {
              method: 'POST',
              credentials: 'same-origin',
              cache: 'no-store',
              redirect: 'error',
              headers: {
                'x-patriki-client': 'web',
                ...(body ? { 'content-type': 'application/json' } : {}),
                ...(op === 'revokeAll' && access ? { authorization: `Bearer ${access}` } : {}),
              },
              ...(body ? { body: JSON.stringify(body) } : {}),
            });
      // Cooperating tabs must not rotate the same single-use cookie concurrently.
      const response = navigator.locks
        ? await navigator.locks.request('patriki-auth-session', send)
        : await send();
      const json: unknown =
        response.status !== 204 && response.headers.get('content-type')?.includes('application/json')
          ? await response.json()
          : null;
      if (!response.ok) {
        const code =
          json && typeof json === 'object' && 'error' in json && typeof json.error === 'string'
            ? json.error
            : '';
        if (bridge && (op === 'logout' || op === 'revokeAll')) {
          setAccess(null);
          setMessage('account.logoutUnconfirmed');
          return;
        }
        if (response.status === 401) setAccess(null);
        setMessage(labels[code] ?? 'account.unavailable');
        return;
      }
      if (op === 'resume' || op === 'login') {
        if (!json || typeof json !== 'object' || !('token' in json) || typeof json.token !== 'string')
          throw new Error();
        setAccess(json.token);
        setMessage('account.signedIn');
      } else {
        // Do not mistake a static host's HTML fallback for a successful API response.
        const expected = op === 'register' || op === 'forgot' || op === 'resend' ? 202 : 204;
        if (response.status !== expected) throw new Error();
        setMessage(`account.done.${op}`);
        if (op === 'logout' || op === 'revokeAll' || op === 'reset') setAccess(null);
        if (op === 'register' || op === 'reset' || op === 'verify') setMode('login');
        if (op === 'resend') setMode('verify');
        if (op === 'forgot') setMode('reset');
      }
    } catch {
      if (bridge && (op === 'logout' || op === 'revokeAll')) {
        setAccess(null);
        setMessage('account.logoutUnconfirmed');
      } else setMessage('account.unavailable');
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields: Record<string, string> = {};
    for (const [key, value] of new FormData(form)) if (typeof value === 'string') fields[key] = value;
    void request(mode, fields);
    // Remove secrets promptly, including on failed requests.
    for (const name of ['password', 'code']) {
      const control = form.elements.namedItem(name);
      if (control instanceof HTMLInputElement) control.value = '';
    }
  }
  return (
    <section className={`pavilion-account mx-auto space-y-4 ${access ? 'max-w-4xl' : 'max-w-xl'}`}>
      <div className="shelf-heading" data-shelf="party">
        <div>
          <div className="eyebrow">{t('pavilion.profile')}</div>
          <h1 className="text-3xl font-extrabold">{t('account.title')}</h1>
        </div>
      </div>
      <p>{t('account.note')}</p>
      {access ? (
        <div className="flex flex-wrap gap-2">
          {(['resume', 'logout', 'revokeAll'] as const).map((op) => (
            <button
              key={op}
              type="button"
              className={button}
              disabled={busy}
              onClick={() => void request(op)}
            >
              {t(`account.${op}`)}
            </button>
          ))}
          {!bridge && (
            <button className={button} aria-expanded={social} onClick={() => setSocial(!social)}>
              {t('social.title')}
            </button>
          )}
          {!bridge && (
            <button className={button} aria-expanded={showData} onClick={() => setShowData(!showData)}>
              {t('data.title')}
            </button>
          )}
          {!bridge && showData && (
            <AccountDataPanel
              token={access}
              t={t}
              onDeleted={() => {
                setShowData(false);
                setAccess(null);
                setMessage('data.deleted');
              }}
            />
          )}
          {!bridge && social && <SocialPanel key={access} token={access} t={t} />}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(routes) as FormMode[]).map((choice) => (
              <button
                type="button"
                key={choice}
                className={button}
                disabled={busy}
                aria-pressed={mode === choice}
                onClick={() => {
                  setMode(choice);
                  setMessage('');
                }}
              >
                {t(`account.${choice}`)}
              </button>
            ))}
          </div>
          <form
            key={mode}
            onSubmit={submit}
            className="space-y-3 rounded-ui border border-border bg-surface p-4"
          >
            <h2 className="text-xl font-bold">{t(`account.${mode}`)}</h2>
            {mode !== 'reset' && mode !== 'verify' && (
              <label className="block">
                {t('account.email')}
                <input
                  dir="ltr"
                  required
                  className={input}
                  type="email"
                  name="email"
                  autoComplete="email"
                  maxLength={254}
                />
              </label>
            )}
            {mode === 'register' && (
              <label className="block">
                {t('account.displayName')}
                <input
                  dir="auto"
                  required
                  className={input}
                  name="displayName"
                  autoComplete="nickname"
                  maxLength={32}
                />
              </label>
            )}
            {(mode === 'reset' || mode === 'verify') && (
              <label className="block">
                {t(mode === 'verify' ? 'account.verificationCode' : 'account.code')}
                <input
                  dir="ltr"
                  required
                  className={input}
                  name="code"
                  autoComplete="one-time-code"
                  maxLength={43}
                />
              </label>
            )}
            {mode !== 'forgot' && mode !== 'resend' && (
              <label className="block">
                {t('account.password')}
                <input
                  dir="auto"
                  required
                  className={input}
                  type="password"
                  name="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  maxLength={512}
                />
              </label>
            )}
            <button
              type="submit"
              className="min-h-11 rounded-ui bg-primary px-4 font-semibold text-primary-foreground"
              disabled={busy}
            >
              {t('account.submit')}
            </button>
          </form>
          <button type="button" className={button} disabled={busy} onClick={() => void request('resume')}>
            {t('account.resume')}
          </button>
        </>
      )}
      <p role="status" aria-live="polite">
        {busy ? t('account.wait') : message ? t(message) : ''}
      </p>
    </section>
  );
}

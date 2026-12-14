import { Medallion } from '@patriki/ui';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { gameModules } from '../games/registry.generated';
import { apiRequest } from '../online/api';
import type { Translate } from '../translate';
import { ChatPanel } from './ChatPanel';

type Person = { userId: string; username: string | null; displayName: string; avatar: string };
type Profile = Person & { bio: string; favorites: string[]; sharePresence: boolean; discoverable: boolean };
type State = 'incoming' | 'outgoing' | 'friends';
type Action = 'request' | 'accept' | 'reject' | 'cancel' | 'remove' | 'block' | 'unblock';
type Dashboard = {
  profile: Profile;
  recent: { sessionId: string; outcome: string; session: { gameId: string; endedAt: string } }[];
};
type Contacts = { friends: { profile: Person; state: State }[]; blocks: Person[] };
type Notice = { id: string; kind: string; readAt: string | null };
const actions: Record<State, readonly Action[]> = {
  incoming: ['accept', 'reject', 'block'],
  outgoing: ['cancel', 'block'],
  friends: ['remove', 'block'],
};
const field = 'block w-full rounded-ui border border-input bg-surface px-3 py-2';
const button = 'min-h-11 rounded-ui border border-input px-3 py-2 font-semibold';
const icon: Record<string, string> = { sun: '☀', moon: '☾', star: '☆', leaf: '❧' };
const name = (p: Person) => (
  <bdi>
    <Medallion kind={p.avatar} /> {p.displayName}
    {p.username && <> · @{p.username}</>}
  </bdi>
);

export function SocialPanel({ token, t }: { readonly token: string; readonly t: Translate }) {
  const [data, setData] = useState<{ dashboard: Dashboard; contacts: Contacts; notices: Notice[] } | null>(
    null,
  );
  const [found, setFound] = useState<(Person & { bio: string; presence: string | null }) | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((v) => v + 1), []);
  useEffect(() => {
    let current = true;
    Promise.all([
      apiRequest<Dashboard>('/social/me', { token }),
      apiRequest<Contacts>('/social/friends', { token }),
      apiRequest<Notice[]>('/social/notifications', { token }),
    ]).then(
      ([d, c, n]) => {
        if (!current) return;
        if (d.body && c.body && n.body) setData({ dashboard: d.body, contacts: c.body, notices: n.body });
        else {
          setData(null);
          setMessage('account.unavailable');
        }
      },
      () => {
        if (current) {
          setMessage('online.error.unreachable');
          setData(null);
        }
      },
    );
    return () => {
      current = false;
    };
  }, [token, revision]);
  async function run(task: () => Promise<void>) {
    setBusy(true);
    setMessage(null);
    try {
      await task();
    } catch {
      setMessage('online.error.unreachable');
    } finally {
      setBusy(false);
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      username: form.get('username'),
      displayName: form.get('displayName'),
      bio: form.get('bio'),
      avatar: form.get('avatar'),
      discoverable: form.has('discoverable'),
      sharePresence: form.has('sharePresence'),
      favorites: form.getAll('favorites'),
    };
    await run(async () => {
      const result = await apiRequest('/social/me', { token, body });
      if (result.status === 200) {
        setMessage('social.saved');
        reload();
      } else
        setMessage(
          result.status === 409
            ? 'social.taken'
            : result.status === 400
              ? 'account.input'
              : 'account.unavailable',
        );
    });
  }
  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const handle = new FormData(event.currentTarget).get('handle');
    setFound(null);
    if (typeof handle !== 'string') return;
    await run(async () => {
      const result = await apiRequest<Person & { bio: string; presence: string | null }>(
        `/social/profiles/${encodeURIComponent(handle)}`,
        { token },
      );
      if (result.body) setFound(result.body);
      else setMessage(result.status === 404 ? 'social.missing' : 'account.unavailable');
    });
  }
  const act = (peer: string, action: Action) =>
    run(async () => {
      const result = await apiRequest('/social/friends', { token, body: { peer, action } });
      if (result.status === 204) {
        setFound(null);
        reload();
      } else setMessage(result.status === 404 ? 'social.missing' : 'account.input');
    });
  const control = (p: Person, action: Action) => (
    <button
      key={action}
      type="button"
      disabled={busy}
      className={button}
      onClick={() => void act(p.userId, action)}
    >
      {t(`social.action.${action}`)}
    </button>
  );
  const profile = data?.dashboard.profile;
  return (
    <section className="pavilion-social space-y-4 p-4" aria-label={t('social.title')}>
      {profile && (
        <div className="game-dossier" data-shelf="party">
          <Medallion kind={profile.avatar} />
          <div>
            <div className="eyebrow">{t('pavilion.profile')}</div>
            <strong>{profile.displayName}</strong>
          </div>
        </div>
      )}
      {message && <p aria-live="polite">{t(message)}</p>}
      <button type="button" className={button} disabled={busy} onClick={reload}>
        {t('social.retry')}
      </button>
      {!data || !profile ? (
        <p>{t(message ? 'account.unavailable' : 'status.loading')}</p>
      ) : (
        <>
          <form className="space-y-2 rounded-ui border border-border p-4" onSubmit={(e) => void save(e)}>
            <label>
              {t('social.username')}
              <input
                className={field}
                name="username"
                dir="ltr"
                required
                pattern="[a-zA-Z][a-zA-Z0-9_]{2,23}"
                defaultValue={profile.username ?? ''}
              />
            </label>
            <label>
              {t('account.displayName')}
              <input
                className={field}
                name="displayName"
                dir="auto"
                maxLength={32}
                required
                defaultValue={profile.displayName}
              />
            </label>
            <label>
              {t('social.bio')}
              <textarea className={field} dir="auto" name="bio" maxLength={160} defaultValue={profile.bio} />
            </label>
            <label>
              {t('social.avatar')}
              <select className={field} name="avatar" defaultValue={profile.avatar}>
                {Object.keys(icon).map((key) => (
                  <option key={key} value={key}>
                    {icon[key]} {t(`social.avatar.${key}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('social.favorites')}
              <select className={field} multiple name="favorites" defaultValue={profile.favorites}>
                {gameModules.map((g) => (
                  <option key={g.metadata.id} value={g.metadata.id}>
                    {t(g.metadata.nameKey)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <input type="checkbox" name="discoverable" defaultChecked={profile.discoverable} />{' '}
              {t('social.discoverable')}
            </label>
            <label className="block">
              <input type="checkbox" name="sharePresence" defaultChecked={profile.sharePresence} />{' '}
              {t('social.sharePresence')}
            </label>
            <button className={button} disabled={busy}>
              {t('social.save')}
            </button>
          </form>
          <form className="flex flex-wrap gap-2" onSubmit={(e) => void lookup(e)}>
            <label>
              {t('social.username')}
              <input className={field} name="handle" dir="ltr" required maxLength={24} />
            </label>
            <button className={button} disabled={busy}>
              {t('social.find')}
            </button>
          </form>
          {found && (
            <article>
              {name(found)} <p dir="auto">{found.bio}</p>
              {found.presence && <p>{t(`social.presence.${found.presence}`)}</p>}
              {found.userId !== profile.userId && (
                <>
                  {control(found, 'request')} {control(found, 'block')}
                </>
              )}
            </article>
          )}
          <h2>{t('social.friends')}</h2>
          {!data.contacts.friends.length && <p>{t('social.none')}</p>}
          <ul>
            {data.contacts.friends.map((f) => (
              <li key={f.profile.userId} className="flex flex-wrap items-center gap-2">
                {name(f.profile)} {t(`social.state.${f.state}`)}{' '}
                {actions[f.state].map((a) => control(f.profile, a))}
              </li>
            ))}
          </ul>
          <ChatPanel token={token} me={profile.userId} t={t} />
          {data.contacts.blocks.length > 0 && (
            <>
              <h2>{t('social.blocked')}</h2>
              <ul>
                {data.contacts.blocks.map((p) => (
                  <li key={p.userId}>
                    {name(p)} {control(p, 'unblock')}
                  </li>
                ))}
              </ul>
            </>
          )}
          <h2>{t('social.notifications')}</h2>
          {!data.notices.length && <p>{t('social.none')}</p>}
          <ul>
            {data.notices.map((n) => (
              <li key={n.id}>
                {t(`social.notice.${n.kind}`)}{' '}
                {!n.readAt && (
                  <button
                    className={button}
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        const answer = await apiRequest(`/social/notifications/${n.id}/read`, {
                          method: 'POST',
                          token,
                        });
                        if (answer.status === 204) reload();
                        else setMessage('account.unavailable');
                      })
                    }
                  >
                    {t('social.markRead')}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <h2>{t('social.recent')}</h2>
          {!data.dashboard.recent.length && <p>{t('social.none')}</p>}
          <ul>
            {data.dashboard.recent.map((m) => (
              <li key={m.sessionId}>
                {t(`${m.session.gameId}.name`)} · {t(`social.${m.outcome}`)} ·{' '}
                {new Intl.DateTimeFormat(document.documentElement.lang).format(new Date(m.session.endedAt))}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { apiRequest } from '../online/api';
import type { Translate } from '../translate';

type Person = { userId: string; username: string | null; displayName: string; avatar: string };
type Conversation = {
  profile: Person;
  unread: number;
  last: { body: string; mine: boolean; at: string };
};
type ChatMessage = { id: string; senderId: string; body: string; createdAt: string; readAt: string | null };
type Contact = { profile: Person; state: 'incoming' | 'outgoing' | 'friends' };

const field = 'block w-full rounded-ui border border-input bg-surface px-3 py-2';
const button = 'min-h-11 rounded-ui border border-input px-3 py-2 font-semibold';
const icon: Record<string, string> = { sun: '☀', moon: '☾', star: '☆', leaf: '❧' };
const time = new Intl.DateTimeFormat(document.documentElement.lang, { hour: '2-digit', minute: '2-digit' });
const clock = (at: string) => time.format(new Date(at));
const preview = (body: string) => (body.length > 40 ? `${body.slice(0, 40)}…` : body);

/**
 * Private chat with accepted friends over the account API. The conversation list and the open
 * thread refresh on a short interval; the server keeps every message for the 30-day window.
 */
export function ChatPanel({
  token,
  me,
  t,
}: {
  readonly token: string;
  /** The signed-in account id, so the thread can tell own messages from the peer's. */
  readonly me: string;
  readonly t: Translate;
}) {
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [friends, setFriends] = useState<Contact[] | null>(null);
  const [peer, setPeer] = useState<Person | null>(null);
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [threadRevision, setThreadRevision] = useState(0);
  const listRef = useRef<HTMLUListElement | null>(null);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  const reloadThread = useCallback(() => setThreadRevision((value) => value + 1), []);

  useEffect(() => {
    let current = true;
    const load = async () => {
      if (document.visibilityState !== 'visible') return;
      const [mine, contacts] = await Promise.all([
        apiRequest<Conversation[]>('/chat/conversations', { token }),
        apiRequest<{ friends: Contact[] }>('/social/friends', { token }),
      ]);
      if (!current) return;
      if (mine.body && contacts.body) {
        setConversations(mine.body);
        setFriends(contacts.body.friends.filter((f) => f.state === 'friends'));
        if (mine.status === 200) setNotice(null);
      } else if (mine.status === 401 || contacts.status === 401) setNotice('online.error.signIn');
    };
    void load();
    const timer = window.setInterval(() => void load(), 8000);
    return () => {
      current = false;
      window.clearInterval(timer);
    };
  }, [token, revision]);

  useEffect(() => {
    if (!peer) return;
    let current = true;
    const load = async () => {
      if (document.visibilityState !== 'visible') return;
      const result = await apiRequest<ChatMessage[]>(`/chat/direct/${peer.userId}`, { token });
      if (!current) return;
      if (result.status === 404) {
        setNotice('social.missing');
        setPeer(null);
        return;
      }
      if (result.body) {
        setMessages(result.body);
        setNotice(null);
        if (result.body.some((m) => m.senderId !== me && !m.readAt))
          void apiRequest(`/chat/direct/${peer.userId}/read`, { method: 'POST', token });
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 4000);
    return () => {
      current = false;
      window.clearInterval(timer);
    };
  }, [peer, token, me, threadRevision]);

  // Keep the newest message in view as the thread grows (the API returns newest first).
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!peer) return;
    const value = new FormData(form).get('body');
    const body = typeof value === 'string' ? value.trim() : '';
    if (!body) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await apiRequest<{ id: string }>('/chat/direct', {
        token,
        body: { peer: peer.userId, body },
      });
      if (result.status === 201) {
        form.reset();
        reload();
        reloadThread();
      } else
        setNotice(
          result.status === 429
            ? 'chat.rateLimited'
            : result.status === 400
              ? 'account.input'
              : result.status === 404
                ? 'social.missing'
                : 'chat.sendFailed',
        );
    } catch {
      setNotice('online.error.unreachable');
    } finally {
      setBusy(false);
    }
  }

  const conversed = new Set((conversations ?? []).map((c) => c.profile.userId));
  const quiet = (friends ?? []).filter((f) => !conversed.has(f.profile.userId));
  return (
    <section className="space-y-3 rounded-ui border border-border p-4" aria-label={t('chat.title')}>
      <h2 className="text-xl font-bold">{t('chat.title')}</h2>
      {notice && <p aria-live="polite">{t(notice)}</p>}
      {!peer ? (
        !conversations || !friends ? (
          <p>{t('status.loading')}</p>
        ) : (
          <>
            <ul className="space-y-2">
              {conversations.map((c) => (
                <li key={c.profile.userId} className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className={`${button} flex-1 text-start`}
                    onClick={() => setPeer(c.profile)}
                  >
                    <bdi>
                      {icon[c.profile.avatar] ?? ''} {c.profile.displayName}
                      {c.profile.username && <> · @{c.profile.username}</>}
                    </bdi>{' '}
                    <span className="text-muted-foreground" dir="auto">
                      {c.last.mine ? '› ' : '‹ '}
                      {preview(c.last.body)}
                    </span>
                  </button>
                  {c.unread > 0 && (
                    <output
                      aria-label={t('chat.unread', { count: c.unread })}
                      className="rounded-full bg-primary px-2 py-0.5 font-bold text-surface"
                    >
                      {c.unread}
                    </output>
                  )}
                </li>
              ))}
            </ul>
            {conversations.length === 0 && quiet.length === 0 && <p>{t('chat.start')}</p>}
            {quiet.length > 0 && (
              <>
                <h3 className="font-semibold">{t('chat.start')}</h3>
                <ul className="flex flex-wrap gap-2">
                  {quiet.map((f) => (
                    <li key={f.profile.userId}>
                      <button type="button" className={button} onClick={() => setPeer(f.profile)}>
                        <bdi>
                          {icon[f.profile.avatar] ?? ''} {f.profile.displayName}
                        </bdi>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )
      ) : (
        <>
          <div className="flex items-center gap-3">
            <button type="button" className={button} onClick={() => setPeer(null)}>
              {t('chat.back')}
            </button>
            <bdi className="font-bold">
              {icon[peer.avatar] ?? ''} {peer.displayName}
              {peer.username && <> · @{peer.username}</>}
            </bdi>
          </div>
          <ul ref={listRef} className="max-h-72 space-y-1 overflow-y-auto" aria-live="polite">
            {[...(messages ?? [])].reverse().map((m) => (
              <li key={m.id} className={m.senderId === me ? 'text-primary' : ''}>
                <bdi>{m.senderId === me ? t('chat.me') : peer.displayName}</bdi>{' '}
                <span className="text-xs text-muted-foreground">{clock(m.createdAt)}</span>
                <p dir="auto">{m.body}</p>
              </li>
            ))}
          </ul>
          <form className="flex gap-2" onSubmit={(e) => void send(e)}>
            <input
              className={field}
              name="body"
              dir="auto"
              maxLength={480}
              required
              placeholder={t('chat.placeholder')}
            />
            <button className={button} disabled={busy}>
              {t('chat.send')}
            </button>
          </form>
        </>
      )}
    </section>
  );
}

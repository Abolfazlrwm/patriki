import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { apiRequest } from '../online/api';
import type { Translate } from '../translate';

type Person = { userId: string; username: string | null; displayName: string; avatar: string };
type RoomMessage = { id: string; body: string; createdAt: string; sender: { profile: Person | null } };

const field = 'block w-full rounded-ui border border-input bg-surface px-3 py-2';
const button = 'min-h-11 rounded-ui border border-input px-3 py-2 font-semibold';
const time = new Intl.DateTimeFormat(document.documentElement.lang, { hour: '2-digit', minute: '2-digit' });
const clock = (at: string) => time.format(new Date(at));

/**
 * Lobby chat for one room: every current member can read the history and write. The server
 * accepts messages only from members and stops them once the room is closed.
 */
export function RoomChat({
  token,
  roomId,
  t,
}: {
  readonly token: string;
  readonly roomId: string;
  readonly t: Translate;
}) {
  const [messages, setMessages] = useState<RoomMessage[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const listRef = useRef<HTMLUListElement | null>(null);
  const reload = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    let current = true;
    const load = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const result = await apiRequest<RoomMessage[]>(`/chat/room/${roomId}`, { token });
        if (!current) return;
        if (result.body) {
          setMessages(result.body);
          setNotice(null);
        } else if (result.status === 403) setNotice('chat.denied');
        else if (result.status !== 404) setNotice('online.error.unreachable');
      } catch {
        if (current) setNotice('online.error.unreachable');
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 3000);
    return () => {
      current = false;
      window.clearInterval(timer);
    };
  }, [token, roomId, revision]);

  // Keep the newest message in view (the API returns newest first).
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const value = new FormData(form).get('body');
    const body = typeof value === 'string' ? value.trim() : '';
    if (!body) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await apiRequest(`/chat/room/${roomId}`, { token, body: { body } });
      if (result.status === 201) {
        form.reset();
        reload();
      } else
        setNotice(
          result.status === 429
            ? 'chat.rateLimited'
            : result.status === 400
              ? 'account.input'
              : result.status === 403 || result.status === 404
                ? 'chat.denied'
                : 'chat.sendFailed',
        );
    } catch {
      setNotice('online.error.unreachable');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="space-y-2 rounded-ui border border-border p-4"
      aria-label={t('chat.room')}
      data-testid="room-chat"
    >
      <h3 className="font-semibold">{t('chat.room')}</h3>
      {notice && <p aria-live="polite">{t(notice)}</p>}
      <ul ref={listRef} className="max-h-48 space-y-1 overflow-y-auto" aria-live="polite">
        {[...(messages ?? [])].reverse().map((m) => (
          <li key={m.id}>
            <bdi>{m.sender.profile?.displayName ?? '?'}</bdi>{' '}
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
          aria-label={t('chat.room')}
        />
        <button className={button} disabled={busy}>
          {t('chat.send')}
        </button>
      </form>
    </section>
  );
}

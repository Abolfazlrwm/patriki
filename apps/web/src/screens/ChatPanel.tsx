import { audio } from '../experience/audio';
import { parseExpression } from '@patriki/protocol';
import { ExpressComposer, MessageFeed, expressionPreview } from '../experience/Expressions';
import { Medallion } from '@patriki/ui';
import { useCallback, useEffect, useState } from 'react';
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

const button = 'min-h-11 rounded-ui border border-input bg-surface px-3 py-2 font-semibold';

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
  const selectPeer = (person: Person | null) => {
    setMessages(null);
    setNotice(null);
    setPeer(person);
  };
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
    const refresh = () => {
      void load().catch(() => {
        if (current) setNotice('online.error.unreachable');
      });
    };
    refresh();
    const timer = window.setInterval(refresh, 8000);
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
          void apiRequest(`/chat/direct/${peer.userId}/read`, { method: 'POST', token }).catch(
            () => undefined,
          );
      }
    };
    const refresh = () => {
      void load().catch(() => {
        if (current) setNotice('online.error.unreachable');
      });
    };
    refresh();
    const timer = window.setInterval(refresh, 4000);
    return () => {
      current = false;
      window.clearInterval(timer);
    };
  }, [peer, token, me, threadRevision]);

  async function send(body: string): Promise<boolean> {
    if (!peer || busy) return false;
    setBusy(true);
    setNotice(null);
    try {
      const result = await apiRequest<{ id: string }>('/chat/direct', {
        token,
        body: { peer: peer.userId, body },
      });
      if (result.status === 201) {
        if (parseExpression(body)) audio.play('sticker');
        reload();
        reloadThread();
        return true;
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
    return false;
  }

  const conversed = new Set((conversations ?? []).map((c) => c.profile.userId));
  const quiet = (friends ?? []).filter((f) => !conversed.has(f.profile.userId));
  return (
    <section className="pavilion-chat space-y-3 p-4" aria-label={t('chat.title')}>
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
                    onClick={() => selectPeer(c.profile)}
                  >
                    <bdi>
                      <Medallion kind={c.profile.avatar} /> {c.profile.displayName}
                      {c.profile.username && <> · @{c.profile.username}</>}
                    </bdi>{' '}
                    <span className="text-muted-foreground" dir="auto">
                      {c.last.mine ? '› ' : '‹ '}
                      {expressionPreview(c.last.body, t)}
                    </span>
                  </button>
                  {c.unread > 0 && (
                    <span
                      aria-label={t('chat.unread', { count: c.unread })}
                      className="rounded-full bg-primary px-2 py-0.5 font-bold text-surface"
                    >
                      {c.unread}
                    </span>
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
                      <button type="button" className={button} onClick={() => selectPeer(f.profile)}>
                        <bdi>
                          <Medallion kind={f.profile.avatar} /> {f.profile.displayName}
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
            <button type="button" className={button} onClick={() => selectPeer(null)}>
              {t('chat.back')}
            </button>
            <bdi className="font-bold">
              <Medallion kind={peer.avatar} /> {peer.displayName}
              {peer.username && <> · @{peer.username}</>}
            </bdi>
          </div>
          <MessageFeed
            key={peer.userId}
            t={t}
            busy={busy}
            send={send}
            rows={[...(messages ?? [])].reverse().map((m) => ({
              id: m.id,
              body: m.body,
              mine: m.senderId === me,
              name: m.senderId === me ? t('chat.me') : peer.displayName,
              actor: m.senderId,
              at: m.createdAt,
            }))}
          />
          <ExpressComposer
            key={`compose-${peer.userId}`}
            t={t}
            busy={busy}
            send={send}
            label={t('expr.compose')}
          />
        </>
      )}
    </section>
  );
}

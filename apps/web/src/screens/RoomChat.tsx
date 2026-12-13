import { audio } from '../experience/audio';
import { ExpressComposer, MessageFeed, QuickBar } from '../experience/Expressions';
import { encodeExpression, parseExpression } from '@patriki/protocol';
import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../online/api';
import type { Translate } from '../translate';

type Person = { userId: string; username: string | null; displayName: string; avatar: string };
type RoomMessage = { id: string; body: string; createdAt: string; sender: { profile: Person | null } };

/**
 * Lobby chat for one room: every current member can read the history and write. The server
 * accepts messages only from members and stops them once the room is closed.
 */
export function RoomChat({
  token,
  roomId,
  t,
  me,
  inMatch = false,
  closed = false,
}: {
  readonly me?: string | undefined;
  readonly inMatch?: boolean;
  readonly closed?: boolean;
  readonly token: string;
  readonly roomId: string;
  readonly t: Translate;
}) {
  const [messages, setMessages] = useState<RoomMessage[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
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

  async function send(body: string): Promise<boolean> {
    if (busy || closed) return false;
    setBusy(true);
    setNotice(null);
    try {
      const result = await apiRequest(`/chat/room/${roomId}`, { token, body: { body } });
      if (result.status === 201) {
        if (parseExpression(body)) audio.play('sticker');
        reload();
        return true;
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
    return false;
  }

  return (
    <section className="pavilion-chat space-y-2 p-4" aria-label={t('chat.room')} data-testid="room-chat">
      <h3 className="font-semibold">{t('chat.room')}</h3>
      {notice && <p aria-live="polite">{t(notice)}</p>}
      {inMatch && !closed && (
        <QuickBar t={t} scope="toRoom" disabled={busy} send={(id) => void send(encodeExpression(id))} />
      )}
      {messages?.length === 0 && !closed && <p className="pavilion-empty">{t('pavilion.emptyChat')}</p>}
      {closed && <p className="text-sm text-muted-foreground">{t('pavilion.readOnly')}</p>}
      <MessageFeed
        t={t}
        send={send}
        busy={busy || closed}
        rows={[...(messages ?? [])].reverse().map((m) => ({
          id: m.id,
          body: m.body,
          mine: !!me && m.sender.profile?.userId === me,
          name: m.sender.profile?.displayName ?? '—',
          actor: m.sender.profile?.userId ?? null,
          at: m.createdAt,
        }))}
      />
      {!closed && <ExpressComposer t={t} send={send} busy={busy} label={t('chat.room')} />}
    </section>
  );
}

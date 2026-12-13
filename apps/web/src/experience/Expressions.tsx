import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  emoji,
  stickers,
  encodeExpression,
  parseExpression,
  isEmojiId,
  isStickerId,
  type ExpressionId,
} from '@patriki/protocol';
import type { Translate } from '../translate';
import { Button } from '@patriki/ui';
import { audio } from './audio';

const Art = lazy(async () => ({ default: (await import('./StickerArt')).StickerArt }));
const stickerKeys = Object.keys(stickers).filter(isStickerId);
const emojiKeys = Object.keys(emoji).filter(isEmojiId);
const quick: readonly ExpressionId[] = ['s.good-game', 'e.clap', 's.nice-move', 'e.heart'];
type Pick = (value: ExpressionId) => void;
export function ExpressionArt({ id, t, size = 68 }: { id: ExpressionId; t: Translate; size?: number }) {
  const label = t(`expr.${id}`),
    key = id.slice(2);
  if (id.startsWith('s.') && isStickerId(key))
    return (
      <Suspense fallback={<span className="sticker-fallback">{label}</span>}>
        <Art id={key} label={label} size={size} />
      </Suspense>
    );
  if (!isEmojiId(key)) return null;
  // The caption, not a particular OS emoji font, carries the meaning at every size.
  return (
    <span className="curated-emoji" role="img" aria-label={label}>
      <span aria-hidden="true">{emoji[key]}</span>
      <small aria-hidden="true">{label}</small>
    </span>
  );
}
export function ExpressionPicker({
  t,
  onPick,
  onClose,
  initial = 'stickers',
}: {
  t: Translate;
  onPick: Pick;
  onClose: () => void;
  initial?: 'emoji' | 'stickers';
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [tab, setTab] = useState(initial);
  const [group, setGroup] = useState('all');
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    return () => {
      dialog.close();
      origin?.focus({ preventScroll: true });
    };
  }, []);
  function choose(id: ExpressionId) {
    onPick(id);
    onClose();
  }
  return (
    <dialog
      ref={ref}
      className="expression-picker"
      aria-labelledby={title}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="picker-body">
        <div className="picker-heading">
          <div>
            <div className="eyebrow">{t('expr.collection')}</div>
            <h2 id={title}>{t('expr.title')}</h2>
          </div>
          <button type="button" className="picker-close" onClick={onClose} aria-label={t('expr.close')}>
            ×
          </button>
        </div>
        <div role="group" aria-label={t('expr.title')} className="picker-tabs">
          {(['emoji', 'stickers'] as const).map((choice) => (
            <button key={choice} type="button" aria-pressed={tab === choice} onClick={() => setTab(choice)}>
              {t(`expr.${choice}`)}
            </button>
          ))}
        </div>
        {tab === 'stickers' && (
          <div className="picker-filters">
            {['all', 'feelings', 'greetings', 'play', 'celebrate'].map((id) => (
              <button key={id} type="button" aria-pressed={group === id} onClick={() => setGroup(id)}>
                {t(`expr.${id}`)}
              </button>
            ))}
          </div>
        )}
        <div className="expression-grid">
          {tab === 'stickers'
            ? stickerKeys
                .filter((id) => group === 'all' || stickers[id] === group)
                .map((id) => (
                  <button
                    type="button"
                    key={id}
                    onClick={() => choose(`s.${id}`)}
                    aria-label={t(`expr.s.${id}`)}
                  >
                    <ExpressionArt t={t} id={`s.${id}`} size={70} />
                    <small>{t(`expr.s.${id}`)}</small>
                  </button>
                ))
            : emojiKeys.map((id) => (
                <button
                  type="button"
                  key={id}
                  aria-label={t(`expr.e.${id}`)}
                  onClick={() => choose(`e.${id}`)}
                >
                  <ExpressionArt t={t} id={`e.${id}`} />
                </button>
              ))}
        </div>
      </div>
    </dialog>
  );
}
/** A route transition may establish its own containing block. Keep transient reactions
 * in the viewport, even when the room is taller than the WebView or the page scrolls. */
export function ReactionFlash({
  id,
  t,
  from,
}: {
  id: ExpressionId;
  t: Translate;
  from?: string | undefined;
}) {
  return createPortal(
    <span
      className="reaction-flash"
      aria-live="polite"
      data-testid={from === undefined ? undefined : 'lan-reaction'}
    >
      {from && <bdi>{from}</bdi>}
      <ExpressionArt id={id} t={t} />
    </span>,
    document.body,
  );
}
export function QuickBar({
  t,
  send,
  scope = 'local',
  disabled = false,
}: {
  t: Translate;
  send?: (id: ExpressionId) => void;
  scope?: 'local' | 'toRoom';
  disabled?: boolean;
}) {
  const quickDialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [flash, setFlash] = useState<{ id: ExpressionId; serial: number } | null>(null);
  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(null), 2200);
    return () => window.clearTimeout(timer);
  }, [flash]);
  useEffect(() => {
    const dialog = quickDialog.current;
    if (!open || !dialog) return;
    const origin = trigger.current;
    dialog.showModal();
    return () => {
      dialog.close();
      origin?.focus({ preventScroll: true });
    };
  }, [open]);
  function choose(id: ExpressionId) {
    if (disabled) return;
    if (send) send(id);
    else {
      audio.play('sticker');
      setFlash((previous) => ({ id, serial: (previous?.serial ?? 0) + 1 }));
    }
    setOpen(false);
  }
  return (
    <div className="quick-bar">
      <button
        type="button"
        ref={trigger}
        aria-haspopup="dialog"
        aria-expanded={open || sheet}
        disabled={disabled}
        className="reaction-toggle"
        onClick={() => setOpen(true)}
      >
        <span aria-hidden="true">✦</span> {t('expr.quick')}
      </button>
      {open && (
        <dialog
          ref={quickDialog}
          className="quick-panel"
          aria-label={t('expr.quick')}
          onCancel={() => setOpen(false)}
          onKeyDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            if (event.target === quickDialog.current) setOpen(false);
          }}
        >
          <div className="quick-body">
            <div className="picker-heading">
              <div>
                <strong>{t('expr.quick')}</strong>
                <p className="text-sm text-muted-foreground">{t(`expr.${scope}`)}</p>
              </div>
              <button
                type="button"
                className="picker-close"
                aria-label={t('expr.close')}
                onClick={() => setOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="quick-choices">
              {quick.map((id) => (
                <button key={id} type="button" aria-label={t(`expr.${id}`)} onClick={() => choose(id)}>
                  <ExpressionArt t={t} id={id} size={42} />
                  {id.startsWith('s.') && <small>{t(`expr.${id}`)}</small>}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="w-full"
              onClick={() => {
                setOpen(false);
                setSheet(true);
              }}
            >
              {t('expr.stickers')}
            </button>
          </div>
        </dialog>
      )}
      {sheet && (
        <ExpressionPicker
          t={t}
          onPick={choose}
          onClose={() => {
            setSheet(false);
            trigger.current?.focus({ preventScroll: true });
          }}
        />
      )}
      {flash && <ReactionFlash key={flash.serial} id={flash.id} t={t} />}
    </div>
  );
}

export type SendText = (text: string) => Promise<boolean>;
export function ExpressComposer({
  t,
  send,
  busy,
  label,
}: {
  t: Translate;
  send: SendText;
  busy: boolean;
  label: string;
}) {
  const [draft, setDraft] = useState('');
  const [picker, setPicker] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function submit() {
    const sent = draft.trim();
    if (!sent || busy) return;
    if (await send(sent)) setDraft((current) => (current.trim() === sent ? '' : current));
  }
  function choose(id: ExpressionId) {
    const key = id.slice(2);
    if (id.startsWith('e.') && isEmojiId(key)) {
      const start = input.current?.selectionStart ?? draft.length,
        end = input.current?.selectionEnd ?? start;
      const next = draft.slice(0, start) + emoji[key] + draft.slice(end);
      if (next.length <= 480) {
        setDraft(next);
        requestAnimationFrame(() => {
          input.current?.focus();
          input.current?.setSelectionRange(start + emoji[key].length, start + emoji[key].length);
        });
      }
    } else if (!busy) void send(encodeExpression(id));
  }
  return (
    <form
      className="chat-composer"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <button
        type="button"
        className="reaction-toggle"
        aria-label={t('expr.pick')}
        title={t('expr.pick')}
        disabled={busy}
        onClick={() => setPicker(true)}
      >
        <span aria-hidden="true">✦</span>
      </button>
      <input
        ref={input}
        name="body"
        dir="auto"
        aria-label={label}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        maxLength={480}
        required
        placeholder={t('chat.placeholder')}
      />
      <Button type="submit" disabled={busy || !draft.trim()}>
        {t('chat.send')}
      </Button>
      {picker && <ExpressionPicker t={t} initial="emoji" onPick={choose} onClose={() => setPicker(false)} />}
    </form>
  );
}
export interface FeedRow {
  id: string;
  body: string;
  name: string;
  mine: boolean;
  at: string;
  actor: string | null;
}
export function projectFeed(rows: readonly FeedRow[]) {
  // A reaction may reference an original message from this page only. Reaction chains
  // must not make content disappear or trigger additional network lookups.
  const allowed = new Set(rows.filter((row) => !parseExpression(row.body)?.target).map((row) => row.id));
  const reactions = new Map<string, Map<ExpressionId, Set<string>>>();
  const conversation: FeedRow[] = [];
  for (const row of rows) {
    const record = parseExpression(row.body);
    if (record?.target && allowed.has(record.target) && record.target !== row.id) {
      const group = reactions.get(record.target) ?? new Map<ExpressionId, Set<string>>();
      const people = group.get(record.id) ?? new Set<string>();
      people.add(row.actor ?? row.id);
      group.set(record.id, people);
      reactions.set(record.target, group);
    } else conversation.push(row);
  }
  return { conversation, reactions };
}
export function MessageFeed({
  t,
  rows,
  send,
  busy,
}: {
  t: Translate;
  rows: readonly FeedRow[];
  send: SendText;
  busy: boolean;
}) {
  const [target, setTarget] = useState<string | null>(null);
  const feed = useRef<HTMLUListElement>(null);
  const newest = rows.at(-1)?.id;
  const lastSeen = useRef<string | null>(null);
  const incoming = rows.at(-1);
  useEffect(() => {
    if (!newest) return;
    if (lastSeen.current && lastSeen.current !== newest && !incoming?.mine && !document.hidden) {
      audio.play(incoming && parseExpression(incoming.body) ? 'sticker' : 'notice');
    }
    if (lastSeen.current !== newest) feed.current?.scrollTo({ top: feed.current.scrollHeight });
    lastSeen.current = newest;
  }, [newest, incoming]);
  const { conversation, reactions } = projectFeed(rows);
  const date = new Intl.DateTimeFormat(document.documentElement.lang, { hour: '2-digit', minute: '2-digit' });
  return (
    <>
      <ul ref={feed} className="message-feed" aria-live="polite" aria-relevant="additions">
        {conversation.map((row) => {
          const record = parseExpression(row.body);
          const plainEmoji = emojiKeys.find((key) => emoji[key] === row.body);
          return (
            <li key={row.id} data-bubble={row.mine ? 'mine' : 'peer'}>
              <div className="bubble-meta">
                <bdi>{row.name}</bdi>
                <time dateTime={row.at}>{date.format(new Date(row.at))}</time>
              </div>
              {record ? (
                <div>
                  {record.target && <small>{t('expr.earlier')}</small>}
                  <ExpressionArt id={record.id} t={t} />
                </div>
              ) : plainEmoji ? (
                <ExpressionArt id={`e.${plainEmoji}`} t={t} />
              ) : (
                <p dir="auto">{row.body}</p>
              )}
              <div className="bubble-actions">
                {Array.from(reactions.get(row.id) ?? []).map(([id, people]) => (
                  <span key={id}>{t('expr.count', { label: t(`expr.${id}`), count: people.size })}</span>
                ))}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setTarget(row.id)}
                  aria-label={t('expr.react')}
                  title={t('expr.react')}
                >
                  ✦
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {target && (
        <ExpressionPicker
          t={t}
          initial="emoji"
          onPick={(id) => {
            if (rows.some((row) => row.id === target)) void send(encodeExpression(id, target));
          }}
          onClose={() => setTarget(null)}
        />
      )}
    </>
  );
}
export function expressionPreview(body: string, t: Translate) {
  const e = parseExpression(body);
  return e ? t(`expr.${e.id}`) : body.length > 40 ? `${body.slice(0, 40)}…` : body;
}

import { useMatchSound, OutcomeHeading } from '../experience/MatchFeedback';
import { QuickBar } from '../experience/Expressions';
import { audio } from '../experience/audio';
import type { Locale } from '@patriki/game-sdk';
import type { GameModule } from '@patriki/game-sdk/react';
import type { Direction } from '@patriki/i18n';
import { TableRanks } from '../experience/Standings';
import { Badge, Button, Card, Spinner, Medallion } from '@patriki/ui';
import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { gameModules } from '../games/registry.generated';
import { RoomChat } from './RoomChat';
import { WatchPanel } from './WatchPanel';
import { useGameModule } from '../games/useGameModule';
import { apiRequest, type OnlineIdentity, type RoomJoin, type RoomView } from '../online/api';
import { useOnlineSession, type ConnectionStatus } from '../online/useOnlineSession';
import { hrefOf } from '../router';
import type { Translate } from '../translate';
import { PlayerStrip, Problem, reasonText, resultText } from './GameScreen';

interface OnlineScreenProps {
  readonly t: Translate;
  readonly gameId: string | null;
  readonly locale: Locale;
  readonly direction: Direction;
  readonly theme: 'light' | 'dark';
  readonly reducedMotion: boolean;
}

const ERROR_KEYS: Readonly<Record<string, string>> = {
  'room.not-found': 'online.error.roomNotFound',
  'room.watch-consent': 'watch.consentNeeded',
  'room.full': 'online.error.roomFull',
  'room.code-invalid': 'online.error.codeInvalid',
  'game.not-found': 'online.error.gameUnavailable',
  'rate-limited': 'online.error.rateLimited',
  'auth.required': 'online.error.signIn',
  'auth.invalid': 'online.error.signIn',
};
const errorKey = (code: string | null) => (code && ERROR_KEYS[code]) ?? 'online.error.server';

/** Online play: sign in, create or join a room by code, wait in the lobby, then play on the server. */
export function OnlineScreen(props: OnlineScreenProps) {
  const { t } = props;
  const [identity, setIdentity] = useState<OnlineIdentity | null>(null);
  const [room, setRoom] = useState<RoomJoin | null>(null);
  useEffect(() => {
    if (identity?.kind !== 'account' || !identity.expiresAt) return;
    let live = true;
    const beat = () => {
      if (document.visibilityState === 'visible')
        void apiRequest('/social/heartbeat', { token: identity.token, body: {} }).catch(() => undefined);
    };
    beat();
    const heart = window.setInterval(beat, 30_000);
    const timer = window.setTimeout(
      () => {
        void resumeAccount().then(
          (s) => {
            if (!live) return;
            if (s.body?.token && s.body.userId === identity.userId)
              setIdentity({ ...identity, token: s.body.token, expiresAt: s.body.expiresAt });
            else {
              setRoom(null);
              setIdentity(null);
            }
          },
          () => {
            if (live) {
              setRoom(null);
              setIdentity(null);
            }
          },
        );
      },
      Math.max(1000, identity.expiresAt - Date.now() - 45_000),
    );
    return () => {
      live = false;
      window.clearTimeout(timer);
      window.clearInterval(heart);
    };
  }, [identity]);
  if (!identity) return <SignIn t={t} onReady={setIdentity} />;
  if (!room)
    return <Lobby {...props} identity={identity} onRoom={setRoom} onSignOut={() => setIdentity(null)} />;
  return <RoomScreen {...props} identity={identity} room={room} onLeave={() => setRoom(null)} />;
}

function Header({ t, identity }: { readonly t: Translate; readonly identity?: OnlineIdentity }) {
  return (
    <div className="pavilion-shell-intro flex-wrap" data-shelf="strategy">
      <Medallion kind="moon" />
      <h1 className="me-auto text-3xl font-extrabold">{t('online.title')}</h1>
      {identity && (
        <Badge data-testid="online-identity">
          {t(identity.kind === 'guest' ? 'online.identity.guest' : 'online.identity.account', {
            name: identity.displayName,
          })}
        </Badge>
      )}
    </div>
  );
}

async function resumeAccount() {
  const refresh = () =>
    apiRequest<{ token: string; userId: string; expiresAt: number }>('/auth/session/refresh', {
      method: 'POST',
    });
  return navigator.locks ? navigator.locks.request('patriki-auth-session', refresh) : refresh();
}

function SignIn({
  t,
  onReady,
}: {
  readonly t: Translate;
  readonly onReady: (identity: OnlineIdentity) => void;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameId = useId();

  async function continueWithAccount() {
    setBusy(true);
    setMessage(null);
    try {
      const session = await resumeAccount();
      if (!session.body?.token) {
        setMessage(
          session.status === 401 || session.status === 400
            ? 'online.signIn.noAccount'
            : errorKey(session.error),
        );
        return;
      }
      const me = await apiRequest<{ displayName: string }>('/users/me', { token: session.body.token });
      if (!me.body) {
        setMessage('online.error.signIn');
        return;
      }
      onReady({
        token: session.body.token,
        expiresAt: session.body.expiresAt,
        userId: session.body.userId,
        displayName: me.body.displayName,
        kind: 'account',
      });
    } catch {
      setMessage('online.error.server');
    } finally {
      setBusy(false);
    }
  }

  async function guest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const field = new FormData(event.currentTarget).get('displayName');
    const displayName = typeof field === 'string' ? field.trim() : '';
    setBusy(true);
    setMessage(null);
    try {
      const result = await apiRequest<{ token: string; displayName: string }>('/auth/guest', {
        body: { displayName },
      });
      if (result.body?.token)
        onReady({ token: result.body.token, displayName: result.body.displayName, kind: 'guest' });
      else
        setMessage(
          result.status === 404
            ? 'online.signIn.guestDisabled'
            : result.status === 400
              ? 'online.signIn.nameInvalid'
              : errorKey(result.error),
        );
    } catch {
      setMessage('online.error.server');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <Header t={t} />
      <p className="text-muted-foreground">{t('online.intro')}</p>
      <Card className="space-y-3">
        <h2 className="text-xl font-bold">{t('online.signIn.account')}</h2>
        <p className="text-sm text-muted-foreground">{t('online.signIn.accountHelp')}</p>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => void continueWithAccount()} disabled={busy} data-testid="online-use-account">
            {t('online.signIn.useAccount')}
          </Button>
          <a
            href={hrefOf({ name: 'account' })}
            className="inline-flex min-h-11 items-center px-2 text-primary underline"
          >
            {t('account.title')}
          </a>
        </div>
      </Card>
      <Card className="space-y-3">
        <h2 className="text-xl font-bold">{t('online.signIn.guest')}</h2>
        <p className="text-sm text-muted-foreground">{t('online.signIn.guestHelp')}</p>
        <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => void guest(event)}>
          <label htmlFor={nameId} className="w-full font-semibold">
            {t('online.signIn.name')}
          </label>
          <input
            id={nameId}
            name="displayName"
            required
            maxLength={32}
            autoComplete="nickname"
            data-testid="online-guest-name"
            className="min-h-11 flex-1 rounded-ui border border-input bg-surface px-3 text-foreground"
          />
          <Button type="submit" disabled={busy} data-testid="online-guest">
            {t('online.signIn.continue')}
          </Button>
        </form>
      </Card>
      {busy && <Spinner label={t('status.loading')} />}
      {message && (
        <p role="alert" className="text-destructive" data-testid="online-message">
          {t(message)}
        </p>
      )}
    </div>
  );
}

function Lobby({
  t,
  locale,
  direction,
  theme,
  reducedMotion,
  gameId,
  identity,
  onRoom,
  onSignOut,
}: OnlineScreenProps & {
  readonly identity: OnlineIdentity;
  readonly onRoom: (room: RoomJoin) => void;
  readonly onSignOut: () => void;
}) {
  const [available, setAvailable] = useState<readonly GameModule[] | null>(null);
  const [selected, setSelected] = useState<string | null>(gameId);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [visibility, setVisibility] = useState('private');
  const [watchConsent, setWatchConsent] = useState(false);
  const [manualStart, setManualStart] = useState(false);
  const codeId = useId();
  const gameSelectId = useId();

  useEffect(() => {
    let cancelled = false;
    apiRequest<{ games: { id: string }[] }>('/games').then(
      (result) => {
        if (cancelled) return;
        if (!result.body) {
          setMessage('online.error.server');
          setAvailable([]);
          return;
        }
        const ids = new Set(result.body.games.map((game) => game.id));
        const games = gameModules.filter((module) => ids.has(module.metadata.id));
        setAvailable(games);
        setSelected((current) => (current && ids.has(current) ? current : (games[0]?.metadata.id ?? null)));
      },
      () => {
        if (!cancelled) {
          setMessage('online.error.unreachable');
          setAvailable([]);
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  async function create() {
    if (!selected) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await apiRequest<RoomJoin>('/rooms', {
        token: identity.token,
        body: {
          gameId: selected,
          visibility,
          manualStart,
          spectators: visibility === 'public' && selected === 'connect-four' && watchConsent,
        },
      });
      if (result.body) {
        audio.play('join');
        onRoom(result.body);
      } else setMessage(errorKey(result.error));
    } catch {
      setMessage('online.error.unreachable');
    } finally {
      setBusy(false);
    }
  }

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const field = fields.get('code');
    const code = typeof field === 'string' ? field : '';
    setBusy(true);
    setMessage(null);
    try {
      const result = await apiRequest<RoomJoin>('/rooms/join', {
        token: identity.token,
        body: { code, spectators: fields.has('watchConsent') },
      });
      if (result.body) {
        audio.play('join');
        onRoom(result.body);
      } else setMessage(errorKey(result.error));
    } catch {
      setMessage('online.error.unreachable');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <Header t={t} identity={identity} />
      {available === null ? (
        <Spinner label={t('status.loading')} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="space-y-3">
            <h2 className="text-xl font-bold">{t('online.create.title')}</h2>
            <label htmlFor={gameSelectId} className="block font-semibold">
              {t('online.create.game')}
            </label>
            <select
              id={gameSelectId}
              value={selected ?? ''}
              onChange={(event) => setSelected(event.target.value)}
              data-testid="online-game"
              className="min-h-11 w-full rounded-ui border border-input bg-surface px-3 text-foreground"
            >
              {available.map((module) => (
                <option key={module.metadata.id} value={module.metadata.id}>
                  {t(module.metadata.nameKey)}
                </option>
              ))}
            </select>
            <label className="block">
              {t('rooms.visibility')}
              <select
                className="ms-2 rounded-ui border border-input bg-surface p-2"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value)}
              >
                {['private', 'public', ...(identity.kind === 'account' ? ['invite'] : [])].map((v) => (
                  <option key={v} value={v}>
                    {t(`rooms.${v}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <input
                type="checkbox"
                checked={manualStart}
                onChange={(e) => setManualStart(e.target.checked)}
              />{' '}
              {t('rooms.manual')}
            </label>
            {identity.kind === 'account' && selected === 'connect-four' && visibility === 'public' && (
              <label className="block">
                <input
                  type="checkbox"
                  checked={watchConsent}
                  onChange={(event) => setWatchConsent(event.target.checked)}
                />{' '}
                {t('watch.consent')}
              </label>
            )}
            <Button onClick={() => void create()} disabled={busy || !selected} data-testid="online-create">
              {t('online.create.button')}
            </Button>
          </Card>
          <Card className="space-y-3">
            <h2 className="text-xl font-bold">{t('online.join.title')}</h2>
            <form className="space-y-3" onSubmit={(event) => void join(event)}>
              <label htmlFor={codeId} className="block font-semibold">
                {t('online.join.code')}
              </label>
              <input
                id={codeId}
                name="code"
                required
                maxLength={16}
                dir="ltr"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                data-testid="online-code"
                className="min-h-11 w-full rounded-ui border border-input bg-surface px-3 font-mono text-lg tracking-widest text-foreground"
              />
              {identity.kind === 'account' && (
                <label className="block">
                  <input type="checkbox" name="watchConsent" /> {t('watch.joinConsent')}
                </label>
              )}
              <Button type="submit" disabled={busy} data-testid="online-join">
                {t('online.join.button')}
              </Button>
            </form>
          </Card>
        </div>
      )}
      {message && (
        <p role="alert" className="text-destructive" data-testid="online-message">
          {t(message)}
        </p>
      )}
      {identity.kind === 'account' && (
        <QueuePanel t={t} token={identity.token} gameId={selected} onRoom={onRoom} />
      )}
      {identity.kind === 'account' && (
        <WatchPanel
          t={t}
          token={identity.token}
          locale={locale}
          direction={direction}
          theme={theme}
          reducedMotion={reducedMotion}
        />
      )}
      {identity.kind === 'account' && selected === 'connect-four' && <TableRanks t={t} />}
      <RoomBrowser key={selected} t={t} token={identity.token} gameId={selected} onRoom={onRoom} />
      <Button variant="ghost" onClick={onSignOut}>
        {t('online.signOut')}
      </Button>
    </div>
  );
}

function QueuePanel({
  t,
  token,
  gameId,
  onRoom,
}: {
  t: Translate;
  token: string;
  gameId: string | null;
  onRoom: (room: RoomJoin) => void;
}) {
  const [waiting, setWaiting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  type Receipt = { state: 'idle' | 'waiting' | 'matched'; room?: RoomJoin };
  useEffect(() => {
    if (!waiting) return;
    let live = true;
    const tick = async () => {
      try {
        const r = await apiRequest<Receipt>('/matchmaking/poll', { method: 'POST', token });
        if (!live) return;
        if (r.body?.room) onRoom(r.body.room);
        else if (r.body?.state === 'idle') {
          setWaiting(false);
          setProblem('queue.expired');
        } else if (!r.body) setProblem('online.error.unreachable');
      } catch {
        if (live) setProblem('online.error.unreachable');
      }
    };
    const timer = window.setInterval(() => void tick(), 2500);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [waiting, onRoom, token]);
  async function command(rated: boolean, cancel = false) {
    if (!gameId || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const r = await apiRequest<Receipt>(cancel ? '/matchmaking/cancel' : '/matchmaking', {
        token,
        method: 'POST',
        ...(cancel ? {} : { body: { gameId, rated } }),
      });
      if (r.body?.room) onRoom(r.body.room);
      else if (r.body) setWaiting(r.body.state === 'waiting');
      else setProblem(r.status === 403 ? 'queue.verify' : 'queue.busy');
    } catch {
      setProblem('online.error.unreachable');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="queue-panel space-y-3" data-seeking={waiting}>
      <h2 className="text-xl font-bold">{t('queue.title')}</h2>
      {waiting ? (
        <>
          <p className="connection-stamp">{t('queue.waiting')}</p>
          <Button disabled={busy} onClick={() => void command(false, true)}>
            {t('queue.cancel')}
          </Button>
        </>
      ) : (
        <>
          <Button disabled={!gameId || busy} onClick={() => void command(false)}>
            {t('queue.casual')}
          </Button>{' '}
          {gameId === 'connect-four' && (
            <Button disabled={busy} onClick={() => void command(true)}>
              {t('queue.rated')}
            </Button>
          )}
        </>
      )}
      {problem && <p role="alert">{t(problem)}</p>}
    </Card>
  );
}

function RoomBrowser({
  t,
  token,
  gameId,
  onRoom,
}: {
  t: Translate;
  token: string;
  gameId: string | null;
  onRoom: (room: RoomJoin) => void;
}) {
  type Listing = {
    spectators: boolean;
    roomId: string;
    gameId: string;
    code: string;
    maxPlayers: number;
    players: number;
  };
  const [publicRooms, setPublicRooms] = useState<Listing[]>([]);
  const [mine, setMine] = useState<(RoomJoin & { gameId: string })[]>([]);
  const [invites, setInvites] = useState<{ id: string; gameId: string; code: string }[]>([]);
  const [after, setAfter] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [next, setNext] = useState<string | null>(null);
  const [problem, setProblem] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    const params = new URLSearchParams({ limit: '10' });
    if (after) params.set('after', after);
    if (gameId) params.set('gameId', gameId);
    Promise.all([
      apiRequest<{ rooms: Listing[]; next: string | null }>(`/rooms?${params}`, { token }),
      apiRequest<{ rooms: typeof mine; invites: typeof invites }>('/rooms/mine', { token }),
    ]).then(
      ([list, own]) => {
        if (!live) return;
        setProblem(!list.body || !own.body);
        setPublicRooms(list.body?.rooms ?? []);
        setNext(list.body?.next ?? null);
        setMine(own.body?.rooms ?? []);
        setInvites(own.body?.invites ?? []);
        setLoading(false);
      },
      () => {
        if (live) {
          setProblem(true);
          setLoading(false);
        }
      },
    );
    return () => {
      live = false;
    };
  }, [token, gameId, after, revision]);
  async function join(code: string, spectators = false) {
    try {
      const result = await apiRequest<RoomJoin>('/rooms/join', { token, body: { code, spectators } });
      if (result.body) {
        audio.play('join');
        onRoom(result.body);
      } else setProblem(true);
    } catch {
      setProblem(true);
    }
  }
  return (
    <Card className="space-y-2">
      <h2 className="text-xl font-bold">{t('rooms.browse')}</h2>
      <Button
        onClick={() => {
          setLoading(true);
          setAfter(null);
          setRevision((v) => v + 1);
        }}
      >
        {t('social.retry')}
      </Button>
      {loading ? (
        <p>{t('status.loading')}</p>
      ) : problem ? (
        <p role="alert">{t('online.error.server')}</p>
      ) : (
        <>
          {!publicRooms.length && <p>{t('rooms.empty')}</p>}
          {publicRooms.map((r) => (
            <p key={r.roomId}>
              {t(`${r.gameId}.name`)} · <bdi>{r.code}</bdi> ·{' '}
              {t('online.lobby.players', { count: r.players, max: r.maxPlayers })}{' '}
              <Button disabled={r.players >= r.maxPlayers} onClick={() => void join(r.code, r.spectators)}>
                {t(r.spectators ? 'watch.join' : 'online.join.button')}
              </Button>
            </p>
          ))}
          {next && (
            <Button
              onClick={() => {
                setLoading(true);
                setAfter(next);
              }}
            >
              {t('rooms.next')}
            </Button>
          )}
          {mine.length > 0 && <h3>{t('rooms.mine')}</h3>}
          {mine.map((r) => (
            <Button key={r.roomId} onClick={() => onRoom(r)}>
              {t(`${r.gameId}.name`)} · <bdi>{r.code}</bdi>
            </Button>
          ))}
          {invites.length > 0 && <h3>{t('rooms.invitations')}</h3>}
          {invites.map((r) => (
            <Button key={r.id} onClick={() => void join(r.code)}>
              {t(`${r.gameId}.name`)} · <bdi>{r.code}</bdi>
            </Button>
          ))}
        </>
      )}
    </Card>
  );
}

/** Waits in the room until the server starts the game, then plays it. */
function RoomScreen(
  props: OnlineScreenProps & {
    readonly identity: OnlineIdentity;
    readonly room: RoomJoin;
    readonly onLeave: () => void;
  },
) {
  const { t, identity, room, onLeave } = props;
  const [view, setView] = useState<RoomView | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(room.sessionId);
  const [message, setMessage] = useState<string | null>(null);

  const [inviteName, setInviteName] = useState('');
  const control = async (body: Record<string, unknown>) => {
    try {
      const result = await apiRequest(`/rooms/${room.roomId}/control`, { token: identity.token, body });
      if (result.status !== 204) setMessage('rooms.controlFailed');
      else {
        const refreshed = await apiRequest<RoomView>(`/rooms/${room.roomId}`, { token: identity.token });
        if (refreshed.body) setView(refreshed.body);
      }
    } catch {
      setMessage('online.error.unreachable');
    }
  };
  const haveView = view !== null;
  useEffect(() => {
    // Poll until the game has started and the room (its game id) is known.
    if (sessionId && haveView) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const result = await apiRequest<RoomView>(`/rooms/${room.roomId}`, { token: identity.token });
        if (cancelled) return;
        if (!result.body) {
          setMessage(errorKey(result.error));
          return;
        }
        setMessage(null);
        setView(result.body);
        if (result.body.session) setSessionId(result.body.session.id);
      } catch {
        if (!cancelled) setMessage('online.error.unreachable');
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 1500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [room.roomId, identity.token, sessionId, haveView]);

  const leave = useCallback(async () => {
    try {
      await apiRequest(`/rooms/${room.roomId}/leave`, { token: identity.token, body: {} });
    } finally {
      onLeave();
    }
  }, [room.roomId, identity.token, onLeave]);

  if (sessionId) {
    const module = gameModules.find((candidate) => candidate.metadata.id === (view?.gameId ?? null));
    return (
      <OnlineGame
        {...props}
        sessionId={sessionId}
        roomId={room.roomId}
        module={module ?? null}
        onLeave={leave}
        onDone={onLeave}
      />
    );
  }

  return (
    <div className="space-y-5">
      <Header t={t} identity={identity} />
      <Card className="space-y-4" data-testid="online-lobby" data-pavilion-room="online">
        <h2 className="text-xl font-bold">
          {view ? t('online.lobby.title', { game: t(`${view.gameId}.name`) }) : t('status.loading')}
        </h2>
        <p>{t('online.lobby.share')}</p>
        <div className="flex flex-wrap items-center gap-3">
          <output
            dir="ltr"
            data-testid="online-room-code"
            className="rounded-ui bg-surface-raised px-4 py-2 font-mono text-3xl font-extrabold tracking-widest"
          >
            {view?.code ?? room.code}
          </output>
          <Button
            variant="secondary"
            onClick={() => {
              void navigator.clipboard?.writeText(view?.code ?? room.code);
            }}
          >
            {t('online.lobby.copy')}
          </Button>
        </div>
        <h3 className="font-semibold">
          {t('online.lobby.players', { count: view?.members.length ?? 1, max: view?.maxPlayers ?? 2 })}
        </h3>
        <ul className="pavilion-roster" data-testid="online-members">
          {(view?.members ?? []).map((member) => (
            <li key={member.seat} data-ready={member.ready}>
              <Medallion kind={member.seat === 0 ? 'sun' : 'moon'} />
              <bdi>{member.displayName}</bdi>{' '}
              {view?.manualStart && t(member.ready ? 'rooms.ready' : 'rooms.notReady')}
              {view?.isHost && !member.self && (
                <>
                  <Button onClick={() => void control({ type: 'transfer', peer: member.userId })}>
                    {t('rooms.transfer')}
                  </Button>{' '}
                  <Button onClick={() => void control({ type: 'kick', peer: member.userId })}>
                    {t('rooms.kick')}
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
        {view?.manualStart && (
          <>
            <Button
              onClick={() => void control({ type: 'ready', ready: !view.members.find((m) => m.self)?.ready })}
            >
              {t(view.members.find((m) => m.self)?.ready ? 'rooms.notReady' : 'rooms.ready')}
            </Button>
            {view.isHost && (
              <Button
                disabled={view.members.length !== view.maxPlayers || !view.members.every((m) => m.ready)}
                onClick={() => void control({ type: 'start' })}
              >
                {t('rooms.start')}
              </Button>
            )}
          </>
        )}
        {view?.isHost && identity.kind === 'account' && (
          <form
            className="room-invite"
            onSubmit={(event) => {
              event.preventDefault();
              void (async () => {
                try {
                  const result = await apiRequest<{ userId: string }>(
                    `/social/profiles/${encodeURIComponent(inviteName)}`,
                    { token: identity.token },
                  );
                  if (result.body) await control({ type: 'invite', peer: result.body.userId });
                  else setMessage('social.missing');
                } catch {
                  setMessage('online.error.unreachable');
                }
              })();
            }}
          >
            <label>
              {t('social.username')}{' '}
              <input
                value={inviteName}
                dir="ltr"
                required
                maxLength={24}
                onChange={(e) => setInviteName(e.target.value)}
              />
            </label>
            <Button type="submit">{t('rooms.inviteFriend')}</Button>
          </form>
        )}
        <p role="status" className="text-muted-foreground">
          {t('online.lobby.waiting')}
        </p>
        <Button variant="secondary" onClick={() => void leave()} data-testid="online-leave">
          {t('online.leave')}
        </Button>
      </Card>
      <RoomChat token={identity.token} roomId={room.roomId} me={identity.userId} t={t} />
      {message && (
        <p role="alert" className="text-destructive">
          {t(message)}
        </p>
      )}
    </div>
  );
}

const CONNECTION_KEYS: Readonly<Record<ConnectionStatus, string>> = {
  connecting: 'online.connection.connecting',
  connected: 'online.connection.connected',
  reconnecting: 'online.connection.reconnecting',
  expired: 'online.connection.expired',
  failed: 'online.connection.failed',
};

function OnlineGame({
  t,
  locale,
  direction,
  theme,
  reducedMotion,
  identity,
  sessionId,
  roomId,
  module,
  onLeave,
  onDone,
}: OnlineScreenProps & {
  readonly identity: OnlineIdentity;
  readonly sessionId: string;
  readonly roomId: string;
  readonly module: GameModule | null;
  readonly onLeave: () => Promise<void>;
  readonly onDone: () => void;
}) {
  const { status, state, dispatch } = useOnlineSession(identity.token, sessionId);
  if (!module) return <Spinner label={t('status.loading')} />;
  return (
    <LoadedOnlineGame
      {...{ t, locale, direction, theme, reducedMotion, module, status, state, dispatch, onLeave, onDone }}
      roomId={roomId}
      token={identity.token}
      me={identity.userId}
    />
  );
}

function LoadedOnlineGame({
  t,
  locale,
  direction,
  theme,
  reducedMotion,
  module,
  status,
  state,
  dispatch,
  onLeave,
  onDone,
  roomId,
  token,
  me,
}: {
  readonly me: string | undefined;
  readonly t: Translate;
  readonly locale: Locale;
  readonly direction: Direction;
  readonly theme: 'light' | 'dark';
  readonly reducedMotion: boolean;
  readonly module: GameModule;
  readonly status: ConnectionStatus;
  readonly state: ReturnType<typeof useOnlineSession>['state'];
  readonly dispatch: ReturnType<typeof useOnlineSession>['dispatch'];
  readonly onLeave: () => Promise<void>;
  readonly onDone: () => void;
  readonly roomId: string;
  readonly token: string;
}) {
  const { game, retry } = useGameModule(module);
  const { metadata } = module;
  useMatchSound(metadata.id, state, state?.yourSeat ?? null);
  if (game.status === 'error') return <Problem t={t} message={t('error.loadGame')} onRetry={retry} />;
  if (game.status === 'loading' || !state?.view) {
    return (
      <div className="space-y-3">
        <Spinner label={t(CONNECTION_KEYS[status])} />
        {(status === 'expired' || status === 'failed') && (
          <Button variant="secondary" onClick={onDone}>
            {t('online.backToLobby')}
          </Button>
        )}
      </div>
    );
  }
  const you = state.yourSeat;
  const names = state.players.map((player) =>
    player.seat === you ? t('online.player.you', { name: player.displayName }) : player.displayName,
  );
  const nameOf = (seat: number) => state.players.find((player) => player.seat === seat)?.displayName ?? '';
  const active = state.status === 'active';
  const yourTurn = active && you !== null && state.activeSeats.includes(you);
  const Board = game.renderer.Component;
  const headline = active
    ? yourTurn
      ? t('game.turn.you')
      : t('game.turn.player', { player: nameOf(state.activeSeats[0] ?? 0) })
    : resultText(state, t, nameOf, you);
  return (
    <div className="space-y-4">
      <div className="game-face flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold">{t(metadata.nameKey)}</h1>
        <div className="me-auto">
          <PlayerStrip
            names={names}
            active={state.activeSeats}
            disconnected={state.disconnectedSeats}
            t={t}
          />
        </div>
        <span data-mode="online" className="mode-chip">
          {t('catalog.mode.online')}
        </span>
        <Badge className="connection-stamp" data-connection={status} data-testid="online-connection">
          {t(CONNECTION_KEYS[status])}
        </Badge>
      </div>
      <p data-testid="game-status" className="text-lg font-semibold" aria-live="polite">
        {headline}
      </p>
      {state.disconnectedSeats.length > 0 && active && (
        <p role="status" className="text-warning">
          {t('online.opponentAway')}
        </p>
      )}
      {state.lastRejection && (
        <p role="alert" className="text-destructive">
          {t(
            state.lastRejection.code.startsWith(`${metadata.id}.`)
              ? state.lastRejection.code
              : 'game.error.rejected',
          )}
        </p>
      )}
      <Board
        view={state.view}
        seat={you}
        players={state.players.map((player) => ({ ...player, ref: `seat:${player.seat}` }))}
        canAct={yourTurn && state.pendingActionId === null && status === 'connected'}
        pendingActionId={state.pendingActionId}
        recent={state.recent}
        dispatch={dispatch}
        locale={locale}
        direction={direction}
        theme={theme}
        reducedMotion={reducedMotion}
        t={t}
      />
      {active ? (
        <div className="flex flex-wrap gap-3">
          {state.players.length === 2 && (
            <Button
              variant="secondary"
              onClick={() => dispatch({ type: 'core.resign' })}
              disabled={status !== 'connected'}
              data-testid="online-resign"
            >
              {t('game.resign')}
            </Button>
          )}
          <Button variant="ghost" onClick={() => void onLeave()} data-testid="online-leave-game">
            {t('online.leaveGame')}
          </Button>
        </div>
      ) : null}
      <RoomChat token={token} roomId={roomId} me={me} t={t} inMatch closed={!active} />
      {!active ? (
        <Card className="match-result space-y-3 border-primary" data-testid="result-panel">
          <OutcomeHeading state={state} seat={you} title={headline} t={t} />
          <QuickBar t={t} />
          {reasonText(state, t, metadata.id) && (
            <p className="text-muted-foreground">{reasonText(state, t, metadata.id)}</p>
          )}
          <p className="text-sm text-muted-foreground">
            {t(state.verified ? 'online.result.verified' : 'online.result.unverified')}
          </p>
          <Button onClick={onDone} data-testid="online-back">
            {t('online.backToLobby')}
          </Button>
        </Card>
      ) : null}
    </div>
  );
}

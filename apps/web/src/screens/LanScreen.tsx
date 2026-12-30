import { useMatchSound, OutcomeHeading } from '../experience/MatchFeedback';
import { QuickBar, ReactionFlash } from '../experience/Expressions';
import { audio } from '../experience/audio';
import type { LanReaction } from '@patriki/protocol';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Locale } from '@patriki/game-sdk';
import { directionOf } from '@patriki/i18n';
import type { LanEndpoint, LanInterface, NativeLan, OperatingSystem } from '@patriki/platform';
import { manualPairing, parseInvitation, privateAddress } from '@patriki/platform';
import { displayNameSchema } from '@patriki/protocol';
import { Button, Card, Spinner, Medallion } from '@patriki/ui';
import { LanRoom, errorCode, networkGames, type RoomView } from '../lan/room';
import type { Translate } from '../translate';
import { useGameModule } from '../games/useGameModule';
import type { GameModule } from '@patriki/game-sdk/react';
import { resultText, reasonText } from './GameScreen';

const field = 'mt-1 min-h-11 w-full rounded-ui border border-input bg-surface px-3';
interface Props {
  native: NativeLan;
  initialGame: string;
  os: OperatingSystem;
  version: string;
  t: Translate;
  locale: Locale;
  theme: 'light' | 'dark';
  reducedMotion: boolean;
}

function ShareQr({ text, label }: { text: string; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let current = true;
    void import('qrcode-generator')
      .then(({ default: create }) => {
        if (!current || !canvas.current) return;
        const qr = create(0, 'M');
        qr.addData(text, 'Byte');
        qr.make();
        const n = qr.getModuleCount(),
          cell = 5,
          size = (n + 8) * cell;
        canvas.current.width = size;
        canvas.current.height = size;
        const ctx = canvas.current.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#000';
        for (let y = 0; y < n; y++)
          for (let x = 0; x < n; x++)
            if (qr.isDark(y, x)) ctx.fillRect((x + 4) * cell, (y + 4) * cell, cell, cell);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [text]);
  return <canvas ref={canvas} role="img" aria-label={label} className="max-w-full rounded-ui" />;
}
async function readPhoto(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
    return null;
  }
  // Decode directly from the chosen bytes. Do not navigate to a blob URL or relax img-src.
  // The bounded raster is discarded after scanning and the invitation stays in memory only.
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file);
    if (bitmap.width <= 0 || bitmap.height <= 0 || bitmap.width * bitmap.height > 50_000_000) {
      return null;
    }
    const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(scale * bitmap.width));
    canvas.height = Math.max(1, Math.round(scale * bitmap.height));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const decode = (await import('jsqr')).default;
    const found = decode(pixels.data, pixels.width, pixels.height);
    return found ? parseInvitation(found.data) : null;
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}
function LocalCheers({ room, t, state }: { room: LanRoom; t: Translate; state: RoomView }) {
  const [reaction, setReaction] = useState<LanReaction | null>(null);
  useEffect(
    () =>
      room.observeReactions((event) => {
        setReaction(event);
        audio.play('sticker');
      }),
    [room],
  );
  useEffect(() => {
    if (!reaction) return;
    const timer = window.setTimeout(() => setReaction(null), 2500);
    return () => window.clearTimeout(timer);
  }, [reaction]);
  return (
    <div className="lan-cheers">
      <QuickBar
        t={t}
        send={(id) => room.react(id)}
        scope="toRoom"
        disabled={state.connection !== 'connected'}
      />
      {reaction && (
        <ReactionFlash
          key={reaction.serial}
          id={reaction.id}
          t={t}
          from={state.lobby?.members.find((m) => m.seat === reaction.seat)?.name ?? '—'}
        />
      )}
    </div>
  );
}

function BoardView({
  module,
  state,
  room,
  t,
  locale,
  theme,
  reducedMotion,
}: Pick<Props, 't' | 'locale' | 'theme' | 'reducedMotion'> & {
  module: GameModule;
  state: RoomView;
  room: LanRoom;
}) {
  const { game, retry } = useGameModule(module);
  useMatchSound(
    module.metadata.id,
    state.game,
    state.game?.yourSeat ?? null,
    state.connection === 'connected',
  );
  if (game.status === 'error') return <Button onClick={retry}>{t('lan.retry')}</Button>;
  const snapshot = state.game;
  if (game.status !== 'ready' || !snapshot || snapshot.view === null)
    return <Spinner label={t('status.loading')} />;
  const Board = game.renderer.Component;
  const live =
    state.connection === 'connected' &&
    state.lobby?.members.every((m) => m.connected) &&
    snapshot.phase === 'joined';
  const name = (seat: number) => snapshot.players.find((p) => p.seat === seat)?.displayName ?? '';
  const detail = snapshot.status !== 'active' ? reasonText(snapshot, t, module.metadata.id, name) : null;
  const mayAct = Boolean(
    live &&
    snapshot.status === 'active' &&
    snapshot.yourSeat !== null &&
    snapshot.activeSeats.includes(snapshot.yourSeat),
  );
  return (
    <section className="space-y-3">
      <div className="game-face flex flex-wrap items-center gap-3">
        <h2 className="me-auto text-xl font-bold">{t(module.metadata.nameKey)}</h2>
        <span data-mode="lan" className="mode-chip">
          {t('lan.title')}
        </span>
        <LocalCheers room={room} state={state} t={t} />
      </div>
      <p role="status">
        {snapshot.status === 'active'
          ? mayAct
            ? t('game.turn.you')
            : t('lan.waitMove')
          : resultText(snapshot, t, name, snapshot.yourSeat)}
      </p>
      <Board
        view={snapshot.view}
        seat={snapshot.yourSeat}
        canAct={mayAct}
        pendingActionId={snapshot.pendingActionId}
        players={snapshot.players.map((p) => ({ ...p, ref: `lan-seat-${p.seat}` }))}
        recent={snapshot.recent}
        dispatch={(a) => room.dispatch(a)}
        {...(['snake', 'tron'].includes(module.metadata.id)
          ? { networkSteer: (dir) => room.steer(dir) }
          : {})}
        t={t}
        locale={locale}
        direction={directionOf(locale)}
        theme={theme}
        reducedMotion={reducedMotion}
      />
      {snapshot.lastRejection && <p role="alert">{t('lan.rejected')}</p>}
      {snapshot.status !== 'active' && (
        <Card className="match-result space-y-2">
          <OutcomeHeading
            state={snapshot}
            seat={snapshot.yourSeat}
            title={resultText(snapshot, t, name, snapshot.yourSeat)}
            t={t}
          />
          {detail && <p className="text-muted-foreground">{detail}</p>}
          <p>{t('lan.unranked')}</p>
        </Card>
      )}
    </section>
  );
}

export function LanScreen(props: Props) {
  const { native, t, os, version } = props;
  const room = useMemo(
    () => new LanRoom(native, os === 'unknown' ? 'web' : os, version),
    [native, os, version],
  );
  const state = useSyncExternalStore(room.subscribe, room.snapshot);
  const [interfaces, setInterfaces] = useState<LanInterface[]>([]);
  const [local, setLocal] = useState('');
  const [name, setName] = useState('');
  const [gameId, setGame] = useState(
    networkGames.some((m) => m.metadata.id === props.initialGame) ? props.initialGame : 'connect-four',
  );
  const [host, setHost] = useState('');
  const [port, setPort] = useState('');
  const [pair, setPair] = useState('');
  const [paste, setPaste] = useState('');
  const [found, setFound] = useState<LanEndpoint[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [checking, setChecking] = useState(os !== 'android');
  const android = os === 'android';
  const needsExplanation = android && refresh === 0;
  useEffect(
    () => () => {
      void room.shutdown();
    },
    [room],
  );
  useEffect(() => {
    // On Android 17+ this call can show the OS permission prompt. Explain why first.
    if (needsExplanation) return;
    let active = true;
    void native.interfaces().then(
      (items) => {
        if (active) {
          setChecking(false);
          setInterfaces(items);
          setLocal((current) => items.find((i) => i.address === current)?.address ?? items[0]?.address ?? '');
          setIssue(items.length ? null : 'lan.interface');
        }
      },
      (err) => {
        if (!active) return;
        setChecking(false);
        setInterfaces([]);
        setLocal('');
        setIssue(errorCode(err));
      },
    );
    return () => {
      active = false;
    };
  }, [native, needsExplanation, refresh]);
  const cannotConnect = !local || busy || checking;
  const selectPhoto = (file: File | undefined) => {
    if (!file) return;
    void run(async () => {
      await joinInvite(await readPhoto(file));
    });
  };
  const run = async (work: () => Promise<void>) => {
    setIssue(null);
    setBusy(true);
    try {
      await work();
    } catch (err) {
      setIssue(errorCode(err));
    } finally {
      setBusy(false);
    }
  };
  const identity = () => {
    const parsed = displayNameSchema.safeParse(name);
    if (!parsed.success) {
      setIssue('lan.nameInvalid');
      return null;
    }
    return parsed.data;
  };
  async function joinManual() {
    const nick = identity();
    if (!nick) return;
    const keys = manualPairing(pair);
    const socketPort = Number(port);
    if (
      !keys ||
      !privateAddress(host) ||
      !Number.isInteger(socketPort) ||
      socketPort < 1024 ||
      socketPort > 65535
    ) {
      setIssue('lan.endpoint');
      return;
    }
    await room.join({
      name: nick,
      local,
      endpoint: { address: host, port: socketPort },
      pin: keys.pin,
      credential: { roomCode: keys.code },
    });
  }
  async function joinInvite(invite: ReturnType<typeof parseInvitation>) {
    const nick = identity();
    if (!nick) return;
    if (!invite) {
      setIssue('lan.badQr');
      return;
    }
    await room.join({
      local,
      name: nick,
      endpoint: invite,
      pin: invite.pin,
      credential: { joinToken: invite.token },
    });
  }
  const gamePicker = (value: string, choose: (id: string) => void) => (
    <label className="block">
      {t('online.create.game')}
      <select className={field} value={value} onChange={(event) => choose(event.target.value)}>
        {networkGames.map((m) => (
          <option key={m.metadata.id} value={m.metadata.id}>
            {t(m.metadata.nameKey)}
          </option>
        ))}
      </select>
    </label>
  );
  const lobby = state.lobby;
  const module = networkGames.find((g) => g.metadata.id === lobby?.gameId);
  const self = lobby?.members.find((m) => m.seat === state.seat);
  const problem = issue ?? state.issue;
  return (
    <section className="mx-auto max-w-4xl space-y-4" data-testid="local-network" data-phase={lobby?.phase}>
      <div className="pavilion-shell-intro" data-shelf="arcade">
        <Medallion kind="leaf" />
        <div>
          <div className="eyebrow text-muted-foreground">{t('pavilion.native')}</div>
          <h1 className="text-3xl font-extrabold">{t('lan.title')}</h1>
          <p>{t('lan.intro')}</p>
        </div>
      </div>
      <details className="rounded-ui border border-border p-3">
        <summary className="cursor-pointer font-semibold">{t('lan.hotspot')}</summary>
        <p>{t(`lan.hotspot.${os === 'unknown' ? 'other' : os}`)}</p>
        <p>{t('lan.troubleshoot')}</p>
      </details>
      {android && state.role === 'none' && (
        <p id="lan-android-access" className="text-sm text-muted-foreground">
          {t('lan.androidAccess')}
        </p>
      )}
      {problem && (
        <p role="alert" className="text-destructive">
          {t(
            android && problem === 'lan.permission'
              ? 'lan.androidDenied'
              : problem === 'join.rejected'
                ? 'lan.denied'
                : problem.startsWith('lan.')
                  ? problem
                  : 'lan.connect',
          )}
        </p>
      )}
      {state.role === 'none' ? (
        <>
          <Card className="space-y-2">
            <label className="block">
              {t('lan.name')}
              <input
                className={field}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={32}
                dir="auto"
                autoComplete="off"
              />
            </label>
            <label className="block">
              {t('lan.adapter')}
              <select
                className={field}
                dir="ltr"
                aria-label={t('lan.adapter')}
                value={local}
                onChange={(e) => {
                  setLocal(e.target.value);
                  setFound(null);
                }}
              >
                {interfaces.map((i) => (
                  <option key={i.address} value={i.address}>
                    {i.name} · {i.address}
                  </option>
                ))}
              </select>
            </label>
            <Button
              variant={needsExplanation ? 'primary' : 'ghost'}
              aria-describedby={android ? 'lan-android-access' : undefined}
              disabled={checking || busy}
              onClick={() => {
                setFound(null);
                setIssue(null);
                setChecking(true);
                setRefresh((v) => v + 1);
              }}
            >
              {t(
                checking ? 'status.loading' : needsExplanation ? 'lan.androidCheck' : 'lan.refreshInterfaces',
              )}
            </Button>
          </Card>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="space-y-3">
              <h2 className="font-bold">{t('lan.create')}</h2>
              {gamePicker(gameId, setGame)}
              <Button
                disabled={cannotConnect}
                onClick={() =>
                  void run(async () => {
                    const nick = identity();
                    if (nick) await room.create(local, gameId, nick);
                  })
                }
              >
                {t('lan.create')}
              </Button>
            </Card>
            <Card className="space-y-3">
              <h2 className="font-bold">{t('lan.joinTitle')}</h2>
              <Button
                variant="secondary"
                disabled={cannotConnect}
                onClick={() =>
                  void run(async () => {
                    setFound(await native.discover(local));
                  })
                }
              >
                {t('lan.find')}
              </Button>
              {found?.length === 0 && <p>{t('lan.none')}</p>}
              {found?.map((r, i) => (
                <Button
                  key={`${r.address}:${r.port}-${i}`}
                  variant="ghost"
                  onClick={() => {
                    setHost(r.address);
                    setPort(String(r.port));
                  }}
                >
                  <bdi>
                    {r.address}:{r.port}
                  </bdi>
                </Button>
              ))}
              <label className="block">
                {t('lan.address')}
                <input
                  dir="ltr"
                  className={field}
                  value={host}
                  maxLength={15}
                  onChange={(e) => setHost(e.target.value)}
                />
              </label>
              <label className="block">
                {t('lan.port')}
                <input
                  dir="ltr"
                  inputMode="numeric"
                  className={field}
                  value={port}
                  maxLength={5}
                  onChange={(e) => setPort(e.target.value)}
                />
              </label>
              <label className="block">
                {t('lan.pair')}
                <input
                  dir="ltr"
                  className={field}
                  value={pair}
                  maxLength={23}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(e) => setPair(e.target.value)}
                />
              </label>
              <Button disabled={cannotConnect} onClick={() => void run(joinManual)}>
                {t('lan.joinManual')}
              </Button>
              {android && (
                <>
                  <p id="lan-photo-help" className="text-sm text-muted-foreground">
                    {t('lan.photoHelp')}
                  </p>
                  <label className="block">
                    {t('lan.camera')}
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      aria-describedby="lan-photo-help"
                      disabled={cannotConnect}
                      onChange={(event) => {
                        selectPhoto(event.target.files?.[0]);
                        event.target.value = '';
                      }}
                    />
                  </label>
                </>
              )}
              <label className="block">
                {t(android ? 'lan.savedQr' : 'lan.qrPhoto')}
                <input
                  type="file"
                  accept="image/*"
                  aria-describedby={android ? 'lan-photo-help' : undefined}
                  disabled={cannotConnect}
                  onChange={(event) => {
                    selectPhoto(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </label>
              <label className="block">
                {t('lan.invitation')}
                <input
                  dir="ltr"
                  className={field}
                  autoComplete="off"
                  spellCheck={false}
                  value={paste}
                  maxLength={200}
                  onChange={(e) => setPaste(e.target.value)}
                />
              </label>
              <Button
                variant="secondary"
                disabled={cannotConnect}
                onClick={() => void run(() => joinInvite(parseInvitation(paste.trim())))}
              >
                {t('lan.joinInvite')}
              </Button>
            </Card>
          </div>
        </>
      ) : (
        <>
          <p role="status" className="connection-stamp" data-connection={state.connection}>
            {t(`lan.status.${state.connection}`)}
          </p>
          {lobby && (
            <Card className="space-y-3" data-testid="lan-roster">
              <h2 className="text-lg font-bold">
                {t('lan.players', { count: lobby.members.length, max: lobby.max })}
              </h2>
              <ul className="pavilion-roster">
                {lobby.members.map((m) => (
                  <li key={m.seat} data-ready={m.ready} data-disconnected={!m.connected}>
                    <Medallion kind={['sun', 'moon', 'leaf', 'star'][m.seat] ?? 'sun'} />
                    <bdi>{m.name}</bdi> ·{' '}
                    {t(
                      !m.connected
                        ? 'lan.away'
                        : m.seat === 0
                          ? 'lan.host'
                          : m.ready
                            ? 'rooms.ready'
                            : 'rooms.notReady',
                    )}
                  </li>
                ))}
              </ul>
              {lobby.phase === 'waiting' && (
                <>
                  {state.role === 'host' ? (
                    gamePicker(lobby.gameId, (id) => void room.choose(id))
                  ) : (
                    <p>{module && t(module.metadata.nameKey)}</p>
                  )}
                  {state.role === 'host' ? (
                    <Button
                      disabled={
                        lobby.members.length < lobby.min ||
                        lobby.members.some((m) => !m.ready || !m.connected)
                      }
                      onClick={() => room.start()}
                    >
                      {t('rooms.start')}
                    </Button>
                  ) : (
                    <Button
                      disabled={state.connection !== 'connected'}
                      onClick={() => room.ready(!self?.ready)}
                    >
                      {t(self?.ready ? 'rooms.notReady' : 'rooms.ready')}
                    </Button>
                  )}
                </>
              )}
            </Card>
          )}
          {state.share && (
            <Card className="space-y-2">
              <h2 className="font-bold">{t('lan.share')}</h2>
              <p>{t('lan.shareHelp')}</p>
              <p>
                {t('lan.address')}:{' '}
                <bdi>
                  {state.share.address}:{state.share.port}
                </bdi>
              </p>
              <p>
                {t('lan.pair')}: <code dir="ltr">{state.share.code}</code>
              </p>
              <ShareQr text={state.share.uri} label={t('lan.share')} />
              <label className="block">
                {t('lan.invitation')}
                <input dir="ltr" className={field} readOnly value={state.share.uri} />
              </label>
              {!state.share.advertised && <p>{t('lan.discovery')}</p>}
              <Button variant="secondary" onClick={() => room.rotate()}>
                {t('lan.rotate')}
              </Button>
            </Card>
          )}
          {lobby?.phase === 'playing' && module && (
            <BoardView key={module.metadata.id} {...props} state={state} room={room} module={module} />
          )}
          <Button variant="ghost" onClick={() => void room.leave()}>
            {t(state.role === 'host' ? 'lan.close' : 'online.leave')}
          </Button>
        </>
      )}
    </section>
  );
}

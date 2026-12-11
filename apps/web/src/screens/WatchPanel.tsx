import type { Locale } from '@patriki/game-sdk';
import type { GameModule } from '@patriki/game-sdk/react';
import type { Direction } from '@patriki/i18n';
import { Button, Card } from '@patriki/ui';
import { useEffect, useState } from 'react';
import { gameModules } from '../games/registry.generated';
import { useGameModule } from '../games/useGameModule';
import { apiRequest } from '../online/api';
import type { Translate } from '../translate';

interface WatchProps {
  readonly t: Translate;
  readonly token: string;
  readonly locale: Locale;
  readonly direction: Direction;
  readonly theme: 'light' | 'dark';
  readonly reducedMotion: boolean;
}
interface PublicBoard {
  readonly view: unknown;
  readonly seq: number;
  readonly players: { seat: number; displayName: string }[];
}

function WatchBoard({
  module,
  board,
  t,
  locale,
  direction,
  theme,
  reducedMotion,
}: WatchProps & { module: GameModule; board: PublicBoard }) {
  const { game } = useGameModule(module);
  if (game.status !== 'ready')
    return <p>{t(game.status === 'error' ? 'error.loadGame' : 'status.loading')}</p>;
  const Board = game.renderer.Component;
  return (
    <Board
      view={board.view}
      seat={null}
      players={board.players.map((p) => ({ ...p, kind: 'human', ref: `seat:${p.seat}` }))}
      canAct={false}
      pendingActionId={null}
      recent={[]}
      dispatch={() => undefined}
      locale={locale}
      direction={direction}
      theme={theme}
      reducedMotion={reducedMotion}
      t={t}
    />
  );
}

export function WatchPanel(props: WatchProps) {
  const { t, token } = props;
  const [list, setList] = useState<{ id: string; gameId: string }[] | null>(null);
  const [room, setRoom] = useState<string | null>(null);
  const [board, setBoard] = useState<PublicBoard | null>(null);
  const [problem, setProblem] = useState(false);
  const module = gameModules.find((g) => g.metadata.id === 'connect-four');
  useEffect(() => {
    if (!room) return;
    let live = true;
    let timer: number | undefined;
    async function poll() {
      try {
        const result = await apiRequest<PublicBoard>(`/rooms/${room}/watch`, { token });
        if (!live) return;
        if (result.body) {
          setBoard(result.body);
          setProblem(false);
          timer = window.setTimeout(() => void poll(), 2000);
          return;
        }
      } catch {
        /* An inaccessible match must not leave a stale public view on screen. */
      }
      if (live) {
        setBoard(null);
        setProblem(true);
      }
    }
    void poll();
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [room, token]);
  async function browse() {
    setProblem(false);
    try {
      const result = await apiRequest<{ id: string; gameId: string }[]>('/rooms/watchable', { token });
      setList(result.body);
      if (!result.body) setProblem(true);
    } catch {
      setList(null);
      setProblem(true);
    }
  }
  return (
    <Card className="space-y-3">
      <h2 className="text-xl font-bold">{t('watch.title')}</h2>
      {room ? (
        <>
          <Button
            onClick={() => {
              setRoom(null);
              setBoard(null);
              setProblem(false);
            }}
          >
            {t('online.backToLobby')}
          </Button>
          {module && board && <WatchBoard {...props} module={module} board={board} />}
        </>
      ) : (
        <>
          <Button onClick={() => void browse()}>{t('watch.list')}</Button>
          {list && list.length === 0 && <p>{t('watch.empty')}</p>}
          {list?.map((item) => (
            <Button
              key={item.id}
              onClick={() => {
                setProblem(false);
                setRoom(item.id);
              }}
            >
              {t(`${item.gameId}.name`)} · <bdi>{item.id.slice(-6)}</bdi>
            </Button>
          ))}
        </>
      )}
      {problem && <p role="alert">{t('watch.unavailable')}</p>}
    </Card>
  );
}

import {
  DIFFICULTIES,
  type AnyGameDefinition,
  type Difficulty,
  type GameMetadata,
  type GamePlayer,
  type Locale,
} from '@patriki/game-sdk';
import type { AnyReactGameRenderer, GameModule } from '@patriki/game-sdk/react';
import type { Direction } from '@patriki/i18n';
import type { SessionClientState } from '@patriki/net';
import { Badge, Button, Card, SegmentedControl, Spinner } from '@patriki/ui';
import { useCallback, useMemo, useState } from 'react';
import type { Translate } from '../translate';
import { createWorkerAIRunner } from '../ai/worker-runner';
import { useLocalGame } from '../game/useLocalGame';
import { gameModules } from '../games/registry.generated';
import { useGameModule } from '../games/useGameModule';
import { hrefOf } from '../router';

/**
 * Game-agnostic play screen: everything game-specific comes from the generated registry (engine,
 * renderer, strings), so adding a game needs no change here (GAME_SDK.md §13).
 */
export type LocalMode = 'ai' | 'local';

interface Setup {
  readonly mode: LocalMode;
  readonly difficulty: Difficulty;
}

export interface GameScreenProps {
  readonly t: Translate;
  readonly gameId: string;
  readonly locale: Locale;
  readonly direction: Direction;
  readonly theme: 'light' | 'dark';
  readonly reducedMotion: boolean;
}

export function GameScreen(props: GameScreenProps) {
  const module = gameModules.find((candidate) => candidate.metadata.id === props.gameId);
  if (!module) return <Problem t={props.t} message={props.t('error.notFound')} />;
  return <LoadedGameScreen key={module.metadata.id} module={module} {...props} />;
}

function Problem({
  t,
  message,
  onRetry,
}: {
  readonly t: Translate;
  readonly message: string;
  readonly onRetry?: () => void;
}) {
  return (
    <Card role="alert" className="space-y-4">
      <p>{message}</p>
      <div className="flex flex-wrap gap-3">
        {onRetry && <Button onClick={onRetry}>{t('error.retry')}</Button>}
        <a
          href={hrefOf({ name: 'home' })}
          className="inline-flex min-h-11 items-center rounded-ui px-4 text-info underline"
        >
          {t('nav.back')}
        </a>
      </div>
    </Card>
  );
}

function availableModes(metadata: GameMetadata): readonly LocalMode[] {
  const modes: LocalMode[] = [];
  if (metadata.modes.offlineAI) modes.push('ai');
  if (metadata.modes.localMultiplayer) modes.push('local');
  return modes;
}

function LoadedGameScreen({ module, ...props }: GameScreenProps & { readonly module: GameModule }) {
  const { t, direction } = props;
  const { metadata } = module;
  const { game, retry } = useGameModule(module);
  const modes = availableModes(metadata);
  const [setup, setSetup] = useState<Setup>({ mode: modes[0] ?? 'ai', difficulty: 'medium' });
  const [started, setStarted] = useState(false);

  if (game.status === 'loading') return <Spinner label={t('status.loading')} />;
  if (game.status === 'error') return <Problem t={t} message={t('error.loadGame')} onRetry={retry} />;
  if (modes.length === 0) return <Problem t={t} message={t('game.mode.unavailable')} />;

  if (started) {
    return (
      <PlayScreen
        {...props}
        metadata={metadata}
        definition={game.definition}
        renderer={game.renderer}
        setup={setup}
        onExit={() => setStarted(false)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold">{t(metadata.nameKey)}</h1>
      <Card className="space-y-5">
        <h2 className="text-xl font-bold">{t('game.mode.title')}</h2>
        <SegmentedControl<LocalMode>
          name="mode"
          label={t('game.mode.title')}
          direction={direction}
          value={setup.mode}
          onChange={(mode) => setSetup({ ...setup, mode })}
          options={modes.map((mode) => ({ value: mode, label: t(`game.mode.${mode}`) }))}
        />
        {setup.mode === 'ai' && (
          <div className="space-y-2">
            <h3 className="font-semibold">{t('game.difficulty')}</h3>
            <SegmentedControl<Difficulty>
              name="difficulty"
              label={t('game.difficulty')}
              direction={direction}
              value={setup.difficulty}
              onChange={(difficulty) => setSetup({ ...setup, difficulty })}
              options={DIFFICULTIES.map((value) => ({ value, label: t(`difficulty.${value}`) }))}
            />
          </div>
        )}
        <p className="text-muted-foreground">{t(metadata.rulesKey)}</p>
        <Button size="lg" onClick={() => setStarted(true)}>
          {t('game.start')}
        </Button>
      </Card>
    </div>
  );
}

/** Seats for an offline game. Display names here are placeholders; the UI shows localized names. */
function buildPlayers(setup: Setup, seats: number): readonly GamePlayer[] {
  return Array.from({ length: seats }, (_, seat): GamePlayer => {
    if (setup.mode === 'ai' && seat > 0) {
      return { seat, ref: `ai:${seat}`, kind: 'ai', displayName: 'computer', aiDifficulty: setup.difficulty };
    }
    return { seat, ref: `local:player-${seat + 1}`, kind: 'human', displayName: `player-${seat + 1}` };
  });
}

function describeStatus(
  state: SessionClientState<unknown>,
  mode: LocalMode,
  t: Translate,
  nameOf: (seat: number) => string,
): string {
  if (state.status === 'active') {
    const seat = state.activeSeats[0];
    if (seat === undefined) return t('status.loading');
    if (mode === 'ai') return seat === 0 ? t('game.turn.you') : t('game.turn.ai');
    return t('game.turn.player', { player: nameOf(seat) });
  }
  const { result } = state;
  if (!result || result.outcome === 'aborted') return t('game.result.aborted');
  if (result.outcome === 'draw') return t('game.result.draw');
  if (result.reasonKey === 'core.resign') {
    const resigned = result.placements.find((placement) => placement.rank > 1)?.seat ?? 0;
    return mode === 'ai' && resigned === 0
      ? t('game.result.youResigned')
      : t('game.result.resign', { player: nameOf(resigned) });
  }
  const winner = result.placements.find((placement) => placement.rank === 1)?.seat ?? 0;
  return mode === 'ai' && winner === 0
    ? t('game.result.youWin')
    : t('game.result.win', { player: nameOf(winner) });
}

interface PlayScreenProps extends GameScreenProps {
  readonly metadata: GameMetadata;
  readonly definition: AnyGameDefinition;
  readonly renderer: AnyReactGameRenderer;
  readonly setup: Setup;
  readonly onExit: () => void;
}

function PlayScreen({
  t,
  locale,
  direction,
  theme,
  reducedMotion,
  metadata,
  definition,
  renderer,
  setup,
  onExit,
}: PlayScreenProps) {
  const [gameKey, setGameKey] = useState(0);
  const players = useMemo(() => buildPlayers(setup, metadata.players.min), [setup, metadata.players.min]);
  const createAI = useCallback(() => createWorkerAIRunner(metadata.id), [metadata.id]);
  const { state, dispatch, resign } = useLocalGame({
    definition,
    players,
    createAI: setup.mode === 'ai' ? createAI : undefined,
    gameKey,
  });

  const nameOf = (seat: number) =>
    setup.mode === 'ai'
      ? seat === 0
        ? t('game.player.you')
        : t('game.player.computer')
      : t('game.player.numbered', { number: seat + 1 });

  if (!state?.view) return <Spinner label={t('status.loading')} />;

  const localSeats = setup.mode === 'ai' ? [0] : players.map((player) => player.seat);
  const humanTurn = state.status === 'active' && state.activeSeats.some((seat) => localSeats.includes(seat));
  const canAct = humanTurn && state.pendingActionId === null;
  const Board = renderer.Component;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="me-auto text-2xl font-extrabold">{t(metadata.nameKey)}</h1>
        <Badge>{t('game.badge.offline')}</Badge>
      </div>
      <p data-testid="game-status" className="text-lg font-semibold" aria-live="polite">
        {describeStatus(state, setup.mode, t, nameOf)}
      </p>
      {state.lastRejection && (
        <p role="alert" className="text-destructive">
          {t('game.error.rejected')}
        </p>
      )}
      {state.lastError === 'ai.failed' && <p role="status">{t('game.error.aiFailed')}</p>}
      {state.lastError !== null && state.lastError !== 'ai.failed' && (
        <p role="alert" className="text-destructive">
          {t('game.error.stalled')}
        </p>
      )}
      <Board
        view={state.view}
        seat={setup.mode === 'ai' ? 0 : null}
        players={players.map((player) => ({ ...player, displayName: nameOf(player.seat) }))}
        canAct={canAct}
        pendingActionId={state.pendingActionId}
        recent={state.recent}
        dispatch={dispatch}
        locale={locale}
        direction={direction}
        theme={theme}
        reducedMotion={reducedMotion}
        t={t}
      />
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => setGameKey((key) => key + 1)}>{t('game.newGame')}</Button>
        {state.status === 'active' && (
          <Button variant="secondary" onClick={resign} disabled={!humanTurn}>
            {t('game.resign')}
          </Button>
        )}
        <Button variant="ghost" onClick={onExit}>
          {t('nav.back')}
        </Button>
      </div>
    </div>
  );
}

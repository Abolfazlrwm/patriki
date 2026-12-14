import { GameArt, Medallion, shelfFor } from '@patriki/ui';
import { QuickBar } from '../experience/Expressions';
import { useMatchSound, OutcomeHeading } from '../experience/MatchFeedback';
import {
  DIFFICULTIES,
  type AnyGameDefinition,
  type Difficulty,
  type GameMetadata,
  type GamePlayer,
  type Locale,
  type SeatIndex,
} from '@patriki/game-sdk';
import type { AnyReactGameRenderer, GameModule } from '@patriki/game-sdk/react';
import type { Direction } from '@patriki/i18n';
import type { SessionClientState } from '@patriki/net';
import { Button, Card, cx, SegmentedControl, Spinner } from '@patriki/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Translate } from '../translate';
import { createWorkerAIRunner } from '../ai/worker-runner';
import type { ModeAvailability } from '../games/catalog';
import { minutesLabel, playerCountLabel } from '../games/catalog';
import { useLocalGame, type GameAction } from '../game/useLocalGame';
import { gameModules } from '../games/registry.generated';
import { useGameModule } from '../games/useGameModule';
import type { HistoryEntry, Outcome, ProgressHook } from '../progress';
import { hrefOf } from '../router';

/**
 * Game-agnostic play screen: everything game-specific comes from the generated registry (engine,
 * renderer, strings), so adding a game needs no change here (GAME_SDK.md §13).
 */
export type LocalMode = 'solo' | 'ai' | 'local';

interface Setup {
  readonly mode: LocalMode;
  readonly difficulty: Difficulty;
  readonly seats: number;
  /** Name of the chosen config preset (null: the game's defaults). */
  readonly preset: string | null;
}

export interface GameScreenProps {
  readonly t: Translate;
  readonly gameId: string;
  readonly locale: Locale;
  readonly direction: Direction;
  readonly theme: 'light' | 'dark';
  readonly reducedMotion: boolean;
  readonly availability: ModeAvailability;
  /** Called when a game starts (recently played list). */
  readonly onStart?: (gameId: string) => void;
  /** Called once when an offline game finishes (local statistics). */
  readonly onResult?: (entry: HistoryEntry) => void;
  readonly useProgress: ProgressHook;
}

export function GameScreen(props: GameScreenProps) {
  const module = gameModules.find((candidate) => candidate.metadata.id === props.gameId);
  if (!module) return <Problem t={props.t} message={props.t('error.notFound')} />;
  return <LoadedGameScreen key={module.metadata.id} module={module} {...props} />;
}

export function Problem({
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
          href={hrefOf({ name: 'games' })}
          className="inline-flex min-h-11 items-center rounded-ui px-4 text-info underline"
        >
          {t('nav.games')}
        </a>
      </div>
    </Card>
  );
}

function availableModes(metadata: GameMetadata): readonly LocalMode[] {
  const modes: LocalMode[] = [];
  if (metadata.players.min === 1) modes.push('solo');
  if (metadata.modes.offlineAI) modes.push('ai');
  if (metadata.modes.localMultiplayer) modes.push('local');
  return modes;
}

const stableJson = (value: unknown) => JSON.stringify(value);

function LoadedGameScreen({ module, ...props }: GameScreenProps & { readonly module: GameModule }) {
  const { t, direction, availability } = props;
  const { metadata } = module;
  const { game, retry } = useGameModule(module);
  const record = props.useProgress((store) => store.stats[metadata.id]);
  const modes = availableModes(metadata);
  const [setup, setSetup] = useState<Setup>({
    mode: modes[0] ?? 'ai',
    difficulty: 'medium',
    seats: Math.max(2, metadata.players.min),
    preset: null,
  });
  const [started, setStarted] = useState(false);

  if (game.status === 'loading') return <Spinner label={t('status.loading')} />;
  if (game.status === 'error') return <Problem t={t} message={t('error.loadGame')} onRetry={retry} />;
  if (modes.length === 0) return <Problem t={t} message={t('game.mode.unavailable')} />;

  const presets = Object.entries(game.definition.config.presets ?? {});
  const defaultPreset =
    presets.find(([, value]) => stableJson(value) === stableJson(game.definition.config.defaults))?.[0] ??
    null;
  const preset = setup.preset ?? defaultPreset;
  const config = preset === null ? undefined : game.definition.config.presets?.[preset];

  if (started) {
    return (
      <PlayScreen
        {...props}
        metadata={metadata}
        definition={game.definition}
        renderer={game.renderer}
        setup={setup}
        config={config}
        onExit={() => setStarted(false)}
      />
    );
  }

  // Seats for games with opponents; solo games always have exactly one seat.
  const minSeats = Math.max(2, metadata.players.min);
  const seatOptions =
    setup.mode === 'solo'
      ? []
      : Array.from(
          { length: Math.max(0, metadata.players.max - minSeats + 1) },
          (_, index) => minSeats + index,
        );
  const onlineHere = metadata.modes.online && availability.online;
  return (
    <div className="space-y-6">
      <div className="game-dossier" data-shelf={shelfFor(metadata.id)}>
        <GameArt id={metadata.id} />
        <div className="space-y-1">
          <div className="eyebrow">{t('pavilion.detail')}</div>
          <a href={hrefOf({ name: 'games' })} className="text-sm text-primary underline">
            {t('nav.allGames')}
          </a>
          <h1 className="text-3xl font-extrabold">{t(metadata.nameKey)}</h1>
          <p className="text-muted-foreground">
            {playerCountLabel(metadata, t)} · {minutesLabel(metadata, t)}
          </p>
        </div>
      </div>
      <Card className="space-y-5">
        <h2 className="text-xl font-bold">{t('game.mode.title')}</h2>
        <SegmentedControl<LocalMode>
          name="mode"
          label={t('game.mode.title')}
          direction={direction}
          value={setup.mode}
          onChange={(mode) => setSetup({ ...setup, mode })}
          options={modes.map((mode) => ({
            value: mode,
            label: t(
              metadata.players.max > 2 && mode === 'local' ? 'game.mode.localGroup' : `game.mode.${mode}`,
            ),
          }))}
        />
        {seatOptions.length > 1 && (
          <div className="space-y-2">
            <h3 className="font-semibold">{t('game.players')}</h3>
            <SegmentedControl<string>
              name="seats"
              label={t('game.players')}
              direction={direction}
              value={String(setup.seats)}
              onChange={(value) => setSetup({ ...setup, seats: Number(value) })}
              options={seatOptions.map((count) => ({
                value: String(count),
                label: t('game.players.count', { count }),
              }))}
            />
          </div>
        )}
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
        {presets.length > 0 && preset !== null && (
          <div className="space-y-2">
            <h3 className="font-semibold">{t('game.variant')}</h3>
            <SegmentedControl<string>
              name="preset"
              label={t('game.variant')}
              direction={direction}
              value={preset}
              onChange={(value) => setSetup({ ...setup, preset: value })}
              options={presets.map(([name]) => ({ value: name, label: t(`${metadata.id}.preset.${name}`) }))}
            />
          </div>
        )}
        {setup.mode === 'local' && metadata.hiddenInformation && (
          <p className="rounded-ui bg-surface-raised p-3 text-sm">{t('game.privacy.notice')}</p>
        )}
        {record && record.played > 0 && (
          <p className="text-sm text-muted-foreground" data-testid="game-record">
            {t('progress.record', {
              played: record.played,
              won: record.won,
              lost: record.lost,
              drawn: record.drawn,
            })}
            {record.best !== null && ` · ${t('progress.best', { score: record.best })}`}
          </p>
        )}
        <details className="rounded-ui bg-surface-raised p-3">
          <summary className="cursor-pointer font-semibold">{t('game.rules')}</summary>
          <p className="mt-2 text-muted-foreground">{t(metadata.rulesKey)}</p>
        </details>
        <div className="flex flex-wrap gap-3">
          <Button
            size="lg"
            data-testid="start-game"
            onClick={() => {
              props.onStart?.(metadata.id);
              setStarted(true);
            }}
          >
            {t('game.start')}
          </Button>
          {metadata.modes.lan && availability.lan && (
            <a
              href={hrefOf({ name: 'lan', gameId: metadata.id })}
              data-testid="play-lan"
              className="inline-flex min-h-12 items-center rounded-ui border border-input px-6 text-lg font-semibold hover:bg-surface-raised"
            >
              {t('lan.create')}
            </a>
          )}
          {onlineHere && (
            <a
              href={hrefOf({ name: 'online', gameId: metadata.id })}
              data-testid="play-online"
              className="inline-flex min-h-12 items-center rounded-ui border border-input px-6 text-lg font-semibold hover:bg-surface-raised"
            >
              {t('game.mode.online')}
            </a>
          )}
        </div>
      </Card>
    </div>
  );
}

/**
 * How a finished offline game counts in the local statistics: solo games by their own win flag and
 * score, games against the computer from seat 0's placement, and local multiplayer only as played.
 * Aborted games are not counted.
 */
export function localOutcome(
  state: SessionClientState<unknown>,
  mode: LocalMode,
): { readonly outcome: Outcome; readonly score: number | null } | null {
  const { result } = state;
  if (!result || result.outcome === 'aborted') return null;
  if (mode === 'local') return { outcome: 'played', score: null };
  if (mode === 'solo') {
    const score = result.stats?.['score'];
    return {
      outcome: result.stats?.['won'] === true ? 'won' : 'lost',
      score: typeof score === 'number' ? score : null,
    };
  }
  if (result.outcome === 'draw') return { outcome: 'draw', score: null };
  const mine = result.placements.find((placement) => placement.seat === 0);
  return { outcome: mine?.rank === 1 ? 'won' : 'lost', score: null };
}

/** Seats for an offline game. Display names here are placeholders; the UI shows localized names. */
function buildPlayers(setup: Setup): readonly GamePlayer[] {
  const seats = setup.mode === 'solo' ? 1 : setup.seats;
  return Array.from({ length: seats }, (_, seat): GamePlayer => {
    if (setup.mode === 'ai' && seat > 0) {
      return { seat, ref: `ai:${seat}`, kind: 'ai', displayName: 'computer', aiDifficulty: setup.difficulty };
    }
    return { seat, ref: `local:player-${seat + 1}`, kind: 'human', displayName: `player-${seat + 1}` };
  });
}

export function resultText(
  state: SessionClientState<unknown>,
  t: Translate,
  nameOf: (seat: number) => string,
  youSeat: number | null,
): string {
  const { result } = state;
  if (!result || result.outcome === 'aborted') return t('game.result.aborted');
  // Single-player games describe their own outcome (solved, cleared, stuck...).
  if (state.players.length === 1) return t(result.reasonKey);
  if (result.outcome === 'draw') return t('game.result.draw');
  if (result.reasonKey === 'core.resign') {
    const resigned = result.placements.find((placement) => placement.rank > 1)?.seat ?? 0;
    return resigned === youSeat
      ? t('game.result.youResigned')
      : t('game.result.resign', { player: nameOf(resigned) });
  }
  const winners = result.placements.filter((placement) => placement.rank === 1);
  const winner = winners[0]?.seat ?? 0;
  if (winners.length > 1)
    return t('game.result.shared', {
      players: winners.map((w) => nameOf(w.seat)).join(t('game.list.separator')),
    });
  if (youSeat !== null)
    return winner === youSeat
      ? t('game.result.youWin')
      : t('game.result.youLose', { player: nameOf(winner) });
  return t('game.result.win', { player: nameOf(winner) });
}

/** The game's own explanation of the result (for example "Gammon!"), when it has one. */
export function reasonText(
  state: SessionClientState<unknown>,
  t: Translate,
  gameId: string,
  nameOf: (seat: number) => string,
): string | null {
  const result = state.result;
  if (!result) return null;
  const key = result.reasonKey;
  if (state.players.length === 1) {
    const score = state.result?.stats?.['score'];
    return typeof score === 'number' ? t('game.result.score', { score }) : null;
  }
  if (!key.startsWith(`${gameId}.`)) return null;
  const details: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(result.stats ?? {})) {
    if (typeof value === 'number') details[name] = value;
  }
  // A finished board has no active seat. Name only the winner(s) from the
  // authority's placements, using the same labels as the result headline.
  if (result.outcome === 'decisive') {
    const winners = result.placements.filter((p) => p.rank === 1);
    if (winners.length) details['player'] = winners.map((p) => nameOf(p.seat)).join(t('game.list.separator'));
  }
  return t(key, details);
}

interface PlayScreenProps extends GameScreenProps {
  readonly metadata: GameMetadata;
  readonly definition: AnyGameDefinition;
  readonly renderer: AnyReactGameRenderer;
  readonly setup: Setup;
  readonly config: unknown;
  readonly onExit: () => void;
}

/** Player chips with the turn indicator, shared by local and online games. */
export function PlayerStrip({
  names,
  active,
  disconnected = [],
  t,
}: {
  readonly names: readonly string[];
  readonly active: readonly number[];
  readonly disconnected?: readonly number[];
  readonly t: Translate;
}) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label={t('game.players')} data-testid="player-strip">
      {names.map((name, seat) => {
        const isActive = active.includes(seat);
        return (
          <li
            key={seat}
            aria-current={isActive ? 'true' : undefined}
            className={cx(
              'progress-player flex min-h-10 items-center gap-2 rounded-full border px-3 font-semibold',
              isActive ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-surface',
            )}
          >
            <Medallion kind={['sun', 'moon', 'leaf', 'star'][seat % 4] ?? 'sun'} />
            <bdi>{name}</bdi>
            {isActive && <span className="text-sm">· {t('game.turn.short')}</span>}
            {disconnected.includes(seat) && (
              <span className="text-sm">· {t('online.player.disconnected')}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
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
  config,
  onExit,
  onResult,
}: PlayScreenProps) {
  const [gameKey, setGameKey] = useState(0);
  const players = useMemo(() => buildPlayers(setup), [setup]);
  const createAI = useCallback(() => createWorkerAIRunner(metadata.id), [metadata.id]);
  const seatViews = setup.mode === 'local' && metadata.hiddenInformation;
  const { state, seatStates, dispatch, resign } = useLocalGame({
    definition,
    players,
    config,
    createAI: setup.mode === 'ai' ? createAI : undefined,
    seatViews,
    gameKey,
  });
  // Hidden-information pass-and-play: the seat whose private view is on screen (null: hand-over screen).
  // Tied to the game key, so a new game always starts behind the hand-over screen.
  const [shownFor, setShownFor] = useState<{ readonly gameKey: number; readonly seat: SeatIndex } | null>(
    null,
  );
  const shownSeat = shownFor?.gameKey === gameKey ? shownFor.seat : null;
  const setShownSeat = (seat: SeatIndex) => setShownFor({ gameKey, seat });
  const resultRef = useRef<HTMLDivElement>(null);
  const finished = state?.status !== undefined && state.status !== 'active';
  useEffect(() => {
    if (finished) resultRef.current?.focus();
  }, [finished]);
  // A rematch changes the React key before the next authority has published a view.
  // Do not credit the previous terminal snapshot to this in-flight round.
  const recordedSession = useRef<string | null>(null);
  useEffect(() => {
    if (!finished || !state || recordedSession.current === state.sessionId) return;
    recordedSession.current = state.sessionId;
    const counted = localOutcome(state, setup.mode);
    if (counted) onResult?.({ gameId: metadata.id, mode: setup.mode, ...counted, at: Date.now() });
  }, [finished, state, setup.mode, metadata.id, onResult]);

  const computers = players.filter((player) => player.kind === 'ai').length;
  const nameOf = (seat: number) => {
    if (setup.mode === 'solo') return t('game.player.you');
    if (setup.mode === 'ai') {
      if (seat === 0) return t('game.player.you');
      return computers > 1 ? t('game.player.computerNumbered', { number: seat }) : t('game.player.computer');
    }
    return t('game.player.numbered', { number: seat + 1 });
  };
  const names = players.map((player) => nameOf(player.seat));

  useMatchSound(metadata.id, state, setup.mode === 'ai' ? 0 : null, !seatViews || shownSeat !== null);
  if (!state?.view) return <Spinner label={t('status.loading')} />;

  const humanSeats = players.filter((player) => player.kind === 'human').map((player) => player.seat);
  const activeHuman = state.activeSeats.find((seat) => humanSeats.includes(seat));
  const nextSeat = activeHuman ?? null;
  const needsHandover = seatViews && state.status === 'active' && nextSeat !== null && shownSeat !== nextSeat;
  const viewSeat = seatViews ? (shownSeat ?? nextSeat ?? 0) : null;
  const shown = seatViews && viewSeat !== null ? (seatStates.get(viewSeat) ?? state) : state;
  const humanTurn = state.status === 'active' && activeHuman !== undefined;
  const canAct =
    humanTurn &&
    shown.pendingActionId === null &&
    (!seatViews || (viewSeat !== null && shown.activeSeats.includes(viewSeat)));
  const actingSeat = seatViews ? (viewSeat ?? undefined) : undefined;
  const detail = finished ? reasonText(state, t, metadata.id, nameOf) : null;
  const Board = renderer.Component;
  const twoPlayers = players.length === 2;

  let status: string;
  if (state.status !== 'active') status = resultText(state, t, nameOf, setup.mode === 'ai' ? 0 : null);
  else if (activeHuman === undefined) status = t('game.turn.ai');
  else if (setup.mode === 'solo') status = t('game.turn.solo');
  else if (setup.mode === 'ai' && players.length === 2) status = t('game.turn.you');
  else status = t('game.turn.player', { player: nameOf(activeHuman) });

  return (
    <div className="match-table space-y-4" data-shelf={shelfFor(metadata.id)}>
      <div className="game-face flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold">{t(metadata.nameKey)}</h1>
        <div className="me-auto">
          {players.length > 1 && <PlayerStrip names={names} active={state.activeSeats} t={t} />}
        </div>
        <span className="mode-chip" data-mode={setup.mode}>
          {t(`catalog.mode.${setup.mode === 'solo' ? 'solo' : setup.mode}`)}
        </span>
        <QuickBar t={t} />
      </div>
      <p data-testid="game-status" className="text-lg font-semibold" aria-live="polite">
        {status}
      </p>
      {shown.lastRejection && (
        <p role="alert" className="text-destructive">
          {t(
            shown.lastRejection.code.startsWith(`${metadata.id}.`)
              ? shown.lastRejection.code
              : 'game.error.rejected',
          )}
        </p>
      )}
      {state.lastError === 'ai.failed' && <p role="status">{t('game.error.aiFailed')}</p>}
      {state.lastError !== null && state.lastError !== 'ai.failed' && (
        <p role="alert" className="text-destructive">
          {t('game.error.stalled')}
        </p>
      )}
      {needsHandover ? (
        <Card className="space-y-4 text-center" data-testid="handover">
          <h2 className="text-2xl font-bold">{t('game.handover.title', { player: nameOf(nextSeat) })}</h2>
          <p className="text-muted-foreground">{t('game.handover.body')}</p>
          <Button size="lg" data-testid="handover-ready" onClick={() => setShownSeat(nextSeat)}>
            {t('game.handover.ready', { player: nameOf(nextSeat) })}
          </Button>
        </Card>
      ) : (
        shown.view !== null && (
          <Board
            view={shown.view}
            seat={setup.mode === 'ai' ? 0 : viewSeat}
            players={players.map((player) => ({ ...player, displayName: nameOf(player.seat) }))}
            canAct={canAct}
            pendingActionId={shown.pendingActionId}
            recent={shown.recent}
            dispatch={(action: GameAction) => dispatch(action, actingSeat)}
            locale={locale}
            direction={direction}
            theme={theme}
            reducedMotion={reducedMotion}
            t={t}
          />
        )
      )}
      {finished && (
        <div ref={resultRef} tabIndex={-1} data-testid="result-panel">
          <Card className="match-result space-y-3 border-primary">
            <OutcomeHeading state={state} seat={setup.mode === 'ai' ? 0 : null} title={status} t={t} />
            <QuickBar t={t} />
            {detail && <p className="text-muted-foreground">{detail}</p>}
            <div className="flex flex-wrap gap-3">
              <Button data-testid="play-again" onClick={() => setGameKey((key) => key + 1)}>
                {t('game.playAgain')}
              </Button>
              <Button variant="secondary" onClick={onExit} data-testid="change-settings">
                {t('game.changeSettings')}
              </Button>
              <a
                href={hrefOf({ name: 'games' })}
                className="inline-flex min-h-11 items-center rounded-ui px-4 text-primary underline"
              >
                {t('nav.allGames')}
              </a>
            </div>
          </Card>
        </div>
      )}
      {!finished && (
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => setGameKey((key) => key + 1)} data-testid="new-game">
            {t('game.newGame')}
          </Button>
          {twoPlayers && (
            <Button
              variant="secondary"
              data-testid="resign"
              onClick={() => resign(actingSeat)}
              disabled={!humanTurn || needsHandover}
            >
              {t('game.resign')}
            </Button>
          )}
          <Button variant="ghost" onClick={onExit} data-testid="exit-game">
            {t('game.exit')}
          </Button>
        </div>
      )}
    </div>
  );
}

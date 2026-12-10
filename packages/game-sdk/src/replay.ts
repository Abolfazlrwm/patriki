import { GameSdkError } from './errors.js';
import { createSession, type GameSession } from './session.js';
import type {
  EpochMs,
  GameDefinition,
  GameEvent,
  GamePlayer,
  GameReplay,
  JsonValue,
  RecordedAction,
  RngSeed,
} from './types.js';

/** Seed used to replay games without randomness when no seed was recorded. */
export const NO_RANDOMNESS_SEED: RngSeed = '0'.repeat(64);

export interface ReplayInput {
  readonly sessionId: string;
  readonly config: JsonValue;
  readonly players: readonly GamePlayer[];
  readonly seed?: RngSeed;
  readonly startedAt: EpochMs;
  readonly actions: readonly RecordedAction[];
}

export interface ReplayOutcome<C, S, A, V, E extends GameEvent> {
  readonly session: GameSession<C, S, A, V, E>;
  readonly finalStateHash: string;
}

/**
 * Rebuilds a session by re-submitting the recorded actions in order. Throws when any action is
 * rejected, which means the log, the seed or the engine version does not match.
 */
export function replayActions<C, S, A, V, E extends GameEvent>(
  definition: GameDefinition<C, S, A, V, E>,
  input: ReplayInput,
): ReplayOutcome<C, S, A, V, E> {
  const seed = input.seed ?? (definition.metadata.randomness === 'none' ? NO_RANDOMNESS_SEED : undefined);
  if (seed === undefined) {
    throw new GameSdkError(
      'replay.seed-required',
      `${definition.metadata.id} uses randomness; the seed is required`,
    );
  }
  const session = createSession({
    id: input.sessionId,
    definition,
    config: input.config,
    players: input.players,
    seed,
    now: input.startedAt,
  });
  for (const recorded of input.actions) {
    const outcome = session.submit(
      {
        sessionId: input.sessionId,
        actionId: recorded.actionId,
        baseSeq: recorded.seq - 1,
        action: recorded.action,
      },
      recorded.seat,
      recorded.at,
    );
    if (outcome.status !== 'accepted' || outcome.seq !== recorded.seq) {
      throw new GameSdkError('replay.diverged', `Replay diverged at seq ${recorded.seq} (${outcome.status})`);
    }
  }
  return { session, finalStateHash: session.stateHash() };
}

export interface ReplayMetadata {
  readonly mode: GameReplay['mode'];
  readonly verified: boolean;
  readonly startedAt: EpochMs;
  readonly seed?: RngSeed;
  readonly seedCommitment?: string;
}

/** Exports a finished or running session as a portable replay (GAME_SDK.md §11). */
export function createReplay<C, S, A, V, E extends GameEvent>(
  session: GameSession<C, S, A, V, E>,
  meta: ReplayMetadata,
): GameReplay {
  const { metadata, serializer } = session.definition;
  return {
    format: 'patriki-replay',
    formatVersion: 1,
    gameId: metadata.id,
    engineVersion: metadata.engineVersion,
    stateVersion: serializer.stateVersion,
    sessionId: session.id,
    mode: meta.mode,
    verified: meta.verified,
    config: session.snapshot().config,
    players: session.players,
    ...(meta.seedCommitment === undefined ? {} : { seedCommitment: meta.seedCommitment }),
    ...(meta.seed === undefined ? {} : { seed: meta.seed }),
    startedAt: meta.startedAt,
    actions: session.actionLog,
    finalStateHash: session.stateHash(),
    result: session.result,
  };
}

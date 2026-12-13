import { useEffect, useRef } from 'react';
import type { SessionClientState } from '@patriki/net';
import { ResultSeal } from '@patriki/ui';
import { audio, type Sound } from './audio';
import type { Translate } from '../translate';

const sounds: Readonly<Record<string, Sound>> = {
  'disc.dropped': 'drop',
  'mark.placed': 'puzzle',
  'disc.placed': 'flip',
  'stone.placed': 'move',
  'stones.swapped': 'flip',
  'piece.moved': 'move',
  'checker.moved': 'move',
  'dice.rolled': 'roll',
  'die.rolled': 'roll',
  'token.moved': 'move',
  'card.drawn': 'deal',
  'stock.drawn': 'deal',
  'cards.passed': 'deal',
  'cards.exchanged': 'deal',
  'card.played': 'card',
  'cards.moved': 'card',
  'cards.collected': 'score',
  'hand.scored': 'score',
  'trick.won': 'score',
  'tile.played': 'move',
  'tile.drawn': 'deal',
  'shot.fired': 'impact',
  'fleet.shuffled': 'deal',
  'player.ready': 'join',
  'line.drawn': 'puzzle',
  'word.set': 'begin',
  'letter.guessed': 'puzzle',
  'seeds.sown': 'roll',
  'guess.scored': 'puzzle',
  'code.set': 'begin',
  'card.flipped': 'flip',
  'pair.found': 'score',
  'pair.missed': 'move',
  'tiles.slid': 'move',
  'tile.spawned': 'puzzle',
  'cells.revealed': 'puzzle',
  'flag.toggled': 'tap',
  'mine.hit': 'impact',
  'objects.taken': 'move',
  'pawn.moved': 'move',
  'wall.placed': 'drop',
  'round.revealed': 'flip',
  'digit.placed': 'puzzle',
  'digit.cleared': 'move',
  'brick.hit': 'impact',
  'ball.lost': 'lose',
  'level.cleared': 'score',
  'apple.eaten': 'score',
  'snake.crashed': 'impact',
  'round.won': 'score',
  'round.drawn': 'draw',
};
export function cueFor(type: string, data: unknown): Sound | null {
  if (data && typeof data === 'object') {
    if ('check' in data && data.check === true) return 'check';
    if (
      ('capture' in data && data.capture === true) ||
      ('captured' in data &&
        (Array.isArray(data.captured)
          ? data.captured.length > 0
          : typeof data.captured === 'number' && data.captured > 0)) ||
      ('hit' in data && data.hit === true && type === 'checker.moved')
    )
      return 'capture';
    if ('crowned' in data && data.crowned === true) return 'score';
  }
  return sounds[type] ?? null;
}
export function resultTone(
  state: SessionClientState<unknown>,
  seat: number | null,
): 'win' | 'loss' | 'draw' | 'end' {
  if (!state.result || state.result.outcome === 'aborted') return 'end';
  if (state.result.outcome === 'draw') return 'draw';
  if (state.players.length === 1) return state.result.stats?.['won'] === true ? 'win' : 'loss';
  if (seat === null) return 'win'; // a shared-device winner, not a loss attributed to the other player
  return state.result.placements.some((p) => p.seat === seat && p.rank === 1) ? 'win' : 'loss';
}
/** Consume only a freshly committed batch, never a click, replay, hidden hand or unapproved result. */
export function useMatchSound(
  game: string,
  state: SessionClientState<unknown> | null | undefined,
  seat: number | null,
  visible = true,
) {
  const owner = state?.sessionId;
  const finished = state?.status !== 'active';
  const rejected = useRef<string | null>(null);
  // The match screen can outlive its session ID: a rematch or reconnect may
  // briefly yield no state. Only leaving the screen should start the home theme.
  const lastOwner = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!owner) return;
    lastOwner.current = owner;
    audio.match(game, owner, finished);
  }, [game, owner, finished]);
  useEffect(
    () => () => {
      if (lastOwner.current) audio.leave(lastOwner.current);
    },
    [],
  );
  useEffect(() => {
    if (!state || state.phase !== 'joined') return;
    const latest = state.recent.at(-1);
    let sound: Sound | null = null;
    if (visible && latest?.seq === state.seq) {
      for (const event of latest.events) {
        const cue = cueFor(event.type, event['data']);
        if (cue) sound = cue;
      }
    }
    const tone = finished ? resultTone(state, seat) : null;
    const ending = tone === 'loss' ? 'lose' : tone === 'end' ? null : tone;
    audio.committed(state.sessionId, state.seq, sound, ending, latest?.seq === state.seq && visible);
    const id = state.lastRejection?.actionId;
    if (id && id !== rejected.current) {
      rejected.current = id;
      audio.play('reject');
    }
  }, [state, finished, seat, visible]);
}
export function OutcomeHeading({
  state,
  seat,
  title,
  t,
}: {
  state: SessionClientState<unknown>;
  seat: number | null;
  title: string;
  t: Translate;
}) {
  const tone = resultTone(state, seat);
  return (
    <div className="result-heading">
      <ResultSeal tone={tone} />
      <div>
        <div className="eyebrow text-muted-foreground">{t('pavilion.summary')}</div>
        <h2 className="text-2xl font-extrabold">{title}</h2>
      </div>
      {tone === 'win' && (
        <span aria-hidden="true" className="result-sparks">
          {Array.from({ length: 8 }, (_, index) => (
            <i key={index} style={{ animationDelay: `${index * 25}ms` }} />
          ))}
        </span>
      )}
    </div>
  );
}

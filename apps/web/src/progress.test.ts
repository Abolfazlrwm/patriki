import { describe, expect, it } from 'vitest';
import { EMPTY_PROGRESS, parseProgress, withResult } from './progress';

const known = new Set(['chess', 'snake']);

describe('local progress', () => {
  it('parses stored progress defensively and drops unknown games', () => {
    expect(parseProgress(null, known)).toEqual(EMPTY_PROGRESS);
    expect(parseProgress('not json', known)).toEqual(EMPTY_PROGRESS);
    expect(parseProgress('[]', known)).toEqual(EMPTY_PROGRESS);
    const parsed = parseProgress(
      JSON.stringify({
        favorites: ['chess', 'chess', 'gone', 3],
        stats: { chess: { played: 2, won: 1, lost: -1, drawn: 'x', best: null }, gone: { played: 1 } },
        history: [
          { gameId: 'snake', mode: 'solo', outcome: 'lost', score: 40, at: 1 },
          { gameId: 'snake', mode: 'online', outcome: 'won', score: null, at: 2 },
          { gameId: 'gone', mode: 'ai', outcome: 'won', score: null, at: 3 },
        ],
      }),
      known,
    );
    expect(parsed.favorites).toEqual(['chess']);
    expect(parsed.stats).toEqual({ chess: { played: 2, won: 1, lost: 0, drawn: 0, best: null } });
    expect(parsed.history).toEqual([{ gameId: 'snake', mode: 'solo', outcome: 'lost', score: 40, at: 1 }]);
  });

  it('counts results and keeps the best score', () => {
    let progress = withResult(EMPTY_PROGRESS, {
      gameId: 'snake',
      mode: 'solo',
      outcome: 'lost',
      score: 40,
      at: 1,
    });
    progress = withResult(progress, { gameId: 'snake', mode: 'solo', outcome: 'won', score: 210, at: 2 });
    progress = withResult(progress, { gameId: 'snake', mode: 'solo', outcome: 'lost', score: 90, at: 3 });
    progress = withResult(progress, {
      gameId: 'chess',
      mode: 'local',
      outcome: 'played',
      score: null,
      at: 4,
    });
    expect(progress.stats['snake']).toEqual({ played: 3, won: 1, lost: 2, drawn: 0, best: 210 });
    expect(progress.stats['chess']).toEqual({ played: 1, won: 0, lost: 0, drawn: 0, best: null });
    expect(progress.history.map((entry) => entry.at)).toEqual([4, 3, 2, 1]);
  });
});

import { useState } from 'react';
import { Card, Medallion, Spinner } from '@patriki/ui';
import type { GameStats } from '../progress';
import type { Translate } from '../translate';
import { apiRequest } from '../online/api';

/** Local milestones describe only the existing device record, not a verified account award. */
export function localMilestones(stats: Readonly<Record<string, GameStats>>) {
  const entries = Object.values(stats).filter((stat) => stat.played > 0);
  return [
    { name: 'first', icon: 'sun', value: entries.reduce((n, stat) => n + stat.played, 0), target: 1 },
    { name: 'explore', icon: 'leaf', value: entries.length, target: 5 },
    { name: 'wins', icon: 'star', value: entries.reduce((n, stat) => n + stat.won, 0), target: 3 },
  ];
}
export function Milestones({ stats, t }: { stats: Readonly<Record<string, GameStats>>; t: Translate }) {
  return (
    <div className="milestone-set">
      <h3 className="font-bold">{t('pavilion.milestones')}</h3>
      <ul className="milestone-grid">
        {localMilestones(stats).map((item) => {
          const complete = item.value >= item.target;
          return (
            <li key={item.name} data-complete={complete}>
              <Medallion kind={item.icon} />
              <div className="min-w-0">
                <strong>{t(`pavilion.milestone.${item.name}`)}</strong>
                <p>
                  {complete
                    ? t('pavilion.reached')
                    : t('pavilion.milestone.progress', { value: item.value, target: item.target })}
                </p>
                <progress
                  value={Math.min(item.value, item.target)}
                  max={item.target}
                  aria-label={t(`pavilion.milestone.${item.name}`)}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
interface Entry {
  rank: number;
  displayName: string;
  rating: number;
  gamesPlayed: number;
  rd: number;
}
function entry(value: unknown): value is Entry {
  return (
    typeof value === 'object' &&
    value !== null &&
    'displayName' in value &&
    typeof value.displayName === 'string' &&
    'rank' in value &&
    Number.isSafeInteger(value.rank) &&
    'rating' in value &&
    Number.isSafeInteger(value.rating) &&
    'gamesPlayed' in value &&
    Number.isSafeInteger(value.gamesPlayed) &&
    'rd' in value &&
    Number.isSafeInteger(value.rd)
  );
}
export function readStandings(value: unknown): Entry[] | null {
  if (
    !value ||
    typeof value !== 'object' ||
    !('pool' in value) ||
    value.pool !== 'connect-four' ||
    !('entries' in value) ||
    !Array.isArray(value.entries)
  )
    return null;
  const entries: unknown[] = value.entries;
  return entries.length <= 50 && entries.every(entry) ? entries : null;
}
/** Only requested on explicit expansion. Ranking and eligibility belong entirely to the API. */
export function TableRanks({ t }: { t: Translate }) {
  const [rows, setRows] = useState<Entry[] | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'unavailable'>('idle');
  async function load() {
    if (status === 'loading') return;
    setStatus('loading');
    try {
      const response = await apiRequest<unknown>('/leaderboards/connect-four');
      const entries = readStandings(response.body);
      if (!entries) throw new Error('Unavailable');
      setRows(entries);
      setStatus('ready');
    } catch {
      setStatus('unavailable');
    }
  }
  return (
    <Card className="rank-board" data-testid="rank-board">
      <details
        onToggle={(event) => {
          if (event.currentTarget.open && status === 'idle') void load();
        }}
      >
        <summary className="cursor-pointer font-bold">{t('pavilion.ranks')}</summary>
        <p className="my-2 text-sm text-muted-foreground">{t('pavilion.rankHelp')}</p>
        {status === 'loading' && <Spinner label={t('status.loading')} />}
        {status === 'unavailable' && <p role="alert">{t('online.error.unreachable')}</p>}
        {status === 'ready' && rows?.length === 0 && (
          <p className="pavilion-empty">{t('pavilion.noRanks')}</p>
        )}
        {status === 'ready' && rows && rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-start">
              <thead>
                <tr>
                  {['place', 'name', 'rating', 'played', 'deviation'].map((key) => (
                    <th key={key} scope="col">
                      {t(`pavilion.rank.${key}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.rank}>
                    <td>{t('pavilion.number', { n: row.rank })}</td>
                    <th scope="row">
                      <bdi>{row.displayName}</bdi>
                    </th>
                    {[row.rating, row.gamesPlayed, row.rd].map((n, index) => (
                      <td key={index}>{t('pavilion.number', { n })}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {status !== 'loading' && (
          <button
            type="button"
            className="mt-2 min-h-11 font-bold text-primary underline"
            onClick={() => void load()}
          >
            {t('pavilion.rankReload')}
          </button>
        )}
      </details>
    </Card>
  );
}

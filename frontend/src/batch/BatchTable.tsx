import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Scale } from 'lucide-react';
import { VerdictTag } from '../ui/VerdictTag';
import type { Account } from './useBatch';

type Key = 'row' | 'handle' | 'platform' | 'verdict' | 'score' | 'confidence';

const RANK = { FAKE: 2, SUSPICIOUS: 1, REAL: 0 };

const VALUE: Record<Key, (a: Account) => number | string> = {
  row: (a) => a.id,
  handle: (a) => a.handle.toLowerCase(),
  platform: (a) => a.platform,
  verdict: (a) => (a.score ? RANK[a.score.classification] : -1),
  score: (a) => a.score?.risk_score ?? -1,
  confidence: (a) => a.score?.confidence ?? -1,
};

const COLUMNS: ReadonlyArray<[Key, string]> = [
  ['row', 'Row'], ['handle', 'Account'], ['platform', 'Model'], ['verdict', 'Verdict'], ['score', 'Risk score'], ['confidence', 'Confidence'],
];

export function BatchTable({ accounts, selected, opened, opening, onPick, onOpenCase }: {
  accounts: ReadonlyArray<Account>;
  selected?: number;
  opened: ReadonlyMap<number, string>;
  opening: ReadonlySet<number>;
  onPick: (id: number) => void;
  onOpenCase: (account: Account) => void;
}) {
  const [sort, setSort] = useState<{ key: Key; up: boolean }>({ key: 'row', up: true });
  const value = VALUE[sort.key];
  const rows = [...accounts].sort((a, b) => {
    // Rows the API couldn't score stay at the bottom whichever way the column runs.
    const failed = Number(Boolean(a.error)) - Number(Boolean(b.error));
    if (failed) { return failed; }
    const [x, y] = [value(a), value(b)];
    const order = x < y ? -1 : x > y ? 1 : 0;
    return sort.up ? order : -order;
  });

  return (
    <div className="table-wrap">
      <table className="table batch-table">
        <thead>
          <tr>
            {COLUMNS.map(([key, label]) => (
              <th key={key} data-col={key} aria-sort={sort.key === key ? (sort.up ? 'ascending' : 'descending') : undefined}>
                {/* Numbers and verdicts start with the biggest first, text with A. */}
                <button type="button" onClick={() => setSort(sort.key === key ? { key, up: !sort.up } : { key, up: key === 'row' || key === 'handle' || key === 'platform' })}>
                  {label}
                  {sort.key === key && (sort.up ? <ArrowUp size={14} aria-hidden="true" /> : <ArrowDown size={14} aria-hidden="true" />)}
                </button>
              </th>
            ))}
            <th>Case</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.id} data-selected={a.id === selected}>
              <td data-col="row" className="tnum muted">{a.id + 1}</td>
              <td data-col="handle"><button type="button" className="handle" onClick={() => onPick(a.id)}>{a.handle}</button></td>
              {a.score ? (
                <>
                  <td data-col="platform">{a.platform === 'twitter' ? 'X' : 'Meta'}</td>
                  <td data-col="verdict"><VerdictTag classification={a.score.classification} /></td>
                  <td data-col="score" className="tnum">{a.score.risk_score.toFixed(1)}</td>
                  <td data-col="confidence" className="tnum">{Math.round(a.score.confidence * 100)}%</td>
                </>
              ) : (
                // One cell per column, not a colSpan: narrow screens hide some columns.
                <>
                  <td data-col="platform" />
                  <td data-col="verdict">Not scored<small className="muted">{a.error}</small></td>
                  <td data-col="score" />
                  <td data-col="confidence" />
                </>
              )}
              <td>
                {a.score && a.score.classification !== 'REAL' && (
                  <button type="button" className="btn btn-s" aria-label={opened.has(a.id) ? `Case opened for ${a.handle}` : `Open a case for ${a.handle}`} disabled={opened.has(a.id) || opening.has(a.id)} onClick={() => onOpenCase(a)}>
                    {opened.has(a.id) ? <Check size={14} /> : <Scale size={14} />}<span>{opened.has(a.id) ? 'Opened' : 'Open case'}</span>
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

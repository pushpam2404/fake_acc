import { useCallback, useState, useSyncExternalStore } from 'react';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { EmptyState } from '../ui/States';
import { Toasts } from '../ui/Toast';
import { VERDICTS } from '../ui/verdict';
import { BatchTable } from './BatchTable';
import { Detail } from './Detail';
import { Field } from './Field';
import type { Account, Batch } from './useBatch';

type Filter = 'ALL' | keyof typeof VERDICTS | 'FAILED';

const FILTERS: ReadonlyArray<Filter> = ['ALL', 'FAKE', 'SUSPICIOUS', 'REAL', 'FAILED'];
const matches = (a: Account, f: Filter) => f === 'ALL' || (f === 'FAILED' ? Boolean(a.error) : a.score?.classification === f);
const risk = (a: Account) => a.score?.risk_score ?? -1;
const label = (f: Filter) => (f === 'ALL' ? 'All' : f === 'FAILED' ? 'Not scored' : VERDICTS[f].label);

const WIDE = '(min-width: 961px)';
const subscribe = (notify: () => void) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
};

export function Results({ batch, onCases }: { batch: Batch; onCases: () => void }) {
  const { accounts, aligned, opened, opening, toasts, openCase } = batch;
  const [filter, setFilter] = useState<Filter>('ALL');
  const [view, setView] = useState<'field' | 'table'>('field');
  const [picked, setPicked] = useState<number | null>(null);
  const wide = useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches);
  const pick = useCallback((id: number) => setPicked(id), []);

  if (accounts.length === 0) {
    return <EmptyState title="No rows to score">The file reached the API, but it found no accounts in it. Check that there are rows under the header.</EmptyState>;
  }

  const count = (f: Filter) => accounts.filter((a) => matches(a, f)).length;
  const failed = count('FAILED');
  const flagged = count('FAKE') + count('SUSPICIOUS');
  const visible = accounts.filter((a) => matches(a, filter));
  // Side by side there is always room for one account, so start on the riskiest one showing.
  const riskiest = visible.length > 0 ? visible.reduce((top, a) => (risk(a) > risk(top) ? a : top)) : undefined;
  // The shapes never hide anyone: the ones asked for go first and large. "All" asks for the ones needing a look.
  const odd = (a: Account) => (filter === 'ALL' ? Boolean(a.score && a.score.classification !== 'REAL') : matches(a, filter));
  const field = [...accounts].sort((a, b) => Number(odd(b)) - Number(odd(a)) || risk(b) - risk(a));
  const led = accounts.filter(odd).length;
  // Only "All" falls back to everything large; a filter nothing matches shows everything small and says so.
  const big = led === 0 && filter === 'ALL' ? field.length : led;
  const chosen = (view === 'field' ? accounts : visible).find((a) => a.id === picked);
  const shown = chosen ?? (wide ? riskiest : undefined);
  const run = (a: Account) => { void openCase(a); };
  const detail = shown && <Detail account={shown} opened={opened.has(shown.id)} opening={opening.has(shown.id)} onOpenCase={run} onCases={onCases} />;

  return (
    <>
      <div className="batch-summary">
        <h2>
          {failed === accounts.length ? 'No row could be scored'
            : flagged === 0 ? 'Nothing here needs a look'
              : `${flagged} of ${accounts.length - failed} accounts ${flagged === 1 ? 'needs' : 'need'} a look`}
        </h2>
        <p>
          {accounts.length - failed} scored: {count('FAKE')} likely fake, {count('SUSPICIOUS')} suspicious, {count('REAL')} likely real.
          {' '}{opened.size} opened as {opened.size === 1 ? 'a case' : 'cases'}. Pick an account to see why.
        </p>
        <button type="button" className="btn btn-s" onClick={onCases}>See all cases <ArrowRight size={14} /></button>
      </div>

      {failed > 0 && (
        <p className="batch-note">
          <AlertTriangle size={16} aria-hidden="true" />
          {failed === 1 ? '1 row could not be scored.' : `${failed} rows could not be scored.`}
          <button type="button" className="batch-link" onClick={() => setFilter('FAILED')}>Show {failed === 1 ? 'it' : 'them'}</button>
        </p>
      )}
      {!aligned && <p className="batch-note">The API returned a different number of rows than we read from the file, so the forms are drawn plain.</p>}

      <div className="batch-controls">
        <div className="batch-filters" role="group" aria-label="Filter by verdict">
          {(failed > 0 ? FILTERS : FILTERS.slice(0, -1)).map((f) => {
            const Icon = f === 'FAILED' ? AlertTriangle : f === 'ALL' ? null : VERDICTS[f].Icon;
            return (
              <button key={f} type="button" aria-pressed={filter === f} data-verdict={f} onClick={() => setFilter(f)}>
                {Icon && <span className="batch-swatch"><Icon size={14} strokeWidth={2.5} aria-hidden="true" /></span>}
                {label(f)} <span className="tnum">{count(f)}</span>
              </button>
            );
          })}
        </div>
        <div className="segmented" role="group" aria-label="View">
          <button type="button" aria-pressed={view === 'field'} onClick={() => setView('field')}>Shapes</button>
          <button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')}>Table</button>
        </div>
      </div>

      {view === 'field' && led < accounts.length && (led > 0 || filter !== 'ALL') && (
        <p role="status" className="batch-note">
          {led === 0 ? `No rows under “${label(filter)}”. All ${accounts.length} are shown small.`
            : `${filter === 'ALL' ? `The ${led} that ${led === 1 ? 'needs' : 'need'} a look` : `The ${led} ${label(filter).toLowerCase()}`} ${led === 1 ? 'is' : 'are'} first and large. The other ${accounts.length - led} ${accounts.length - led === 1 ? 'is' : 'are'} small.`}
        </p>
      )}

      <div className="batch-split">
        {view === 'field' ? <Field accounts={field} big={big} selected={shown?.id} busy={false} onPick={pick} />
          : visible.length === 0 ? <p className="batch-note">No rows with this verdict.</p>
            : <BatchTable accounts={visible} selected={shown?.id} opened={opened} opening={opening} onPick={pick} onOpenCase={run} />}
        {wide && detail && <aside className="batch-side" aria-label="Selected account">{detail}</aside>}
      </div>

      {!wide && detail && (
        <Dialog drawer title={`Row ${shown.id + 1} of ${accounts.length}`} onClose={() => setPicked(null)}>
          {detail}
          <Toasts toasts={toasts.toasts} onDismiss={toasts.dismiss} />
        </Dialog>
      )}
    </>
  );
}

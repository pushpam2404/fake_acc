import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Field } from './batch/Field';
import { NEEDED } from './batch/parseCsv';
import { Results } from './batch/Results';
import { SAMPLE_NAME } from './batch/sample';
import { Upload } from './batch/Upload';
import type { Batch } from './batch/useBatch';
import { ErrorNote, LoadingState } from './ui/States';
import { Toasts } from './ui/Toast';
import './batch/batch.css';

export function BatchView({ batch }: { batch: Batch }) {
  const { file, accounts, columns, loading, error, scored, toasts } = batch;
  const count = `${accounts.length} ${accounts.length === 1 ? 'account' : 'accounts'}`;
  const absent = columns ? NEEDED.filter((c) => !columns.includes(c)) : [];

  return (
    <div className="batch">
      <header>
        <h1 className="page-title">Check a list</h1>
        {!scored && <p className="page-lede">Check a whole list of accounts at once. Each shape is drawn from that account’s numbers: round is in proportion, spikes and dents are not.</p>}
      </header>

      {error && <ErrorNote>{error}</ErrorNote>}

      {!file ? <Upload onFile={(f) => { void batch.pick(f); }} /> : (
        <>
          <div className="batch-file">
            <p>
              <strong>{file.name}</strong>
              <span className="muted">{columns ? count : 'Reading'}{file.name === SAMPLE_NAME && ', made up'}</span>
            </p>
            {!scored && !loading && columns && (
              <button type="button" className="btn btn-primary" onClick={() => { void batch.score(); }}>Score {count}</button>
            )}
            <button type="button" className="btn" onClick={batch.reset}><RotateCcw size={16} /> Choose another file</button>
          </div>

          {absent.length > 0 && (
            <p className="batch-note">
              <AlertTriangle size={16} aria-hidden="true" />
              No {absent.join(' or ')} column. The model counts it as 0 for every account, and the shapes are drawn plain.
            </p>
          )}

          {!scored && (
            <>
              <p role="status" className="batch-note">
                {loading ? <><span className="spinner" /> <span>Scoring. The free server sleeps when idle, so the first answer can take about a minute.</span></>
                  : accounts.length > 0 ? 'Not scored yet.' : ''}
              </p>
              {accounts.length > 0 ? <Field accounts={accounts} busy={loading} />
                : columns ? <p className="batch-note">There are no rows under the header in this file.</p>
                  : <LoadingState label="Reading the file" />}
            </>
          )}

          {scored && <Results batch={batch} />}
        </>
      )}

      <Toasts toasts={toasts.toasts} onDismiss={toasts.dismiss} />
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Download, FileUp } from 'lucide-react';
import { FormMark } from '../shape/Form';
import { axisRadii } from '../shape/geometry';
import { readAccounts } from './parseCsv';
import { SAMPLE_CSV } from './sample';

/** First visit: where the file goes, what it needs, and the sample drawn as the field it will become. */
export function Upload({ onFile }: { onFile: (file: File) => void }) {
  const [over, setOver] = useState(false);
  const sample = useMemo(() => readAccounts(SAMPLE_CSV).accounts, []);

  return (
    <div className="batch-start">
      <div>
        <label
          className="batch-drop"
          data-over={over}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            const file = e.dataTransfer.files[0];
            if (file) { onFile(file); }
          }}
        >
          <FileUp size={32} aria-hidden="true" />
          <strong>Drop a list of accounts to score it</strong>
          <span className="muted">A CSV with <code>followers</code>, <code>following</code> and <code>post_count</code> columns</span>
          <span className="btn btn-primary">Choose a CSV file</span>
          <input
            type="file"
            accept=".csv"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) { onFile(file); }
            }}
          />
        </label>

        <div className="batch-buttons">
          <button type="button" className="btn" onClick={() => onFile(new File([SAMPLE_CSV], 'sample_accounts.csv', { type: 'text/csv' }))}>
            Score the sample file
          </button>
          <a className="batch-link" href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE_CSV)}`} download="sample_accounts.csv">
            <Download size={16} aria-hidden="true" /> Download it
          </a>
        </div>

        <details className="batch-more">
          <summary>Columns it can use</summary>
          <dl className="batch-needs">
            <dt>Needed</dt>
            <dd><code>followers</code> <code>following</code> <code>post_count</code></dd>
            <dt>Names the row</dt>
            <dd><code>username</code> or <code>account_id</code></dd>
            <dt>Helps on X</dt>
            <dd><code>verified</code> <code>account_age_days</code> <code>description_length</code></dd>
            <dt>Instagram, Facebook</dt>
            <dd><code>has_profile_pic</code> <code>bio_length</code></dd>
          </dl>
          <p className="muted">
            A file with <code>has_profile_pic</code> or <code>bio_length</code> is scored by the Instagram and Facebook
            model, every row of it. Any other file goes to the X model. What you leave out is worked out or counted as 0.
          </p>
        </details>
      </div>

      <figure className="batch-sample">
        <div className="batch-specimen">
          {sample.map((a) => a.features && <FormMark key={a.handle} radii={axisRadii(a.features, 'twitter')} size={64} />)}
        </div>
        <figcaption>
          The {sample.length} made-up accounts in the sample file. The model gives each one a verdict when you score it.
        </figcaption>
      </figure>
    </div>
  );
}

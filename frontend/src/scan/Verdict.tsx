import { useEffect, useRef, useState } from 'react';
import { FileDown, RotateCcw, Scale } from 'lucide-react';
import { Form } from '../shape/Form';
import { reasonAxes } from '../shape/reasons';
import { ErrorNote } from '../ui/States';
import type { Health } from '../ui/useHealth';
import { VERDICTS } from '../ui/verdict';
import { readScan } from './reading';
import type { Scan } from './useScan';

const PLATFORM_NAMES = { twitter: 'X', meta: 'Instagram and Facebook' };

function Headline({ scan, health }: { scan: Scan; health: Health }) {
  const { scored, stale, busy } = scan;
  if (busy) {
    return (
      <div>
        <h1>{busy === 'url' ? 'Reading the profile' : 'Scoring'}</h1>
        <p>{health === 'ready' ? 'Waiting for the model to answer.' : 'The free server sleeps when idle, so the first answer can take about a minute.'}</p>
      </div>
    );
  }
  if (!scored) {
    return (
      <div>
        <h1>No verdict yet</h1>
        <p>This is the shape of the numbers you entered. Lopsided means they are out of proportion. Press Score account for a verdict.</p>
      </div>
    );
  }
  if (stale) {
    return (
      <div>
        <h1>Numbers changed</h1>
        <p>The last score was for different inputs. Score again to get a verdict for this shape.</p>
      </div>
    );
  }
  const { result, platform, link } = scored;
  const { label, Icon } = VERDICTS[result.classification];
  if (link === 'unread') {
    return (
      <div>
        <h1>Profile not read</h1>
        <p>
          The link gave us no numbers. The server scored stand-ins anyway and said “{label}”, {result.risk_score.toFixed(1)} out of 100.
          That is not about <span className="handle">@{result.username}</span>.
        </p>
        <p><strong>Type the real numbers in the fields, then score again.</strong></p>
      </div>
    );
  }
  return (
    <div className="verdict">
      <h1><Icon size="0.8em" strokeWidth={2.5} aria-hidden="true" /> {label}</h1>
      <p>
        {result.username && <span className="who"><span className="handle">@{result.username}</span>{result.display_name ? ` (${result.display_name})` : ''}</span>}
        Risk score <strong className="tnum">{result.risk_score.toFixed(1)}</strong> out of 100. Higher means more likely fake.
        {' '}
        {result.content_analysis
          ? 'It combines the account numbers with the posts, bio and links.'
          : `The ${PLATFORM_NAMES[platform]} model is ${Math.round(result.confidence * 100)}% confident.`}
      </p>
      {link === 'read' && (
        <p>
          {platform === 'twitter'
            ? 'Numbers were read from the page. Account age isn’t, and posts counts only what was visible, so check the fields.'
            : 'Numbers were read from the public page. Check them in the fields.'}
        </p>
      )}
    </div>
  );
}

/** The stage: the portrait, the verdict colour once one lands, and the ranked reasons that press on it. */
export function Verdict({ scan, health }: { scan: Scan; health: Health }) {
  const { busy, error } = scan;
  const [picked, setPicked] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const { live, unread, axes, model, content, ranked, chosen, presses, radii, unlabelled, dent } = readScan(scan, picked);

  useEffect(() => {
    // Only the stacked layout needs it: side by side, the stage is already on screen.
    if (busy && window.matchMedia('(max-width: 960px)').matches) {
      ref.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }, [busy]);

  return (
    <div className="scan-result" ref={ref}>
      {error && <ErrorNote>{error}</ErrorNote>}
      <section className="stage" data-verdict={live?.result.classification} data-busy={busy !== null} data-unread={unread || undefined} aria-live="polite">
        <Headline scan={scan} health={health} />
        <Form
          radii={radii}
          axes={axes}
          presses={presses}
          dent={dent}
          unlabelled={unlabelled}
          label={`Shape of the account: ${axes.join(', ')}. ${live ? VERDICTS[live.result.classification].label : unread ? 'Not read.' : 'Not scored.'}`}
        />
      </section>

      {unread && (
        <div className="actions">
          <button type="button" className="btn" onClick={scan.reset}><RotateCcw size={16} /> Clear result</button>
          <p className="muted">Cases and PDF reports need a score from real numbers.</p>
        </div>
      )}

      {live && (
        <>
          <section className="panel reasons">
            <h2>{ranked ? 'Why, strongest first' : 'Why'}</h2>
            <p className="muted">
              {ranked
                ? 'From the model’s SHAP explanation. Pick one to see its push alone.'
                : 'The model did not rank its reasons for this one, so these are general notes.'}
            </p>
            <ol>
              {model.map((reason, i) => (
                <li key={reason}>
                  <button type="button" disabled={!ranked} aria-pressed={chosen === i} onClick={() => setPicked(chosen === i ? null : i)}>
                    {ranked && <span className="rank tnum">{i + 1}</span>}
                    <span>{reason}{reasonAxes(reason).every((a) => !axes.includes(a)) && <small>Not part of the shape.</small>}</span>
                  </button>
                </li>
              ))}
            </ol>
            {content.length > 0 && (
              <>
                <h3>Also found in the posts and bio</h3>
                <ul>{content.map((c) => <li key={c}>{c}</li>)}</ul>
              </>
            )}
          </section>

          <div className="actions">
            {live.result.classification !== 'REAL' && (
              <button type="button" className="btn btn-primary" onClick={() => { void scan.openCase(); }} disabled={scan.escalating}>
                {scan.escalating ? <><span className="spinner" /> Opening case</> : <><Scale size={16} /> Open a case for review</>}
              </button>
            )}
            <button type="button" className="btn" onClick={() => { void scan.exportPdf(); }}><FileDown size={16} /> Export case file (PDF)</button>
            <button type="button" className="btn" onClick={scan.reset}><RotateCcw size={16} /> Clear result</button>
          </div>
        </>
      )}
    </div>
  );
}

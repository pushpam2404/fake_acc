import { useEffect, useRef, useState } from 'react';
import { FileDown, RotateCcw, Scale } from 'lucide-react';
import { AXES, axisRadii, missingAxes } from '../shape/geometry';
import type { Press } from '../shape/Form';
import { Form } from '../shape/Form';
import { reasonAxes, splitReasons, supportsAccount } from '../shape/reasons';
import { ErrorNote } from '../ui/States';
import type { Health } from '../ui/useHealth';
import { VERDICTS } from '../ui/verdict';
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
        <p>This is the shape of the numbers you entered. Lopsided means they are out of proportion. Only the model gives a score.</p>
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
  const { result, platform } = scored;
  const { label, Icon } = VERDICTS[result.classification];
  return (
    <div className="verdict">
      <h1><Icon size="0.8em" strokeWidth={2.5} aria-hidden="true" /> {label}</h1>
      <p>
        {result.username && <span className="who"><span className="handle">@{result.username}</span>{result.display_name ? ` (${result.display_name})` : ''}</span>}
        Risk score <strong className="tnum">{result.risk_score.toFixed(1)}</strong> out of 100, where 100 is fake or bot.
        {' '}
        {result.content_analysis
          ? 'It combines the account numbers with the posts, bio and links.'
          : `Model confidence ${Math.round(result.confidence * 100)}%, ${PLATFORM_NAMES[platform]} model.`}
      </p>
    </div>
  );
}

/** The stage: the portrait, the verdict colour once one lands, and the ranked reasons that press on it. */
export function Verdict({ scan, health }: { scan: Scan; health: Health }) {
  const { scored, stale, busy, form, platform, error } = scan;
  const live = scored && !stale ? scored : null;
  const [picked, setPicked] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const axes = AXES[live?.platform ?? platform];
  const { model, content } = splitReasons(live?.result.reasons ?? []);
  const chosen = picked !== null && picked < model.length ? picked : null;
  const presses: Array<Press> = model.flatMap((reason, i) =>
    chosen === null || chosen === i
      ? reasonAxes(reason).flatMap((a) => (axes.includes(a) ? [{ axis: axes.indexOf(a), rank: i + 1 }] : []))
      : [],
  );
  const radii = axisRadii(live?.features ?? form, live?.platform ?? platform);

  useEffect(() => {
    // Only the stacked layout needs it: side by side, the stage is already on screen.
    if (busy && window.matchMedia('(max-width: 960px)').matches) {
      ref.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }, [busy]);

  return (
    <div className="scan-result" ref={ref}>
      {error && <ErrorNote>{error}</ErrorNote>}
      <section className="stage" data-verdict={live?.result.classification} data-busy={busy !== null} aria-live="polite">
        <Headline scan={scan} health={health} />
        <Form
          radii={radii}
          axes={axes}
          presses={presses}
          dent={!supportsAccount(model)}
          unlabelled={missingAxes(live?.features ?? form, live?.platform ?? platform)}
          label={`Shape of the account: ${axes.join(', ')}. ${live ? VERDICTS[live.result.classification].label : 'Not scored.'}`}
        />
      </section>

      {live && (
        <>
          <section className="panel reasons">
            <h2>Why, strongest first</h2>
            <p className="muted">From the model’s SHAP explanation. Pick one to see its push alone.</p>
            <ol>
              {model.map((reason, i) => (
                <li key={reason}>
                  <button type="button" aria-pressed={chosen === i} onClick={() => setPicked(chosen === i ? null : i)}>
                    <span className="rank tnum">{i + 1}</span>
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

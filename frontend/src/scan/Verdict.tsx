import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { FileDown, PencilLine, RotateCcw, Scale } from 'lucide-react';
import { Form } from '../shape/Form';
import { reducedMotion } from '../ui/motion';
import { Leaders } from './Leaders';
import { Reasons } from '../ui/Reasons';
import { ErrorNote } from '../ui/States';
import type { Health } from '../ui/useHealth';
import { VERDICTS } from '../ui/verdict';
import { readScan } from './reading';
import { LinkForm } from './Inputs';
import { stacked, toFirstNumber } from './useScan';
import type { Scan } from './useScan';

const PLATFORM_NAMES = { twitter: 'X', meta: 'Instagram and Facebook' };

/** On a phone the form comes back above an answer that needs it, so move past it. Only when an answer lands here. */
function useBringToAnswer(ref: RefObject<HTMLDivElement | null>, busy: boolean) {
  const was = useRef(busy);
  useEffect(() => {
    const landed = was.current && !busy;
    was.current = busy;
    if (!landed || !stacked()) { return; }
    ref.current?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
    ref.current?.querySelector('h1')?.focus({ preventScroll: true });
  }, [busy, ref]);
}

function Headline({ scan, health }: { scan: Scan; health: Health }) {
  const { scored, unread, stale, busy } = scan;
  if (busy) {
    return (
      <>
        <h1>{busy === 'url' ? 'Reading the profile' : 'Scoring'}</h1>
        <div className="stage-words">
          <p>{health === 'ready' ? 'Waiting for the model to answer.' : 'The free server sleeps when idle, so the first answer can take about a minute.'}</p>
        </div>
      </>
    );
  }
  if (unread && !stale) {
    return (
      <>
        <h1 tabIndex={-1}>Not enough to score</h1>
        <div className="stage-words">
          <p>The page for <span className="handle">@{unread}</span> didn’t show both followers and following. X only shows profiles to people who are logged in. Fill in the empty fields, then score.</p>
        </div>
      </>
    );
  }
  if (!scored || stale) {
    return (
      <>
        <h1>{scored ? 'Numbers changed' : 'No verdict yet'}</h1>
        <div className="stage-words">
          <p>{scored
            ? 'The last score was for different inputs. Score again to get a verdict for this shape.'
            : 'This is the shape of the numbers you entered. A spike is a number out of proportion, a dent is something missing or tiny. Press Score account for a verdict.'}</p>
        </div>
      </>
    );
  }
  const { result, platform, fromLink } = scored;
  const { label, Icon } = VERDICTS[result.classification];
  const handle = result.username ?? scored.features.username;
  return (
    <>
      <h1 className="verdict" tabIndex={-1}><Icon size="0.8em" strokeWidth={2.5} aria-hidden="true" /> {label}</h1>
      <div className="stage-words verdict">
        {handle && <p className="who"><span className="handle">@{handle}</span>{result.display_name && <span>{result.display_name}</span>}</p>}
        <p className="score"><strong className="tnum">{result.risk_score.toFixed(1)}</strong> out of 100</p>
        <p>
          The risk score. Higher means more likely fake.{' '}
          {result.content_analysis
            ? 'It combines the account numbers with the posts, bio and links.'
            : `The ${PLATFORM_NAMES[platform]} model is ${Math.round(result.confidence * 100)}% confident.`}
        </p>
        {fromLink && <p className="source">The numbers were read from the public page. Fields it didn’t show are left empty and don’t count against the account.</p>}
      </div>
    </>
  );
}

/** The stage: the portrait, the verdict colour once one lands, and the ranked reasons that press on it. */
export function Verdict({ scan, health }: { scan: Scan; health: Health }) {
  const { busy, error } = scan;
  // A pick belongs to one result, so the next one starts with every reason marked.
  const [picked, setPicked] = useState<{ of: Scan['scored']; index: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const { live, unread, axes, model, content, ranked, chosen, presses, radii, unlabelled, captions, dent } = readScan(scan, picked?.of === scan.scored ? picked?.index : null);
  useBringToAnswer(ref, busy !== null);

  return (
    <div className="scan-result" data-answer={live || busy ? true : undefined} data-fresh={scan.fresh || undefined} ref={ref}>
      {error && <ErrorNote>{error}</ErrorNote>}
      <section className="stage" data-verdict={live?.result.classification} data-busy={busy !== null} data-unread={unread || undefined} aria-live="polite">
        <div className="stage-body">
          <Headline scan={scan} health={health} />
          {unread && (
            <button type="button" className="btn btn-s to-form" onClick={toFirstNumber}><PencilLine size={16} /> Type the numbers</button>
          )}
          <div className="stage-form"><Form
            radii={radii}
            axes={axes}
            presses={presses}
            dent={dent}
            unlabelled={unlabelled}
            captions={captions}
            label={`Shape of the account: ${axes.join(', ')}. ${live ? VERDICTS[live.result.classification].label : unread ? 'Not read.' : 'Not scored.'}`}
          /></div>
        </div>
      </section>

      {busy && (
        <section className="panel reasons">
          <h2 className="reason-head">Why</h2>
          <p className="muted">The model’s reasons land here, strongest first.</p>
        </section>
      )}

      {live && (
        <>
          <Leaders />
          <section className="panel reasons">
            <Reasons heading="h2" reasons={model} axes={axes} ranked={ranked} chosen={chosen} onPick={(index) => setPicked(index === null ? null : { of: scan.scored, index })} />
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
                {scan.escalating ? <><span className="spinner" /> Opening case</> : <><Scale size={16} /> {scan.caseId ? 'See it in Cases' : 'Open a case for review'}</>}
              </button>
            )}
            <button type="button" className="btn export" onClick={() => { void scan.exportPdf(); }}><FileDown size={16} /> Export PDF</button>
            <button type="button" className="btn" aria-expanded={scan.editing} onClick={scan.toggleForm}><PencilLine size={16} /> {scan.editing ? 'Hide the form' : 'Change the numbers'}</button>
            <button type="button" className="btn" onClick={scan.reset}><RotateCcw size={16} /> Clear result</button>
            {!scan.editing && <LinkForm scan={scan} brief />}
          </div>
        </>
      )}
    </div>
  );
}

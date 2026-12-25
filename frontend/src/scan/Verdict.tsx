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
import type { Scan } from './useScan';

const PLATFORM_NAMES = { twitter: 'X', meta: 'Instagram and Facebook' };
/** Below this the inputs and the verdict stack, so the page has to move to the answer. */
const stacked = () => window.matchMedia('(max-width: 960px)').matches;
const behavior = (): ScrollBehavior => (reducedMotion() ? 'auto' : 'smooth');

function toForm() {
  const input = document.querySelector<HTMLInputElement>('.metrics input');
  input?.focus({ preventScroll: true });
  input?.closest('form')?.scrollIntoView({ block: 'center', behavior: behavior() });
}

function useBringToAnswer(ref: RefObject<HTMLDivElement | null>, scan: Scan) {
  const { busy, scored } = scan;
  useEffect(() => {
    if (busy && stacked()) { ref.current?.scrollIntoView({ block: 'start', behavior: behavior() }); }
  }, [busy, ref]);
  useEffect(() => {
    if (busy || !scored || !stacked()) { return; }
    ref.current?.scrollIntoView({ block: 'start', behavior: behavior() });
    ref.current?.querySelector('h1')?.focus({ preventScroll: true });
  }, [busy, scored, ref]);
}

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
  if (!scored || (stale && scored.link === 'unread')) {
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
        <h1 tabIndex={-1}>Profile not read</h1>
        <p>We couldn’t read <span className="handle">@{result.username}</span>. Type its followers, following and posts, then score.</p>
      </div>
    );
  }
  return (
    <div className="verdict">
      <h1 tabIndex={-1}><Icon size="0.8em" strokeWidth={2.5} aria-hidden="true" /> {label}</h1>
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
  useBringToAnswer(ref, scan);

  return (
    <div className="scan-result" data-live={live ? true : undefined} ref={ref}>
      {error && <ErrorNote>{error}</ErrorNote>}
      <section className="stage" data-verdict={live?.result.classification} data-busy={busy !== null} data-unread={unread || undefined} aria-live="polite">
        <Headline scan={scan} health={health} />
        {(live || unread) && (
          <button type="button" className="btn btn-s to-form" onClick={toForm}>
            <PencilLine size={16} /> {unread ? 'Type the numbers' : 'Change the numbers'}
          </button>
        )}
        <Form
          radii={radii}
          axes={axes}
          presses={presses}
          dent={dent}
          unlabelled={unlabelled}
          label={`Shape of the account: ${axes.join(', ')}. ${live ? VERDICTS[live.result.classification].label : unread ? 'Not read.' : 'Not scored.'}`}
        />
      </section>

      {live && (
        <>
          <Leaders />
          <section className="panel reasons">
            <Reasons heading="h2" reasons={model} axes={axes} ranked={ranked} chosen={chosen} onPick={setPicked} />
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

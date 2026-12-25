import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { PRESET_ACCOUNTS } from '../presets';
import { NEUTRAL_RADII, axisRadii, pressRadii } from '../shape/geometry';
import { Form, FormMark } from '../shape/Form';
import { pullable, readValue } from '../shape/pull';
import { readScan } from '../scan/reading';
import type { Scan } from '../scan/useScan';
import { ErrorNote } from '../ui/States';
import { navigate } from '../ui/route';
import type { Health } from '../ui/useHealth';
import { VERDICTS } from '../ui/verdict';
import { About } from './About';
import { Ghost } from './Ghost';
import { Handles } from './Handles';
import { Headline } from './Headline';
import './front.css';

const SAMPLES = [
  ['tw_genuine', 'Real developer'],
  ['tw_suspicious', 'Crypto promoter'],
  ['tw_bot', 'Spam account'],
] as const;

const SERVER_NOTE: Partial<Record<Health, string>> = {
  waking: 'The free server is asleep. Waking it takes about a minute, and you can keep dragging meanwhile.',
  unreachable: 'The server is not answering. The shape still works; scoring does not for now.',
};

function captions(scan: Scan, axes: ReturnType<typeof readScan>['axes']) {
  return axes.map((axis) => {
    if (axis === 'handle') {
      const digits = scan.form.username?.match(/\d/g)?.length ?? 0;
      return digits === 0 ? 'no digits' : `${digits} ${digits === 1 ? 'digit' : 'digits'}`;
    }
    const rule = pullable(axis, scan.platform);
    if (!rule) { return undefined; }
    const value = readValue(scan.form, rule.field);
    if (value === undefined) { return 'not set'; }
    if (axis === 'bio') { return value === 0 ? 'empty' : `${value} characters`; }
    return `${value.toLocaleString('en-US')}${rule.unit === 'days' ? (value === 1 ? ' day' : ' days') : ''}`;
  });
}

function Result({ scan, marked }: { scan: Scan; marked: boolean }) {
  const { live, model, ranked } = readScan(scan);
  if (!live) { return null; }
  const { label, Icon } = VERDICTS[live.result.classification];
  return (
    <div className="front-result">
      <h2><Icon size="0.85em" strokeWidth={2.5} aria-hidden="true" /> {label}</h2>
      <p>The model’s risk score is <strong className="tnum">{live.result.risk_score.toFixed(1)}</strong> out of 100. Higher means more likely fake.</p>
      {model[0] && <p>{ranked && (marked ? 'Strongest reason, marked 1 on the shape: ' : 'Strongest reason: ')}{model[0]}</p>}
    </div>
  );
}

export function Front({ scan, health }: { scan: Scan; health: Health }) {
  const { live, axes, presses, dent, radii, unlabelled, platform } = readScan(scan);
  const verdict = live?.result.classification;
  // Only the strongest reason is written out here, so only its marker is drawn.
  const pointed = presses.filter((p) => p.rank === 1);
  // Start round and spring into the account's shape, so the first thing seen is the form being made.
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setArrived(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const shown = arrived ? radii : NEUTRAL_RADII;

  return (
    <div className="front">
      <header className="front-head">
        <span className="brand"><FormMark radii={[1, 0.45, 0.85, 0.6, 0.95, 0.5]} size={30} /> Fake account detector</span>
        <a className="btn btn-s" href="/app" onClick={(e) => { e.preventDefault(); navigate('/app'); }}>Check yours</a>
      </header>

      <main>
        <section className="hero" data-verdict={verdict} data-busy={scan.busy !== null}>
          <div className="flood" aria-hidden="true" />
          <Ghost radii={shown} />
          <div className="hero-words">
            {verdict ? <Result scan={scan} marked={pointed.length > 0} /> : <Headline radii={shown} />}
          </div>

          <div className="hero-form">
            <Form radii={shown} axes={axes} presses={pointed} dent={dent} unlabelled={unlabelled} captions={captions(scan, axes)} label="The account’s shape. Each point is a slider.">
              <Handles scan={scan} axes={axes} radii={pressRadii(shown, dent ? pointed.map((p) => p.axis) : [])} platform={platform} />
            </Form>
          </div>

          <div className="hero-act">
            {!verdict && <p className="hero-lede">This shape is one account’s numbers. Round means balanced, spikes mean lopsided. Drag a point to try.</p>}
            <div className="front-samples" role="group" aria-label="Made-up demo accounts">
              {SAMPLES.map(([id, name]) => {
                const preset = PRESET_ACCOUNTS.find((p) => p.id === id);
                return preset && (
                  <button type="button" key={id} aria-pressed={scan.presetId === id} onClick={() => scan.load('twitter', id)}>
                    <FormMark radii={axisRadii(preset.features, 'twitter')} size={52} />
                    {name}
                  </button>
                );
              })}
            </div>

            {scan.error && <ErrorNote>{scan.error}</ErrorNote>}
            <div className="hero-buttons">
              {verdict ? (
                <button type="button" className="btn btn-primary" onClick={() => navigate('/app')}>See every reason <ArrowRight size={16} /></button>
              ) : (
                <button type="button" className="btn btn-primary" disabled={scan.busy !== null} onClick={() => { void scan.score(); }}>
                  {scan.busy ? <><span className="spinner" /> Scoring</> : 'Score this account'}
                </button>
              )}
            </div>
            <p className="made-up">Made-up demo accounts.{!verdict && ' Nothing is scored until you press the button.'}</p>
            <p className="server-note" role="status">
              {SERVER_NOTE[health] ?? (scan.busy && health !== 'ready' ? 'The first answer can take about a minute.' : '')}
            </p>
          </div>
        </section>
        <About />
      </main>
    </div>
  );
}

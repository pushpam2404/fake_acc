import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { PRESET_ACCOUNTS } from '../presets';
import { NEUTRAL_RADII, axisRadii, pressRadii } from '../shape/geometry';
import { Form, FormMark } from '../shape/Form';
import { readScan } from '../scan/reading';
import type { Scan } from '../scan/useScan';
import { ErrorNote } from '../ui/States';
import { follow, navigate } from '../ui/route';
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
  waking: 'The server is waking up, which takes about a minute. You can keep dragging.',
  unreachable: 'The server isn’t answering, so scoring won’t work right now.',
};

function Result({ scan, marked }: { scan: Scan; marked: boolean }) {
  const { live, model, ranked } = readScan(scan);
  if (!live) { return null; }
  const { label, Icon } = VERDICTS[live.result.classification];
  return (
    <div className="front-result">
      <h2><Icon size="0.85em" strokeWidth={2.5} aria-hidden="true" /> {label}</h2>
      <p>Risk score <strong className="tnum">{live.result.risk_score.toFixed(1)}</strong> out of 100. Higher means more likely fake.</p>
      {model[0] && <p>{ranked && (marked ? 'Main reason (1 on the shape): ' : 'Main reason: ')}{model[0]}</p>}
    </div>
  );
}

let introduced = false;

export function Front({ scan, health }: { scan: Scan; health: Health }) {
  const { live, axes, presses, dent, radii, unlabelled, captions, platform } = readScan(scan);
  const verdict = live?.result.classification;
  // Only the strongest reason is written out here, so only its marker is drawn.
  const pointed = presses.filter((p) => p.rank === 1);
  // Start round and spring into the account's shape, so the first thing seen is the form being made.
  // Only on the first load: coming back, the shape is already travelling here.
  const [arrived, setArrived] = useState(introduced);
  useEffect(() => {
    introduced = true;
    const frame = requestAnimationFrame(() => setArrived(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const shown = arrived ? radii : NEUTRAL_RADII;

  return (
    <div className="front">
      <header className="front-head">
        <span className="brand"><FormMark radii={[1, 0.45, 0.85, 0.6, 0.95, 0.5]} size={30} /> Fake account detector</span>
        <a className="btn btn-s" href="/app" onClick={(e) => follow(e, '/app')}>Check an account</a>
      </header>

      <main>
        <section className="hero" data-verdict={verdict} data-busy={scan.busy !== null}>
          <div className="flood" aria-hidden="true" />
          <Ghost radii={shown} />
          <div className="hero-words">
            {verdict ? <Result scan={scan} marked={pointed.length > 0} /> : <Headline radii={shown} />}
          </div>

          <div className="hero-form">
            <Form radii={shown} axes={axes} presses={pointed} dent={dent} unlabelled={unlabelled} captions={captions} label="The account’s shape. Each point is a slider.">
              <Handles scan={scan} axes={axes} radii={pressRadii(shown, dent ? pointed.map((p) => p.axis) : [])} platform={platform} />
            </Form>
          </div>

          <div className="hero-act">
            {!verdict && <p className="hero-lede">This is one X account, drawn from its numbers. A normal account comes out round. Drag a point to change it.</p>}
            <div className="front-samples" role="group" aria-label="Demo accounts">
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
                <button type="button" className="btn btn-primary" onClick={() => { void navigate('/app'); }}>See every reason <ArrowRight size={16} /></button>
              ) : (
                <button type="button" className="btn btn-primary" disabled={scan.busy !== null} onClick={() => { void navigate('/app'); void scan.score(); }}>
                  {scan.busy ? <><span className="spinner" /> Scoring</> : 'Score this account'}
                </button>
              )}
            </div>
            <p className="made-up">All the accounts on this page are made up.</p>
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

import { useEffect, useRef } from 'react';
import { FormMark } from '../shape/Form';
import { NEUTRAL_RADII } from '../shape/geometry';
import { MODEL_ACCURACY } from './accuracy';
import { startBalls } from './balls';
import { ODD } from './presetShapes';
import './scoring.css';

const LANES = [
  { name: 'X', how: 'Type the account’s numbers in.', scores: MODEL_ACCURACY.x },
  { name: 'Instagram and Facebook', how: 'Paste a profile link, or type the numbers in. I could only test it on Instagram accounts.', scores: MODEL_ACCURACY.meta },
];

/** The scale starts at 50%, so a score's place on it is twice its distance from there. */
const place = (score: number) => (score - 50) * 2;

/** On a phone two close results don't fit side by side, so the first of them floats above its mark. */
const lifted = (scores: ReadonlyArray<number>, i: number) => (scores[i + 1] - scores[i] < 10 ? 1 : 0);

const TICKS = Array.from({ length: 51 }, (_, i) => i);

function Ruler() {
  return (
    <svg className="lane-ruler" aria-hidden="true">
      {TICKS.map((i) => <line key={i} x1={`${i * 2}%`} x2={`${i * 2}%`} y2={i % 10 === 0 ? 13 : i % 5 === 0 ? 9 : 5} data-ten={i % 10 === 0 || undefined} />)}
    </svg>
  );
}

export function Scoring() {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => (root.current && canvas.current ? startBalls(root.current, canvas.current) : undefined), []);

  return (
    <div className="scoring" ref={root}>
      <canvas ref={canvas} aria-hidden="true" />
      <h2>How the scoring works</h2>
      {LANES.map(({ name, how, scores }) => (
        <section key={name} className="lane">
          <div className="lane-name">
            <h3>{name}</h3>
            <p>{how}</p>
          </div>
          <ul className="lane-scale" aria-label={`How often the ${name} model was right`}>
            {scores.map((score, i) => (
              <li key={score} style={{ '--at': place(score), '--lift': lifted(scores, i) }}>
                <span className="lane-ball" data-ball={score} />
                <strong>{score}%</strong>
                <span className="lane-split">{score} of 100 right</span>
              </li>
            ))}
          </ul>
          <Ruler />
          <div className="lane-ends" aria-hidden="true"><span>50%, a coin toss</span><span>100%</span></div>
        </section>
      ))}
      <div className="lane-key">
        <p>Each has its own model. One ball is one test on accounts the model had never seen. The tests had more than 100 accounts, so a ball shows how many it got right out of every 100.</p>
        <ul>
          <li><FormMark radii={NEUTRAL_RADII} size={26} /> Model was right</li>
          <li data-wrong><FormMark radii={ODD} size={26} /> Model was wrong</li>
        </ul>
      </div>
    </div>
  );
}

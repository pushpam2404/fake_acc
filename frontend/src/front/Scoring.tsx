import type { CSSProperties } from 'react';
import { MODEL_ACCURACY } from './accuracy';
import './scoring.css';

const LANES = [
  { name: 'X', how: 'Type the account’s numbers in.', scores: MODEL_ACCURACY.x },
  { name: 'Instagram and Facebook', how: 'Paste a profile link, or type the numbers in. I could only test it on Instagram accounts.', scores: MODEL_ACCURACY.meta },
];

/** The scale starts at 50%, so a score's place on it is twice its distance from there. */
const place = (score: number) => ({ '--at': (score - 50) * 2 }) as CSSProperties;

export function Scoring() {
  return (
    <div className="scoring">
      <h2>How the scoring works</h2>
      {LANES.map(({ name, how, scores }) => (
        <section key={name} className="lane">
          <div>
            <h3>{name}</h3>
            <p>{how}</p>
          </div>
          <ul className="lane-scale" aria-label={`How often the ${name} model was right`}>
            {scores.map((score) => <li key={score} style={place(score)}>{score}%</li>)}
          </ul>
        </section>
      ))}
      <div className="lane-key">
        <p>Each has its own model. A circle is one set of accounts the model had never seen, and how many it got right.</p>
        <div aria-hidden="true"><span>50%, a coin toss</span><span>100%</span></div>
      </div>
    </div>
  );
}

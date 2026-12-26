import { MODEL_ACCURACY } from './accuracy';

const { x, meta } = MODEL_ACCURACY;

export function Scoring() {
  return (
    <div className="scoring">
      <h2>How the scoring works</h2>
      <div>
        <p>One model scores X accounts and another does Instagram and Facebook.</p>
        <p>On accounts they’d never seen, the X one was right {x.low} to {x.high}% of the time, depending on the dataset. The other got {meta.low} to {meta.high}%.</p>
        <p>Instagram and Facebook links usually work. For X, type the numbers in.</p>
      </div>
    </div>
  );
}

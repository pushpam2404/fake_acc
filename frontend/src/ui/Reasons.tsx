import { AXIS_LABELS } from '../shape/geometry';
import { reasonAxes } from '../shape/reasons';
import type { Axis } from '../shape/geometry';
import './reasons.css';

/** The model's reasons as buttons: pick one to see its push on the shape alone. */
export function Reasons({ heading: Heading, reasons, axes, ranked, chosen, onPick }: {
  heading: 'h2' | 'h3';
  reasons: ReadonlyArray<string>;
  axes: ReadonlyArray<Axis>;
  ranked: boolean;
  chosen: number | null;
  onPick: (index: number | null) => void;
}) {
  return (
    <>
      <Heading className="reason-head">{ranked ? 'Why, strongest first' : 'Why'}</Heading>
      {reasons.length === 0 && <p className="muted">The model gave no reasons for this one.</p>}
      {!ranked && <p className="muted">The model did not rank its reasons for this one, so these are general notes.</p>}
      <ol className="reason-list">
        {reasons.map((reason, i) => {
          const spots = reasonAxes(reason).filter((a) => axes.includes(a)).map((a) => AXIS_LABELS[a]);
          return (
            <li key={reason} style={{ '--rank': i + 1 }}>
              <button type="button" data-rank={ranked ? i + 1 : undefined} disabled={!ranked} aria-pressed={chosen === i} onClick={() => onPick(chosen === i ? null : i)}>
                {ranked && <span className="reason-rank tnum">{i + 1}</span>}
                <span>{reason}{spots.length === 0 ? <small>Not part of the shape.</small> : ranked && <small>On the shape: {spots.join(' and ')}</small>}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
}

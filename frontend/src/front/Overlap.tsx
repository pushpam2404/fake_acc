import { PRESET_ACCOUNTS } from '../presets';
import { AXES, AXIS_LABELS, SCALE, axisRadii, outline, polar, toPath } from '../shape/geometry';
import './overlap.css';

const radiiOf = (id: string) => {
  const preset = PRESET_ACCOUNTS.find((p) => p.id === id);
  return preset ? axisRadii(preset.features, 'twitter') : [];
};
const EVEN = radiiOf('tw_genuine');
const ODD = radiiOf('tw_bot');

/** Two shapes that slide onto each other as the page scrolls; without scroll timelines they just sit overlapped. */
export function Overlap() {
  const even = toPath(outline(EVEN));
  return (
    <figure className="meet">
      <svg viewBox="-270 -250 540 500" role="img" aria-label="A lopsided account shape laid over an evenly proportioned one.">
        <path className="meet-odd" d={toPath(outline(ODD))} />
        <g className="meet-even">
          <path className="meet-under" d={even} />
          <path className="meet-dash" d={even} />
        </g>
        {AXES.twitter.map((axis, i) => {
          const [x, y] = polar(i, AXES.twitter.length, Math.max(EVEN[i], ODD[i]) * SCALE + 18);
          // Side labels run outward from their point, so neither outline crosses them.
          const anchor = Math.abs(x) < 1 ? 'middle' : x > 0 ? 'start' : 'end';
          return <text key={axis} x={x} y={Math.abs(x) < 1 && y > 0 ? y + 16 : y + 6} textAnchor={anchor}>{AXIS_LABELS[axis]}</text>;
        })}
      </svg>
      <figcaption>
        <div>
          <h3><span className="meet-key" data-dashed /> Even proportions, for comparison</h3>
          <p>850 followers, 320 following, 340 posts, over three years old. Made-up numbers.</p>
        </div>
        <div>
          <h3><span className="meet-key" /> Out of proportion</h3>
          <p>12 followers, 4,500 following, 5,000 posts, two days old, no bio. A demo account.</p>
        </div>
      </figcaption>
    </figure>
  );
}

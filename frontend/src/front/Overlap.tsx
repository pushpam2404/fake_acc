import { PRESET_ACCOUNTS } from '../presets';
import { AXES, AXIS_LABELS, SCALE, axisRadii, outline, polar, toPath } from '../shape/geometry';
import './overlap.css';

const radiiOf = (id: string) => {
  const preset = PRESET_ACCOUNTS.find((p) => p.id === id);
  return preset ? axisRadii(preset.features, 'twitter') : [];
};
const EVEN = radiiOf('tw_genuine');
const ODD = radiiOf('tw_bot');

/**
 * Pinned while you scroll: two shapes slide onto each other, hold, then the black one grows until its ink is the
 * ground of the next section. Without scroll timelines it is a plain section with the shapes overlapped.
 */
export function Overlap() {
  const even = toPath(outline(EVEN));
  return (
    <section className="meet">
      <div className="meet-pin">
        <div className="meet-words">
          <h2>Numbers in proportion make a round shape. The rest make spikes and dents.</h2>
          <p className="meet-lede">Past the dashed line, a number is too big for the rest. Inside it, something is missing or tiny.</p>
          <dl>
            <dt><span className="meet-key" data-dashed /> Even proportions, for comparison</dt>
            <dd>850 followers, 320 following, 340 posts, over three years old. Made-up numbers.</dd>
            <dt><span className="meet-key" /> Out of proportion</dt>
            <dd>12 followers, 4,500 following, 5,000 posts, two days old, no bio. A demo account.</dd>
          </dl>
        </div>
        <svg viewBox="-290 -250 580 500" role="img" aria-label="A lopsided account shape laid over an evenly proportioned one.">
          <g className="meet-odd"><path d={toPath(outline(ODD))} /></g>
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
      </div>
    </section>
  );
}

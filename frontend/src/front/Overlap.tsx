import { PRESET_ACCOUNTS } from '../presets';
import { AXES, AXIS_LABELS, SCALE, axisRadii, outline, polar, toPath } from '../shape/geometry';
import { Scoring } from './Scoring';
import './overlap.css';

const radiiOf = (id: string) => {
  const preset = PRESET_ACCOUNTS.find((p) => p.id === id);
  return preset ? axisRadii(preset.features, 'twitter') : [];
};
const EVEN = radiiOf('tw_genuine');
const ODD = radiiOf('tw_bot');

/**
 * Pinned while you scroll: two shapes slide onto each other, hold, then the labels leave and the black one grows until
 * its ink is the ground the scoring text sits on. Without scroll timelines these are two plain sections.
 */
export function Overlap() {
  const even = toPath(outline(EVEN));
  return (
    <section className="meet">
      <div className="meet-words">
        <h2>How to read the shape</h2>
        <p className="meet-lede">A number that’s too big for the rest sticks out past the dashed line. Something missing or tiny leaves a dent.</p>
        <dl>
          <dt><span className="meet-key" data-dashed /> Normal account</dt>
          <dd>850 followers, 320 following, 340 posts, over three years old</dd>
          <dt><span className="meet-key" /> Spam account</dt>
          <dd>12 followers, 4,500 following, 5,000 posts, two days old, no bio</dd>
        </dl>
      </div>
      <div className="meet-track">
        <div className="meet-pin">
          <svg viewBox="-290 -250 580 500" role="img" aria-label="A spam account’s shape with a normal account’s outline over it.">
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
          <Scoring />
        </div>
      </div>
    </section>
  );
}

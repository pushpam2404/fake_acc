import { useEffect, useRef, useState } from 'react';
import { AXIS_LABELS, SCALE, outline, polar, pressRadii, toPath } from './geometry';
import type { Axis } from './geometry';
import './form.css';

/** A rank-numbered push on one axis. */
export interface Press { axis: number; rank: number }

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Spring the outline toward its target, writing straight to the path so React doesn't re-render per frame. */
function useMembrane(target: Array<number>) {
  const ref = useRef<SVGPathElement>(null);
  const [initial] = useState(() => toPath(target));
  const state = useRef({ at: target, speed: target.map(() => 0) });
  const key = target.join();

  useEffect(() => {
    const goal = key.split(',').map(Number);
    const s = state.current;
    if (reducedMotion()) {
      s.at = goal;
      ref.current?.setAttribute('d', toPath(goal));
      return undefined;
    }
    let frame = 0;
    const tick = () => {
      s.speed = s.speed.map((v, i) => (v + (goal[i] - s.at[i]) * 0.09) * 0.78);
      s.at = s.at.map((v, i) => v + s.speed[i]);
      ref.current?.setAttribute('d', toPath(s.at));
      const moving = s.at.some((v, i) => Math.abs(goal[i] - v) > 0.002 || Math.abs(s.speed[i]) > 0.002);
      if (moving) { frame = requestAnimationFrame(tick); }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [key]);

  return { ref, initial };
}

/** The account portrait: a full-size, labelled, animated form with optional numbered pushes. */
export function Form({
  radii, axes, presses = [], dent = true, unlabelled = [], label,
}: {
  radii: ReadonlyArray<number>;
  axes: ReadonlyArray<Axis>;
  presses?: ReadonlyArray<Press>;
  /** false for reasons that support the account: marked, but they don't press the outline in. */
  dent?: boolean;
  /** axis indices with no input, from missingAxes() */
  unlabelled?: ReadonlyArray<number>;
  label: string;
}) {
  const pressed = dent ? presses.map((p) => p.axis) : [];
  const { ref, initial } = useMembrane(outline(radii, pressed));
  const edge = pressRadii(radii, pressed);

  return (
    <svg className="form" viewBox="-245 -200 490 400" role="img" aria-label={label}>
      <path ref={ref} d={initial} />
      {axes.map((axis, i) => {
        const [x, y] = polar(i, axes.length, SCALE + 20);
        const anchor = Math.abs(x) < 1 ? 'middle' : x > 0 ? 'start' : 'end';
        const ranks = presses.filter((p) => p.axis === i).map((p) => p.rank);
        const [px, py] = polar(i, axes.length, edge[i] * SCALE + 10);
        return (
          <g key={axis}>
            {!unlabelled.includes(i) && <text x={x} y={y + 4} textAnchor={anchor}>{AXIS_LABELS[axis]}</text>}
            {ranks.map((rank, n) => (
              <g key={rank} className="form-press" style={{ animationDelay: `${rank * 90}ms` }}>
                <circle cx={px} cy={py + n * 22} r="10" />
                <text x={px} y={py + n * 22 + 4} textAnchor="middle">{rank}</text>
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

/** Small still form for lists and fields of accounts. */
export function FormMark({ radii, size = 40, className }: { radii: ReadonlyArray<number>; size?: number; className?: string }) {
  return (
    <svg className={className ? `form-mark ${className}` : 'form-mark'} width={size} height={size} viewBox="-165 -165 330 330" aria-hidden="true">
      <path d={toPath(outline(radii))} />
    </svg>
  );
}

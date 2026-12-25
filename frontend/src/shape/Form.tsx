import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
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

/**
 * Where a label sits: beyond its point (and any markers). The top and bottom ones go above and below;
 * the slanted ones go further out, so their text clears a round outline.
 */
function labelSpot(i: number, count: number, radius: number, marks: number, captioned: boolean): [number, number] {
  const [across, up] = polar(i, count, 1);
  const reach = Math.max(72, radius * SCALE + marks);
  if (Math.abs(across) < 0.1) {
    const [x, y] = polar(i, count, reach);
    return [x, y + (up < 0 ? (captioned ? -36 : -18) : 30)];
  }
  // shortcut: capped so the text stays on a phone screen; a much longer label would need measuring.
  const [x, y] = polar(i, count, Math.min(250, reach + 28 + radius * 20));
  return [x, y + (captioned ? -3 : 5)];
}

const moveTo = ([x, y]: [number, number]) => ({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` });

/** One reason's marker: numbered on its first feature, a plain dot joined to it on any other. */
function PressMark({ rank, spots }: { rank: number; spots: Array<[number, number]> }) {
  const [[x, y], ...others] = spots;
  return (
    <g className="form-press" style={{ animationDelay: `${rank * 90}ms` }}>
      {others.map(([ox, oy]) => (
        <g key={`${ox},${oy}`}>
          <path className="form-join" d={`M${x},${y}Q${(x + ox) * 0.66},${(y + oy) * 0.66} ${ox},${oy}`} />
          <circle className="form-dot" cx={ox} cy={oy} r="5" />
        </g>
      ))}
      <circle cx={x} cy={y} r="11" />
      <text x={x} y={y + 4.5} textAnchor="middle">{rank}</text>
    </g>
  );
}

/** The account portrait: a full-size, labelled, animated form with optional numbered pushes. */
export function Form({
  radii, axes, presses = [], dent = true, unlabelled = [], captions = [], label, children,
}: {
  radii: ReadonlyArray<number>;
  axes: ReadonlyArray<Axis>;
  presses?: ReadonlyArray<Press>;
  /** false for reasons that support the account: marked, but they don't press the outline in. */
  dent?: boolean;
  /** axis indices with no input, from missingAxes() */
  unlabelled?: ReadonlyArray<number>;
  /** a second line under each axis label, by axis index */
  captions?: ReadonlyArray<string | undefined>;
  label: string;
  /** extra SVG drawn over the outline, in its coordinates */
  children?: ReactNode;
}) {
  const pressed = dent ? presses.map((p) => p.axis) : [];
  const { ref, initial } = useMembrane(outline(radii, pressed));
  const edge = pressRadii(radii, pressed);

  // Stack markers outward when several reasons land on one feature, clear of any grab points drawn as children.
  const gap = children ? 30 : 12;
  const stacked = new Map<number, number>();
  const byRank = new Map<number, Array<[number, number]>>();
  for (const { axis, rank } of presses) {
    const n = stacked.get(axis) ?? 0;
    stacked.set(axis, n + 1);
    byRank.set(rank, [...(byRank.get(rank) ?? []), polar(axis, axes.length, edge[axis] * SCALE + gap + n * 24)]);
  }

  return (
    <svg className="form" viewBox="-262 -262 524 524" role={children ? 'group' : 'img'} aria-label={label}>
      <path ref={ref} d={initial} />
      {axes.map((axis, i) => !unlabelled.includes(i) && (
        <g key={axis} className="form-label" data-axis={axis} style={moveTo(labelSpot(i, axes.length, edge[i], stacked.has(i) ? gap + 4 + ((stacked.get(i) ?? 1) - 1) * 24 : 0, Boolean(captions[i])))}>
          <text textAnchor="middle">{AXIS_LABELS[axis]}</text>
          {captions[i] && <text className="form-caption" y="17" textAnchor="middle">{captions[i]}</text>}
        </g>
      ))}
      {[...byRank].map(([rank, spots]) => <PressMark key={rank} rank={rank} spots={spots} />)}
      {children}
    </svg>
  );
}

/** Small still form for lists and fields of accounts. */
export function FormMark({ radii, size = 40, className }: { radii: ReadonlyArray<number>; size?: number; className?: string }) {
  return (
    <svg className={className ? `form-mark ${className}` : 'form-mark'} width={size} height={size} viewBox="-206 -206 412 412" aria-hidden="true">
      <path d={toPath(outline(radii))} />
    </svg>
  );
}

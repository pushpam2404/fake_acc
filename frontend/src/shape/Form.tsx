import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AXIS_LABELS, SCALE, outline, polar, pressRadii, toPath } from './geometry';
import type { Axis } from './geometry';
import { reducedMotion } from '../ui/motion';
import './form.css';

/** A rank-numbered push on one axis. */
export interface Press { axis: number; rank: number }

/** Spring the outline toward its target, writing straight to the path so React doesn't re-render per frame. */
export function useMembrane(target: Array<number>) {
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

type Spot = [number, number];
interface LabelSpot { at: Spot; anchor: 'start' | 'middle' | 'end' }

/**
 * Where a label sits: beyond its point and whatever `clear` keeps free for a marker or a grab point. The side ones run
 * outward from there, so no length of text crosses the outline.
 */
function labelSpot(i: number, edge: ReadonlyArray<number>, clear: number, captioned: boolean): LabelSpot {
  const [across, up] = polar(i, edge.length, 1);
  const [x, y] = polar(i, edge.length, Math.max(72, edge[i] * SCALE + clear));
  if (Math.abs(across) < 0.1) { return { at: [x, y + (up < 0 ? (captioned ? -34 : -16) : 30)], anchor: 'middle' }; }
  // A spike already reaches for the edge. With a dent beside it, there is room to run back inward over its tip.
  const beside = edge[up < 0 ? 0 : edge.length / 2];
  if (edge[i] > 0.85 && beside < edge[i] / 2) {
    return { at: [x + Math.sign(x) * 8, y + (up < 0 ? (captioned ? -32 : -14) : 28)], anchor: across > 0 ? 'end' : 'start' };
  }
  return { at: [x + Math.sign(x) * 14, y + (captioned ? 0 : 6) + Math.sign(up) * 8], anchor: across > 0 ? 'start' : 'end' };
}

const moveTo = ([x, y]: Spot) => ({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` });

interface Mark { rank: number; at: Spot; ends: Array<Spot>; bend?: Spot }

/**
 * One numbered marker per reason. A reason about one feature sits just outside its point; a second one there steps
 * aside along the edge. A reason about two features sits on the line that joins them.
 */
function placeMarks(presses: ReadonlyArray<Press>, spotOf: (axis: number) => Spot): Array<Mark> {
  const byRank = new Map<number, Array<number>>();
  for (const { axis, rank } of presses) { byRank.set(rank, [...(byRank.get(rank) ?? []), axis]); }
  const taken = new Map<string, number>();
  return [...byRank].map(([rank, on]) => {
    const n = taken.get(on.join()) ?? 0;
    taken.set(on.join(), n + 1);
    const step = Math.ceil(n / 2) * (n % 2 ? 1 : -1);
    const ends = on.map(spotOf);
    const [[x, y], other] = ends;
    if (!other) {
      const far = Math.hypot(x, y);
      return { rank, at: [x + (y / far) * -26 * step, y + (x / far) * 26 * step], ends: [] };
    }
    const bend: Spot = [(x + other[0]) * 0.72, (y + other[1]) * 0.72];
    const t = 0.5 + step * 0.2;
    const along = (i: 0 | 1) => (1 - t) ** 2 * ends[0][i] + 2 * t * (1 - t) * bend[i] + t ** 2 * other[i];
    return { rank, at: [along(0), along(1)], ends, bend };
  });
}

function PressMark({ mark: { rank, at: [x, y], ends, bend } }: { mark: Mark }) {
  return (
    <g className="form-press" data-rank={rank} style={{ '--rank': rank }}>
      {bend && <path className="form-join" d={`M${ends[0].join()}Q${bend.join()} ${ends[1].join()}`} />}
      {ends.map((end) => <circle key={end.join()} className="form-dot" cx={end[0]} cy={end[1]} r="5" />)}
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

  // Clear of any grab points drawn as children.
  const gap = children ? 30 : 12;
  const marks = placeMarks(presses, (axis) => polar(axis, axes.length, edge[axis] * SCALE + gap));
  const marked = new Set(presses.map((p) => p.axis));

  return (
    <div className="form">
      {/* The outline alone in its own square, on FormMark's scale, so it can travel to one without carrying text. */}
      <svg className="form-shape" viewBox="-206 -206 412 412" aria-hidden="true" data-travel><path ref={ref} d={initial} /></svg>
      <svg className="form-marks" viewBox="-262 -262 524 524" role={children ? 'group' : 'img'} aria-label={label}>
        {marks.map((mark) => mark.bend && <PressMark key={mark.rank} mark={mark} />)}
        {axes.map((axis, i) => {
          if (unlabelled.includes(i)) { return null; }
          const { at, anchor } = labelSpot(i, edge, marked.has(i) ? gap + 12 : children ? 16 : 0, Boolean(captions[i]));
          return (
            <g key={axis} className="form-label" data-axis={axis} style={moveTo(at)}>
              <text textAnchor={anchor}>{AXIS_LABELS[axis]}</text>
              {captions[i] && <text className="form-caption" y="1.08em" textAnchor={anchor}>{captions[i]}</text>}
            </g>
          );
        })}
        {marks.map((mark) => !mark.bend && <PressMark key={mark.rank} mark={mark} />)}
        {children}
      </svg>
    </div>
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

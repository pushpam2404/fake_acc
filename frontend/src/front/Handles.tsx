import type { KeyboardEvent, PointerEvent } from 'react';
import { AXIS_LABELS, SCALE, polar } from '../shape/geometry';
import type { Axis, Platform } from '../shape/geometry';
import { pullable, radiusRange, readValue, valueAt } from '../shape/pull';
import type { Scan } from '../scan/useScan';

const STEPS = new Map([['ArrowUp', 0.04], ['ArrowRight', 0.04], ['ArrowDown', -0.04], ['ArrowLeft', -0.04], ['PageUp', 0.16], ['PageDown', -0.16], ['Home', -1], ['End', 1]]);

/** A grab point on each pullable axis. Pointer and touch drag along the axis; arrows step it. */
export function Handles({ scan, axes, radii, platform }: { scan: Scan; axes: ReadonlyArray<Axis>; radii: ReadonlyArray<number>; platform: Platform }) {
  return axes.map((axis, i) => {
    const rule = pullable(axis, platform);
    if (!rule) { return null; }
    const [x, y] = polar(i, axes.length, radii[i] * SCALE);
    const value = readValue(scan.form, rule.field);

    const set = (r: number) => {
      const next = valueAt(rule, r);
      if (next === value) { return; }
      scan.edit(rule.field, next);
      // bio_length outranks description_length when both are present.
      if (rule.field === 'description_length' && scan.form.bio_length !== undefined) { scan.edit('bio_length', next); }
    };

    const drag = (e: PointerEvent<SVGGElement>) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) { return; }
      const matrix = e.currentTarget.ownerSVGElement?.getScreenCTM();
      if (!matrix) { return; }
      const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
      const [ux, uy] = polar(i, axes.length, 1);
      set((at.x * ux + at.y * uy) / SCALE);
    };

    const step = (e: KeyboardEvent) => {
      const by = STEPS.get(e.key);
      if (by === undefined) { return; }
      e.preventDefault();
      set(radii[i] + by);
    };

    const [min, max] = radiusRange(rule.top);
    return (
      <g
        key={axis}
        className="handle-point"
        role="slider"
        tabIndex={0}
        aria-label={AXIS_LABELS[axis]}
        aria-valuemin={valueAt(rule, min)}
        aria-valuemax={Math.max(valueAt(rule, max), value ?? 0)}
        aria-valuenow={value ?? 0}
        aria-valuetext={value === undefined ? 'not set' : `${value.toLocaleString('en-US')} ${rule.unit ?? ''}`}
        style={{ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` }}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={drag}
        onKeyDown={step}
      >
        <circle className="handle-hit" r="26" />
        <circle className="handle-dot" r="9" />
      </g>
    );
  });
}

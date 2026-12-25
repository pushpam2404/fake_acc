import { useRef } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { AXIS_LABELS, SCALE, polar } from '../shape/geometry';
import type { Axis, Platform } from '../shape/geometry';
import { pull, pullable, readValue } from '../shape/pull';
import type { Scan } from '../scan/useScan';

const STEPS = new Map([['ArrowUp', 0.04], ['ArrowRight', 0.04], ['ArrowDown', -0.04], ['ArrowLeft', -0.04], ['PageUp', 0.16], ['PageDown', -0.16], ['Home', -2], ['End', 2]]);

/** A grab point on each pullable axis. Pointer and touch drag along the axis; arrows step it. */
export function Handles({ scan, axes, radii, platform }: { scan: Scan; axes: ReadonlyArray<Axis>; radii: ReadonlyArray<number>; platform: Platform }) {
  // How far off the point's own radius the pointer took hold, so grabbing it doesn't change the number.
  const held = useRef(0);
  return axes.map((axis, i) => {
    const rule = pullable(axis, platform);
    if (!rule) { return null; }
    const [x, y] = polar(i, axes.length, radii[i] * SCALE);
    const value = readValue(scan.form, rule.field);

    const { max, radius, valueAt, step } = pull(axis, scan.form);

    const set = (next: number) => {
      if (next === value) { return; }
      scan.edit(rule.field, next);
      // bio_length outranks description_length when both are present.
      if (rule.field === 'description_length' && scan.form.bio_length !== undefined) { scan.edit('bio_length', next); }
    };

    const reach = (e: PointerEvent<SVGGElement>) => {
      const matrix = e.currentTarget.ownerSVGElement?.getScreenCTM();
      if (!matrix) { return 0; }
      const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
      const [ux, uy] = polar(i, axes.length, 1);
      return (at.x * ux + at.y * uy) / SCALE;
    };

    const grab = (e: PointerEvent<SVGGElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      held.current = reach(e) - (value === undefined ? radii[i] : radius(value));
    };

    const drag = (e: PointerEvent<SVGGElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId) && (e.movementX || e.movementY)) { set(valueAt(reach(e) - held.current)); }
    };

    const press = (e: KeyboardEvent) => {
      const by = STEPS.get(e.key);
      if (by === undefined) { return; }
      e.preventDefault();
      set(step(value ?? 0, by));
    };

    return (
      <g
        key={axis}
        className="handle-point"
        role="slider"
        tabIndex={0}
        aria-label={AXIS_LABELS[axis]}
        aria-valuemin={0}
        aria-valuemax={Math.max(max, value ?? 0)}
        aria-valuenow={value ?? 0}
        aria-valuetext={value === undefined ? 'not set' : `${value.toLocaleString('en-US')} ${rule.unit ?? ''}`}
        style={{ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` }}
        onPointerDown={grab}
        onPointerMove={drag}
        onKeyDown={press}
      >
        <circle className="handle-hit" r="26" />
        <circle className="handle-dot" r="9" />
      </g>
    );
  });
}

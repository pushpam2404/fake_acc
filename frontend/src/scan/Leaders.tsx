import { useLayoutEffect, useRef } from 'react';

/** The path from the picked reason to its pin, or '' while the two aren't side by side. */
function route(svg: SVGSVGElement, box: Element) {
  const button = box.querySelector('.reason-list button[data-rank][aria-pressed="true"]');
  if (!button) { return ''; }
  const stage = box.querySelector('.stage')?.getBoundingClientRect();
  const pin = box.querySelector(`.form-press[data-rank="${button.getAttribute('data-rank')}"] circle:not(.form-dot)`)?.getBoundingClientRect();
  const number = button.querySelector('.reason-rank')?.getBoundingClientRect();
  const from = button.getBoundingClientRect();
  if (!stage || !pin || !number || from.left < stage.right) { return ''; }
  const origin = svg.getBoundingClientRect();
  const [x1, y1] = [from.left - origin.left, number.top + number.height / 2 - origin.top];
  const [x2, y2] = [pin.right - origin.left, pin.top + pin.height / 2 - origin.top];
  const bend = Math.max(40, (x1 - x2) / 2);
  return `M${x1},${y1}C${x1 - bend},${y1} ${x2 + bend},${y2} ${x2},${y2}`;
}

/** A line from the picked reason to its spot on the shape. All of them at once tangle, so only the picked one. */
export function Leaders() {
  const ref = useRef<SVGSVGElement>(null);

  useLayoutEffect(() => {
    const svg = ref.current;
    const box = svg?.parentElement;
    if (!svg || !box) { return undefined; }
    const draw = () => {
      const d = route(svg, box);
      for (const path of svg.children) { path.setAttribute('d', d); }
    };
    draw();
    const watch = new ResizeObserver(draw);
    watch.observe(box);
    return () => watch.disconnect();
  });

  return (
    <svg ref={ref} className="leaders" aria-hidden="true">
      <path className="leader-under" />
      <path />
    </svg>
  );
}

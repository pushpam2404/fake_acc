import { GRAIN, PER_BALL, accountsOf, seeded } from './ballPack';
import type { Account } from './ballPack';
import { BENDS, CELL_REACH, LEVELS, LIGHT, bakeAccounts, bakeGround } from './ballSprites';

interface Grain extends Account { from: [number, number, number]; delay: number; phase: number; row: number }
interface Ball { grains: Array<Grain>; x: number; y: number; half: number; floor: number; laneLeft: number; laneWidth: number; laneTop: number; spin: number; yaw: number; pitch: number; near: number; open: number }

/** Resting tilt: the bottom of the ball leans to the viewer and to the right, away from the light, so the wrong ones show. */
const ROLL = -0.3;
const PITCH = 0.42;
const TURN = 0.17;
const DEPTH = 0.24;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => v * v * (3 - 2 * v);

function makeBall(right: number, index: number): Ball {
  const random = seeded(index * 97 + 11);
  const grains = accountsOf(right, index + 1).map((account): Grain => {
    // The pile is thickest at 50% and thins out to a tip.
    const along = random() * random();
    return {
      ...account,
      from: [along, 0.5 + (random() + random() - 1) * 0.62 * (1 - along), random() * 2 - 1],
      delay: random(),
      phase: random() * 6.28,
      row: account.wrong ? 1 + Math.floor(random() * BENDS) : 0,
    };
  });
  return { grains, x: 0, y: 0, half: 0, floor: 0, laneLeft: 0, laneWidth: 0, laneTop: 0, spin: random() * 6.28, yaw: 0, pitch: 0, near: 0, open: 0 };
}

/**
 * Draws one ball of a hundred accounts over each `[data-ball]` box in `root`. The accounts wait in a loose pile at the
 * 50% end and gather as `root` scrolls in. Sizes are read when the layout changes and never while drawing.
 */
export function startBalls(root: HTMLElement, canvas: HTMLCanvasElement): () => void {
  const context = canvas.getContext('2d');
  const spots = [...root.querySelectorAll<HTMLElement>('[data-ball]')];
  if (!context) { return () => {}; }

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const balls = spots.map((spot, i) => makeBall(Number(spot.dataset.ball), i));
  const total = balls.length * PER_BALL;
  const [sx, sy, sz, sr] = Array.from({ length: 4 }, () => new Float32Array(total));
  const cells = new Uint16Array(total);
  const order = Uint16Array.from({ length: total }, (_, i) => i);

  let sprites = bakeAccounts(1);
  let ground = bakeGround(3);
  let baked = 0;
  let density = 1;
  let bands: Array<[number, number]> = [];
  // Scroll positions: when the section can first be seen, when the gathering starts and ends, when the section is gone.
  let [shown, start, end, gone] = [0, 0, 1, 1];
  // The section's top on the page: fixed, or following the scroll between these two while it is pinned.
  let pinned = [0, 0];
  let gathered = 0;
  let frame = 0;
  let last = 0;
  let pointer: [number, number] | null = null;

  function measure() {
    const box = root.getBoundingClientRect();
    density = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(box.width * density);
    canvas.height = Math.round(box.height * density);

    bands = [];
    balls.forEach((ball, i) => {
      const at = spots[i].getBoundingClientRect();
      const lane = spots[i].closest('ul')?.getBoundingClientRect() ?? box;
      ball.half = at.width / 2;
      ball.x = at.left - box.left + ball.half;
      ball.y = at.top - box.top + ball.half * 1.04;
      ball.floor = lane.bottom - box.top;
      ball.laneTop = lane.top - box.top;
      ball.laneLeft = lane.left - box.left;
      ball.laneWidth = lane.width;
      bands.push([Math.floor(ball.laneTop - ball.half * 0.5), Math.ceil(ball.floor + ball.half * 0.75)]);
    });

    const size = balls[0].half * GRAIN * density;
    if (size !== baked) {
      baked = size;
      sprites = bakeAccounts(size * (1 + DEPTH));
      ground = bakeGround(balls[0].half * 3.4 * density);
    }

    const pin = root.parentElement ?? root;
    const track = pin.parentElement ?? root;
    if (getComputedStyle(pin).position === 'sticky') {
      const { top, height } = track.getBoundingClientRect();
      const from = top + scrollY;
      const room = height - pin.clientHeight;
      [shown, start, end, gone] = [from + room * 0.67, from + room * 0.7, from + room * 0.93, from + height];
      pinned = [from, from + room];
    } else {
      const from = box.top + scrollY;
      const furthest = document.documentElement.scrollHeight - innerHeight;
      end = Math.min(from - innerHeight * 0.1, furthest);
      [shown, start, gone] = [from - innerHeight, end - innerHeight * 0.6, from + box.height];
      pinned = [from, from];
    }
    draw(0, performance.now());
    wake();
  }

  function draw(dt: number, now: number) {
    if (!context) { return; }
    context.setTransform(density, 0, 0, density, 0, 0);
    for (const [top, bottom] of bands) { context.clearRect(0, top, canvas.width, bottom - top); }

    const target = still.matches ? 1 : clamp01((scrollY - start) / (end - start));
    gathered = still.matches ? 1 : gathered + (target - gathered) * (1 - Math.exp(-dt * 7));
    const pull = 1 - Math.exp(-dt * 5);

    balls.forEach((ball, b) => {
      const { half } = ball;
      const dx = pointer ? (pointer[0] - ball.x) / half : 9;
      const dy = pointer ? (pointer[1] - ball.y) / half : 9;
      const reach = smooth(clamp01(1 - (Math.hypot(dx, dy) - 0.5) / 1.7));
      const over = Math.abs(dx) < 1 && dy > -1 && dy < 1.9 ? 1 : 0;
      ball.near += (reach - ball.near) * pull;
      ball.open += (over - ball.open) * pull;
      ball.yaw += (dx * reach * 0.4 - ball.yaw) * pull;
      ball.pitch += (-dy * reach * 0.34 - ball.pitch) * pull;
      ball.spin += dt * TURN;

      const [cs, ss] = [Math.cos(ball.spin), Math.sin(ball.spin)];
      const [cr, sr0] = [Math.cos(ROLL), Math.sin(ROLL)];
      const [cp, sp] = [Math.cos(PITCH + ball.pitch), Math.sin(PITCH + ball.pitch)];
      const [cy, sy0] = [Math.cos(ball.yaw), Math.sin(ball.yaw)];
      let home = 0;

      ball.grains.forEach((grain, g) => {
        const i = b * PER_BALL + g;
        const t = smooth(clamp01(gathered * 1.55 - grain.delay * 0.55));
        home += t;

        const lift = grain.wrong ? 0 : -0.2 * ball.open;
        const x1 = grain.x * cs + grain.z * ss;
        const z1 = grain.z * cs - grain.x * ss;
        const x2 = x1 * cr - (grain.y + lift) * sr0;
        const y2 = x1 * sr0 + (grain.y + lift) * cr;
        const y3 = y2 * cp - z1 * sp;
        const z3 = y2 * sp + z1 * cp;
        const x4 = x2 * cy + z3 * sy0;
        const z4 = z3 * cy - x2 * sy0;

        const bulge = pointer ? Math.max(0, 1 - (x4 - dx) ** 2 - (y3 - dy) ** 2) * 0.14 : 0;
        const loosen = 1 + ball.near * (0.05 + bulge);
        const zoom = 1 / (1 - z4 * DEPTH);
        const hx = ball.x + (x4 * loosen + dx * ball.near * 0.03) * half * zoom;
        const hy = ball.y + y3 * loosen * half * zoom;

        const [fx, fy, fz] = grain.from;
        const away = 1 - t;
        const sway = Math.sin(now / 1900 + grain.phase) * half * 0.07;
        const lx = ball.laneLeft + half * 0.2 + fx * ball.laneWidth * 0.3 + sway;
        const ly = ball.laneTop + half * 0.25 + fy * (ball.floor - ball.laneTop - half * 0.5) + sway * 0.6;

        sx[i] = hx * t + lx * away;
        sy[i] = hy * t + ly * away;
        sz[i] = z4 * t + fz * 1.4 * away;
        sr[i] = 1 / (1 - (z4 * t + fz * away) * DEPTH);

        const towards = (x4 * LIGHT[0] + y3 * LIGHT[1] + z4 * LIGHT[2]) * 0.5 + 0.5;
        const outside = Math.min(1, Math.hypot(x4, y3, z4) / 0.8);
        const settled = (0.36 + 0.92 * towards) * (0.55 + 0.45 * outside) * (0.86 + 0.16 * z4);
        const loose = 0.42 + 0.3 * fz;
        const level = Math.round(clamp01(settled * t + loose * away) * (LEVELS - 1));
        cells[i] = grain.row * LEVELS + level;
      });

      home /= PER_BALL;
      const height = Math.max(0, ball.floor - ball.y - half) / half;
      const spread = 1 + height * 0.12;
      context.globalAlpha = home * home / (1 + height * 0.9);
      context.drawImage(ground, ball.x - half * 1.7 * spread, ball.floor - half * 0.567 * spread, half * 3.4 * spread, half * 1.133 * spread);
    });
    context.globalAlpha = 1;

    order.sort((a, b) => sz[a] - sz[b]);
    const { atlas, cell } = sprites;
    const reach = balls[0].half * GRAIN * CELL_REACH;
    for (const i of order) {
      const r = reach * sr[i];
      const column = cells[i] % LEVELS;
      context.drawImage(atlas, column * cell, ((cells[i] - column) / LEVELS) * cell, cell, cell, sx[i] - r, sy[i] - r, r * 2, r * 2);
    }
  }

  function tick(now: number) {
    frame = 0;
    draw(Math.min(0.05, (now - last) / 1000), now);
    last = now;
    wake();
  }

  function wake() {
    if (frame || still.matches || scrollY < shown || scrollY > gone) { return; }
    frame = requestAnimationFrame(tick);
  }

  const point = (e: PointerEvent) => { pointer = [e.clientX, e.clientY + scrollY - Math.max(pinned[0], Math.min(scrollY, pinned[1]))]; };
  const leave = () => { pointer = null; };

  const layout = new ResizeObserver(measure);
  layout.observe(root);
  layout.observe(document.body);
  const listening = new AbortController();
  const { signal } = listening;
  void document.fonts.ready.then(() => { if (!signal.aborted) { measure(); } });
  addEventListener('scroll', wake, { passive: true, signal });
  still.addEventListener('change', measure, { signal });
  root.addEventListener('pointermove', point, { signal });
  root.addEventListener('pointerdown', point, { signal });
  root.addEventListener('pointerleave', leave, { signal });
  root.addEventListener('pointercancel', leave, { signal });

  return () => {
    cancelAnimationFrame(frame);
    layout.disconnect();
    listening.abort();
  };
}

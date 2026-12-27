export const PER_BALL = 100;

/** Small seeded generator, so every visit gets the same balls. */
export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d_2b_79_f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

type Point = [number, number, number];

/**
 * A hundred equal spheres drawn to one centre and pushed apart until they sit against each other.
 * The ball comes back with radius 1, spheres included; `grain` is the radius of one sphere in it.
 */
function pack() {
  const random = seeded(7);
  const points = Array.from({ length: PER_BALL }, (): Point => [random() * 6 - 3, random() * 6 - 3, random() * 6 - 3]);
  for (let round = 0; round < 220; round++) {
    for (const p of points) { p[0] *= 0.985; p[1] *= 0.985; p[2] *= 0.985; }
    for (let i = 0; i < PER_BALL; i++) {
      for (let j = i + 1; j < PER_BALL; j++) {
        const a = points[i];
        const b = points[j];
        const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const gap = Math.hypot(d[0], d[1], d[2]);
        if (gap >= 1) { continue; }
        const push = (1 - gap) / gap / 2;
        for (let k = 0; k < 3; k++) { a[k] -= d[k] * push; b[k] += d[k] * push; }
      }
    }
  }
  const reach = Math.max(...points.map((p) => Math.hypot(...p))) + 0.5;
  return { points: points.map(([x, y, z]) => [x / reach, y / reach, z / reach]), grain: 0.5 / reach };
}

const PACK = pack();
export const GRAIN = PACK.grain;

export interface Account { x: number; y: number; z: number; wrong: boolean }

/** The accounts of one ball. The wrong ones lie together at the bottom, so the ball reads like a level. */
export function accountsOf(right: number, seed: number): Array<Account> {
  const random = seeded(seed);
  const [a, b] = [random() * 6.28, random() * 6.28];
  const turned = PACK.points.map(([x, y, z]): Point => {
    const [x1, y1] = [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
    return [x1, y1 * Math.cos(b) - z * Math.sin(b), y1 * Math.sin(b) + z * Math.cos(b)];
  });
  // y points down the screen.
  return turned.sort((p, q) => p[1] - q[1]).map(([x, y, z], i) => ({ x, y, z, wrong: i >= right }));
}

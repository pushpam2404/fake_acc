import type { AccountFeatures } from '../types';

export type Platform = 'twitter' | 'meta';
export type Axis = 'followers' | 'following' | 'posts' | 'age' | 'photo' | 'bio' | 'handle';

export const AXES: Record<Platform, ReadonlyArray<Axis>> = {
  twitter: ['followers', 'following', 'posts', 'age', 'bio', 'handle'],
  meta: ['followers', 'following', 'posts', 'photo', 'bio', 'handle'],
};

export const AXIS_LABELS: Record<Axis, string> = {
  followers: 'Followers',
  following: 'Following',
  posts: 'Posts',
  age: 'Account age',
  photo: 'Photo',
  bio: 'Bio',
  handle: 'Username',
};

/** Where an ordinary number sits, and any input we don't have: neither bulge nor dent. */
const NEUTRAL = 0.74;
const PRESS_DEPTH = 0.16;

/**
 * [value, radius] pairs, both rising, read forwards to draw and backwards to drag. Ordinary numbers share a nearly
 * flat stretch around NEUTRAL, tilted just enough that a drag still lands on one number. Below it is a dent for
 * something missing or tiny; above it a spike for something out of proportion.
 */
type Knots = ReadonlyArray<readonly [number, number]>;

export function axisKnots(axis: Axis, f: AccountFeatures): Knots {
  switch (axis) {
    case 'followers': {
      return [[0, 0.22], [10, 0.36], [100, 0.62], [1000, 0.73], [1_000_000, 0.8]];
    }
    case 'following': {
      // Judged against followers. The floor keeps a small new account from looking lopsided.
      const base = Math.max(Number.isFinite(f.followers) ? f.followers : 0, 200);
      return [[0, 0.66], [base, 0.76], [base * 3, 0.86], [base * 20, 1]];
    }
    case 'posts': {
      // Twenty a day since the account opened is a lot; an unknown age can't make any number too many.
      const age = f.account_age_days;
      const lot = typeof age === 'number' && age >= 0 ? Math.max(age, 7) * 20 : null;
      return [[0, 0.22], [1, 0.42], [10, 0.64], [100, 0.72], ...(lot === null ? [[100_000, 0.8]] as const : [[lot, 0.78], [lot * 10, 1]] as const)];
    }
    case 'age': {
      return [[0, 0.22], [7, 0.36], [30, 0.42], [180, 0.66], [365, 0.72], [5000, 0.78]];
    }
    case 'photo': {
      return [[0, 0.28], [1, 0.74]];
    }
    case 'bio': {
      return [[0, 0.28], [5, 0.42], [30, 0.68], [80, 0.74], [160, 0.78]];
    }
    case 'handle': {
      // The share of the name that is digits.
      return [[0, 0.74], [0.25, 0.77], [0.6, 1]];
    }
  }
}

function between(from: ReadonlyArray<number>, to: ReadonlyArray<number>, at: number): number {
  const x = Math.min(Math.max(...from), Math.max(from[0], at));
  const i = Math.max(1, from.findIndex((v) => v >= x));
  return to[i - 1] + ((to[i] - to[i - 1]) * (x - from[i - 1])) / (from[i] - from[i - 1]);
}

/** Counts are read on a log scale, so 10 to 100 is as far as 100 to 1,000. */
export const radiusAt = (knots: Knots, value: number) => between(knots.map(([v]) => Math.log1p(v)), knots.map(([, r]) => r), Math.log1p(value));
export const valueAt = (knots: Knots, r: number) => Math.expm1(between(knots.map(([, k]) => k), knots.map(([v]) => Math.log1p(v)), r));

function axisValue(axis: Axis, f: AccountFeatures): number | undefined {
  switch (axis) {
    case 'followers': { return f.followers; }
    case 'following': { return f.following; }
    case 'posts': { return f.post_count; }
    case 'age': { return f.account_age_days; }
    case 'photo': { return f.has_profile_pic; }
    case 'bio': { return f.bio_length ?? f.description_length; }
    case 'handle': { return f.username ? (f.username.match(/\d/g)?.length ?? 0) / f.username.length : undefined; }
  }
}

const knownRadii = (features: AccountFeatures, platform: Platform) =>
  AXES[platform].map((axis) => {
    const v = axisValue(axis, features);
    // An unknown age is stored as -1 in some files.
    if (typeof v !== 'number' || Number.isNaN(v) || (axis === 'age' && v < 0)) { return null; }
    return radiusAt(axisKnots(axis, features), Math.max(0, v));
  });

/** Six radii (0 to 1), one per axis. This draws the inputs only, never a score. */
export function axisRadii(features: AccountFeatures, platform: Platform): Array<number> {
  const known = knownRadii(features, platform);
  const n = known.length;
  // A missing input sits between its neighbours, so it adds neither a bulge nor a dent.
  return known.map((r, i) => r ?? ((known[(i + n - 1) % n] ?? NEUTRAL) + (known[(i + 1) % n] ?? NEUTRAL)) / 2);
}

/** Indices of the axes these features say nothing about; their labels are left off. */
export function missingAxes(features: AccountFeatures, platform: Platform): Array<number> {
  return knownRadii(features, platform).flatMap((r, i) => (r === null ? [i] : []));
}

export const NEUTRAL_RADII: Array<number> = Array.from({ length: 6 }, () => NEUTRAL);

export function pressRadii(radii: ReadonlyArray<number>, pressed: ReadonlyArray<number>): Array<number> {
  return radii.map((v, i) => (pressed.includes(i) ? Math.max(0.1, v - PRESS_DEPTH) : v));
}

/** Twelve outline radii: the six axes plus a waist between each pair, pinched harder the less even the account is. */
export function outline(radii: ReadonlyArray<number>, pressed: ReadonlyArray<number> = []): Array<number> {
  // Ordinary numbers differ by up to 0.12 (see axisKnots), and that much still counts as even.
  const pinch = 0.42 * Math.max(0, Math.max(...radii) - Math.min(...radii) - 0.12);
  const r = pressRadii(radii, pressed);
  return r.flatMap((a, i) => [a, ((a + r[(i + 1) % r.length]) / 2) * (1 - pinch)]);
}

export const SCALE = 200;

export function polar(index: number, count: number, radius: number): [number, number] {
  const a = (index / count) * 2 * Math.PI - Math.PI / 2;
  return [Math.cos(a) * radius, Math.sin(a) * radius];
}

const f = (v: number) => v.toFixed(1);

/** Closed smooth path through the outline points (Catmull-Rom as cubic beziers). */
export function toPath(points: ReadonlyArray<number>): string {
  const n = points.length;
  const p = points.map((r, i) => polar(i, n, r * SCALE));
  const segments = p.map((p1, i) => {
    const p0 = p[(i - 1 + n) % n];
    const p2 = p[(i + 1) % n];
    const p3 = p[(i + 2) % n];
    return `C${f(p1[0] + (p2[0] - p0[0]) / 7)},${f(p1[1] + (p2[1] - p0[1]) / 7)} ${f(p2[0] - (p3[0] - p1[0]) / 7)},${f(p2[1] - (p3[1] - p1[1]) / 7)} ${f(p2[0])},${f(p2[1])}`;
  });
  return `M${f(p[0][0])},${f(p[0][1])}${segments.join('')}Z`;
}

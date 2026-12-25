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
  handle: 'Handle',
};

/** Where an input we don't have sits: a plain middle, neither bulge nor dent. */
const NEUTRAL = 0.7;
const PRESS_DEPTH = 0.16;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const logScale = (v: number, full: number) => clamp(Math.log10(1 + Math.max(0, v)) / Math.log10(1 + full));

function axisValue(axis: Axis, f: AccountFeatures): number | null {
  switch (axis) {
    case 'followers': {
      return logScale(f.followers, 5000);
    }
    case 'following': {
      return logScale(f.following, 2000);
    }
    case 'posts': {
      return logScale(f.post_count, 2000);
    }
    case 'age': {
      return typeof f.account_age_days === 'number' ? logScale(f.account_age_days, 2000) : null;
    }
    case 'photo': {
      return typeof f.has_profile_pic === 'number' ? (f.has_profile_pic ? 0.8 : 0) : null;
    }
    case 'bio': {
      const length = f.bio_length ?? f.description_length;
      return typeof length === 'number' ? Math.sqrt(clamp(length / 120)) : null;
    }
    case 'handle': {
      const name = f.username;
      if (!name) { return null; }
      return 0.8 * (1 - (name.match(/\d/g)?.length ?? 0) / name.length);
    }
  }
}

/** Six radii (0 to 1), one per axis. This draws the inputs only, never a score. */
export function axisRadii(features: AccountFeatures, platform: Platform): Array<number> {
  return AXES[platform].map((axis) => {
    const v = axisValue(axis, features);
    // The power widens the gap between small and large, so disproportion reads at a glance.
    return v === null ? NEUTRAL : 0.14 + 0.86 * v ** 1.5;
  });
}

export const NEUTRAL_RADII: Array<number> = Array.from({ length: 6 }, () => NEUTRAL);

/** Twelve outline radii: the six axes, plus a waist between each pair that pinches when they disagree. */
export function outline(radii: ReadonlyArray<number>, pressed: ReadonlyArray<number> = []): Array<number> {
  const r = radii.map((v, i) => (pressed.includes(i) ? Math.max(0.1, v - PRESS_DEPTH) : v));
  return r.flatMap((a, i) => {
    const b = r[(i + 1) % r.length];
    return [a, ((a + b) / 2) * (1 - 0.6 * Math.abs(a - b))];
  });
}

export const SCALE = 160;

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

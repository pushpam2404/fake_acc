import type { AccountFeatures } from '../types';
import { radius } from './geometry';
import type { Axis, Platform } from './geometry';

type Field = 'followers' | 'following' | 'post_count' | 'account_age_days' | 'description_length' | 'bio_length';

/** The axes a visitor can pull, and the number each one sets. The inverse of axisValue in geometry.ts. */
export function pullable(axis: Axis, platform: Platform) {
  const rules: Partial<Record<Axis, { field: Field; top: number; cap: number; value: (v: number) => number; unit?: string }>> = {
    followers: { field: 'followers', top: 1, cap: 5000, value: (v) => logValue(v, 5000) },
    following: { field: 'following', top: 1, cap: 2000, value: (v) => logValue(v, 2000) },
    posts: { field: 'post_count', top: 1, cap: 2000, value: (v) => logValue(v, 2000) },
    age: { field: 'account_age_days', top: 0.8, cap: 365, value: (v) => logValue(v / 0.8, 365), unit: 'days' },
    bio: { field: platform === 'meta' ? 'bio_length' : 'description_length', top: 1, cap: 120, value: (v) => Math.round(v * v * 120), unit: 'characters' },
  };
  return rules[axis];
}

const logValue = (v: number, full: number) => Math.round((1 + full) ** v - 1);

export const radiusRange = (top: number) => [radius(0), radius(top)] as const;

/** The input value that would put this axis at outline radius `r`. */
export function valueAt(rule: NonNullable<ReturnType<typeof pullable>>, r: number): number {
  const [min, max] = radiusRange(rule.top);
  const clamped = Math.min(max, Math.max(min, r));
  return rule.value(((clamped - min) / (1 - min)) ** (1 / 1.5));
}

export function readValue(features: AccountFeatures, field: Field): number | undefined {
  const v = field === 'description_length' ? features.bio_length ?? features.description_length : features[field];
  return typeof v === 'number' && v >= 0 ? v : undefined;
}

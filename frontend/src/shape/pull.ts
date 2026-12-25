import type { AccountFeatures } from '../types';
import { axisKnots, radiusAt, valueAt } from './geometry';
import type { Axis, Platform } from './geometry';

type Field = 'followers' | 'following' | 'post_count' | 'account_age_days' | 'description_length' | 'bio_length';

/** The axes a visitor can pull, and the number each one sets. */
export function pullable(axis: Axis, platform: Platform) {
  const rules: Partial<Record<Axis, { field: Field; unit?: string }>> = {
    followers: { field: 'followers' },
    following: { field: 'following' },
    posts: { field: 'post_count' },
    age: { field: 'account_age_days', unit: 'days' },
    bio: { field: platform === 'meta' ? 'bio_length' : 'description_length', unit: 'characters' },
  };
  return rules[axis];
}

/** Two figures are as fine as a drag can aim. */
const tidy = (v: number) => (v < 100 ? Math.round(v) : Number(v.toPrecision(2)));

export function pull(axis: Axis, features: AccountFeatures) {
  const knots = axisKnots(axis, features);
  const max = Math.max(...knots.map(([v]) => v));
  return {
    max: tidy(max),
    radius: (value: number) => radiusAt(knots, value),
    /** The number that puts this axis at outline radius `r`. */
    valueAt: (r: number) => tidy(valueAt(knots, r)),
    /** `by` as a share of the whole range, on the same log scale; always moves at least one. */
    step: (value: number, by: number) => {
      const next = tidy(Math.expm1(Math.min(Math.log1p(max), Math.max(0, Math.log1p(value) + by * Math.log1p(max)))));
      return next === value ? Math.max(0, value + Math.sign(by)) : next;
    },
  };
}

export function readValue(features: AccountFeatures, field: Field): number | undefined {
  const v = field === 'description_length' ? features.bio_length ?? features.description_length : features[field];
  return typeof v === 'number' && v >= 0 ? v : undefined;
}

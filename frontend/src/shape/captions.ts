import type { AccountFeatures } from '../types';
import type { Axis, Platform } from './geometry';
import { pullable, readValue } from './pull';

const LONGEST = 14;
const shorten = (name: string) => (name.length > LONGEST ? `${name.slice(0, LONGEST - 1)}…` : name);

/** The account's own number for each axis, written under its label. */
export function captionsFor(axes: ReadonlyArray<Axis>, features: AccountFeatures, platform: Platform) {
  return axes.map((axis) => {
    if (axis === 'handle') { return shorten(features.username ?? ''); }
    if (axis === 'photo') { return features.has_profile_pic ? 'their own' : 'default'; }
    const rule = pullable(axis, platform);
    if (!rule) { return undefined; }
    const value = readValue(features, rule.field);
    if (value === undefined) { return 'not set'; }
    if (axis === 'bio') { return value === 0 ? 'empty' : `${value} characters`; }
    return `${value.toLocaleString('en-US')}${rule.unit === 'days' ? (value === 1 ? ' day' : ' days') : ''}`;
  });
}

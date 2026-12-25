import type { AccountFeatures, ReadFeatures } from '../types';

/** Fills the form with what the page showed. Counts it didn't show stay empty for the person to type. */
export function toForm(raw: ReadFeatures): AccountFeatures {
  const read = Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== null));
  return { followers: Number.NaN, following: Number.NaN, ...read };
}

import { AXES, NEUTRAL_RADII, axisRadii, missingAxes } from '../shape/geometry';
import type { Press } from '../shape/Form';
import { isRanked, reasonAxes, splitReasons, supportsAccount } from '../shape/reasons';
import type { Scan } from './useScan';

/** What can honestly be drawn for the current inputs: the shape, and a verdict only if it is about them. */
export function readScan(scan: Scan, picked: number | null = null) {
  const current = scan.scored && !scan.stale ? scan.scored : null;
  // A link scan that read nothing has no verdict, no reasons and no shape of its own.
  const live = current?.link === 'unread' ? null : current;
  const unread = current !== null && live === null;
  const platform = live?.platform ?? scan.platform;
  const features = live?.features ?? scan.form;
  const axes = AXES[platform];
  const { model, content } = splitReasons(live?.result.reasons ?? []);
  const ranked = isRanked(model);
  const chosen = picked !== null && picked < model.length ? picked : null;
  const presses: Array<Press> = ranked
    ? model.flatMap((reason, i) => (chosen === null || chosen === i
      ? reasonAxes(reason).flatMap((a) => (axes.includes(a) ? [{ axis: axes.indexOf(a), rank: i + 1 }] : []))
      : []))
    : [];
  return {
    live, unread, platform, features, axes, model, content, ranked, chosen, presses,
    radii: unread ? NEUTRAL_RADII : axisRadii(features, platform),
    unlabelled: unread ? axes.map((_, i) => i) : missingAxes(features, platform),
    dent: !supportsAccount(model),
  };
}

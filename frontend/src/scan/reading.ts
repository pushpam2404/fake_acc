import { AXES, NEUTRAL_RADII, axisRadii, missingAxes } from '../shape/geometry';
import { captionsFor } from '../shape/captions';
import { isRanked, reasonPresses, splitReasons, supportsAccount } from '../shape/reasons';
import type { Scan } from './useScan';

/** What can honestly be drawn for the current inputs: the shape, and a verdict only if it is about them. */
export function readScan(scan: Scan, picked: number | null = null) {
  const live = scan.scored && !scan.stale ? scan.scored : null;
  // A link that didn't show enough has no verdict, no reasons and no shape of its own.
  const unread = scan.unread !== null && !scan.stale;
  // While a link is being read, the form still holds the last account's numbers.
  const reading = scan.busy === 'url';
  const blank = unread || reading;
  const platform = live?.platform ?? scan.platform;
  const features = live?.features ?? scan.form;
  const axes = AXES[platform];
  const { model, content } = splitReasons(live?.result.reasons ?? []);
  const ranked = isRanked(model);
  const chosen = picked !== null && picked < model.length ? picked : null;
  const presses = ranked ? reasonPresses(model, axes, chosen) : [];
  return {
    live, unread, platform, features, axes, model, content, ranked, chosen, presses,
    captions: captionsFor(axes, features, platform),
    radii: blank ? NEUTRAL_RADII : axisRadii(features, platform),
    unlabelled: blank ? axes.map((_, i) => i) : missingAxes(features, platform),
    dent: !supportsAccount(model),
  };
}

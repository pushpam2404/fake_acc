import type { AccountFeatures } from '../types';

/**
 * A link scan that reads nothing still returns a score, computed from zeros (or guesses off the handle).
 * The success flag only comes back when the page reader failed, and a partial read can report success with
 * no counts, so check both.
 */
export function isUnread(raw: AccountFeatures): boolean {
  return raw.scrape_success === false || (!raw.followers && !raw.following);
}

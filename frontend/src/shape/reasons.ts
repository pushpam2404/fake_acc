import type { Axis } from './geometry';

// Ordered most specific first: several ratio and posting sentences also mention "followers" or "following".
const RULES: ReadonlyArray<[RegExp, ReadonlyArray<Axis>]> = [
  [/posts\/day|posting (tempo|cadence|frequency|density|activity|timeline)|published posts|post (volume|count)/i, ['posts']],
  [/account (creation|footprint|tenure|age)|tenure \(|created only/i, ['age']],
  [/\burl\b|unverified account|verified account/i, []],
  [/username|handle/i, ['handle']],
  [/biography|profile description|\bbio\b/i, ['bio']],
  [/profile picture|avatar|visual identity/i, ['photo']],
  [/ratio|reputation|followers vs|public figure footprint|audience distribution/i, ['followers', 'following']],
  [/following|accounts followed|followed accounts/i, ['following']],
  [/follower/i, ['followers']],
];

/** The inputs a reason sentence talks about. Empty means it stays as text. */
export function reasonAxes(reason: string): ReadonlyArray<Axis> {
  return RULES.find(([pattern]) => pattern.test(reason))?.[1] ?? [];
}

const THREAT_PREFIX = 'Threat Forensics: ';

/** URL scans put content findings ahead of the model's ranked reasons; only the latter are "strongest first". */
export function splitReasons(reasons: ReadonlyArray<string>) {
  return {
    model: reasons.filter((r) => !r.startsWith(THREAT_PREFIX)),
    content: reasons.flatMap((r) => (r.startsWith(THREAT_PREFIX) ? [r.slice(THREAT_PREFIX.length)] : [])),
  };
}

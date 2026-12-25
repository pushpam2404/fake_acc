import type { Press } from './Form';
import type { Axis } from './geometry';

// Ordered most specific first: several ratio and posting sentences also mention "followers" or "following".
const RULES: ReadonlyArray<[RegExp, ReadonlyArray<Axis>]> = [
  [/posts\/day|posting (tempo|cadence|frequency|density|activity|timeline)|published posts|post (volume|count)|\ba day\b|posts in total|how it posts/i, ['posts']],
  [/account (creation|footprint|tenure|age)|tenure \(|created only|days? old/i, ['age']],
  [/\burl\b|unverified account|verified account/i, []],
  [/username|handle/i, ['handle']],
  [/biography|profile description|\bbio\b/i, ['bio']],
  [/profile picture|avatar|visual identity/i, ['photo']],
  [/ratio|reputation|followers vs|public figure footprint|audience distribution|than it follows|followers (and follows|for)\b/i, ['followers', 'following']],
  [/following|accounts followed|followed accounts|\bit follows\b/i, ['following']],
  [/follower/i, ['followers']],
];

/** The inputs a reason sentence talks about. Empty means it stays as text. */
export function reasonAxes(reason: string): ReadonlyArray<Axis> {
  return RULES.find(([pattern]) => pattern.test(reason))?.[1] ?? [];
}

/** Numbered pushes for the ranked reasons, or only the picked one. */
export function reasonPresses(reasons: ReadonlyArray<string>, axes: ReadonlyArray<Axis>, chosen: number | null): Array<Press> {
  return reasons.flatMap((reason, i) => (chosen === null || chosen === i
    ? reasonAxes(reason).flatMap((a) => (axes.includes(a) ? [{ axis: axes.indexOf(a), rank: i + 1 }] : []))
    : []));
}

// The wording predict.py uses for evidence that the account is authentic.
const SUPPORTS = /authentic|high-authority|creator\/public|selective personal|balanced peer|moderate reciprocal|organic (posting|human|engagement)|established (account|follower)|strong network|natural (username|posting)|low numerical|standard handle|verified account badge|well-developed|normal following|genuine (user|human)|consistent posting|\breal (accounts?|person|people)\b/i;

/** Whether the model's ranked reasons argue for the account. A response only ever uses one direction. */
export function supportsAccount(modelReasons: ReadonlyArray<string>): boolean {
  return modelReasons.length > 0 && SUPPORTS.test(modelReasons[0]);
}

// predict.py's stand-ins for when SHAP gives nothing: general sentences, in no particular order.
const UNRANKED = /aligns with authentic human social benchmarks|healthy profile tenure|organic human operation|anomalous telemetry metrics|^overall,|several numbers together/i;

export function isRanked(modelReasons: ReadonlyArray<string>): boolean {
  return !modelReasons.some((r) => UNRANKED.test(r));
}

// Older stored cases still carry the first wording.
const THREAT_PREFIX = /^(Threat Forensics|In the posts and bio|In the name): /;

/** URL scans put content findings ahead of the model's ranked reasons; only the latter are "strongest first". */
export function splitReasons(reasons: ReadonlyArray<string>) {
  return {
    model: reasons.filter((r) => !THREAT_PREFIX.test(r)),
    content: reasons.flatMap((r) => (THREAT_PREFIX.test(r) ? [r.replace(THREAT_PREFIX, '')] : [])),
  };
}

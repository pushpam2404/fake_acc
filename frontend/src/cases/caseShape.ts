import type { Press } from '../shape/Form';
import { AXES, NEUTRAL_RADII } from '../shape/geometry';
import type { Platform } from '../shape/geometry';
import { isRanked, reasonAxes, splitReasons, supportsAccount } from '../shape/reasons';
import type { Case, CaseStatus } from '../types';
import type { Classification } from '../ui/verdict';

// Neutral unpressed radius and equal dent depth for cases without stored numbers.
// Form subtracts its own 0.16 press depth when dent=true, so drawerBase sits 0.16 above CASE_DENT.
const CASE_BASE = 0.8;
const CASE_DENT = 0.24;
const FORM_PRESS_DEPTH = 0.16;

export const STATUS_ORDER: ReadonlyArray<CaseStatus> = [
  'FLAGGED',
  'UNDER_REVIEW',
  'REPORT_SENT',
  'TAKEDOWN_CONFIRMED',
];

export const NEXT_STATUS: Partial<Record<CaseStatus, CaseStatus>> = {
  FLAGGED: 'UNDER_REVIEW',
  UNDER_REVIEW: 'REPORT_SENT',
  REPORT_SENT: 'TAKEDOWN_CONFIRMED',
};

export const STATUS_LABELS: Record<CaseStatus, string> = {
  FLAGGED: 'Flagged',
  UNDER_REVIEW: 'Under review',
  REPORT_SENT: 'Report sent',
  TAKEDOWN_CONFIRMED: 'Takedown confirmed',
};

export const ACTION_LABELS: Partial<Record<CaseStatus, string>> = {
  FLAGGED: 'Move to under review',
  UNDER_REVIEW: 'Mark report sent',
  REPORT_SENT: 'Confirm takedown',
};

const PRIORITY_RANK: Record<CaseStatus, number> = {
  FLAGGED: 0,
  UNDER_REVIEW: 1,
  REPORT_SENT: 2,
  TAKEDOWN_CONFIRMED: 3,
};

export function needsDecision(status: CaseStatus): boolean {
  return status === 'FLAGGED' || status === 'UNDER_REVIEW';
}

export function sortCasesByPriority(cases: ReadonlyArray<Case>): Array<Case> {
  return [...cases].sort((a, b) => {
    const rankDiff = PRIORITY_RANK[a.status] - PRIORITY_RANK[b.status];
    if (rankDiff !== 0) { return rankDiff; }
    const timeA = Date.parse(a.created_at) || 0;
    const timeB = Date.parse(b.created_at) || 0;
    // Active cases: longest waiting first. Closed cases: most recent first.
    return a.status === 'TAKEDOWN_CONFIRMED' ? timeB - timeA : timeA - timeB;
  });
}

export function toPlatform(platform: string): Platform {
  return platform === 'meta' ? 'meta' : 'twitter';
}

export function platformLabel(platform: string): string {
  return platform === 'meta' ? 'Meta' : 'X';
}

export function platformFullLabel(platform: string): string {
  return platform === 'meta' ? 'Instagram / Facebook (Meta)' : 'X';
}

export function toCaseStatus(value: string): CaseStatus | null {
  return STATUS_ORDER.find((s) => s === value) ?? null;
}

export function toClassification(value: string): Classification | null {
  if (value === 'FAKE' || value === 'SUSPICIOUS' || value === 'REAL') {
    return value;
  }
  return null;
}

export function caseReasonData(reasons: ReadonlyArray<string>, platform: Platform, chosen: number | null = null) {
  const axes = AXES[platform];
  const { model, content } = splitReasons(reasons);
  const ranked = isRanked(model);
  const dent = !supportsAccount(model);
  const validChosen = ranked && chosen !== null && chosen < model.length ? chosen : null;
  const presses: Array<Press> = !ranked ? [] : model.flatMap((reason, i) =>
    validChosen === null || validChosen === i
      ? reasonAxes(reason).flatMap((axis) => (axes.includes(axis) ? [{ axis: axes.indexOf(axis), rank: i + 1 }] : []))
      : [],
  );
  const allPressedAxes = dent && ranked
    ? [...new Set(model.flatMap((reason) => reasonAxes(reason).flatMap((axis) => (axes.includes(axis) ? [axes.indexOf(axis)] : []))))]
    : [];
  const activePressedAxes = dent && ranked ? [...new Set(presses.map((p) => p.axis))] : [];
  const hasMapped = allPressedAxes.length > 0;
  const radii = hasMapped
    ? axes.map((_, i) => (allPressedAxes.includes(i) ? CASE_DENT : CASE_BASE))
    : NEUTRAL_RADII;
  const formRadii = hasMapped
    ? axes.map((_, i) => (activePressedAxes.includes(i) ? CASE_DENT + FORM_PRESS_DEPTH : CASE_BASE))
    : NEUTRAL_RADII;
  return {
    axes,
    model,
    content,
    ranked,
    dent,
    hasMapped,
    validChosen,
    presses,
    radii,
    formRadii,
  };
}

export function formatDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) { return iso; }
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isSameInstant(a: string, b: string): boolean {
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (Number.isNaN(ta) || Number.isNaN(tb)) { return a === b; }
  return Math.abs(ta - tb) < 1000;
}

export function formatWaitAge(iso: string): string | null {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) { return null; }
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60_000));
  if (mins < 1) { return 'just now'; }
  if (mins < 60) { return `${mins}m ago`; }
  const hours = Math.round(mins / 60);
  if (hours < 48) { return `${hours}h ago`; }
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export function countByStatus(cases: ReadonlyArray<Case>): Record<CaseStatus, number> {
  const counts: Record<CaseStatus, number> = {
    FLAGGED: 0,
    UNDER_REVIEW: 0,
    REPORT_SENT: 0,
    TAKEDOWN_CONFIRMED: 0,
  };
  for (const c of cases) {
    counts[c.status] += 1;
  }
  return counts;
}

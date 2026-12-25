import { CircleCheck, Eye, Flag, Send } from 'lucide-react';
import { ACTION_LABELS, NEXT_STATUS, STATUS_LABELS, STATUS_ORDER, formatDate } from './cases/caseShape';
import type { CaseStatus, CaseSummary } from './types';

export { ACTION_LABELS, NEXT_STATUS, STATUS_LABELS, STATUS_ORDER, formatDate };

const STATUS_ICONS: Record<CaseStatus, typeof Flag> = {
  FLAGGED: Flag,
  UNDER_REVIEW: Eye,
  REPORT_SENT: Send,
  TAKEDOWN_CONFIRMED: CircleCheck,
};

/** Neutral status label with icon and text. Verdicts use <VerdictTag>, never this. */
export function StatusBadge({ status }: { status: CaseStatus }) {
  const Icon = STATUS_ICONS[status];
  return (
    <span className="tag">
      <Icon size={13} strokeWidth={2.2} aria-hidden="true" />
      {STATUS_LABELS[status]}
    </span>
  );
}

/** Plain summary sentence replacing the legacy stat-card row. */
export function SummaryLine({ summary, loading }: { summary: CaseSummary | null; loading: boolean }) {
  if (loading && !summary) {
    return <p className="cases-summary muted">Loading case totals…</p>;
  }
  if (!summary) {
    return null;
  }
  const takedownText =
    typeof summary.avg_time_to_takedown_hours === 'number'
      ? ` Average time to takedown: ${summary.avg_time_to_takedown_hours.toFixed(1)} h.`
      : ' No confirmed takedowns yet.';
  return (
    <p className="cases-summary">
      <strong className="tnum">{summary.total_flagged}</strong> {summary.total_flagged === 1 ? 'case' : 'cases'} opened —{' '}
      <strong className="tnum">{summary.pending_review}</strong> waiting for review,{' '}
      <strong className="tnum">{summary.reports_sent}</strong> {summary.reports_sent === 1 ? 'report' : 'reports'} sent,{' '}
      <strong className="tnum">{summary.takedowns_confirmed}</strong> {summary.takedowns_confirmed === 1 ? 'takedown' : 'takedowns'} confirmed.
      {takedownText}
    </p>
  );
}

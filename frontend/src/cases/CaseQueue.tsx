import { ChevronRight } from 'lucide-react';
import { StatusBadge } from '../EscalationShared';
import { FormMark } from '../shape/Form';
import type { Case, CaseStatus } from '../types';
import { VerdictTag } from '../ui/VerdictTag';
import { splitReasons } from '../shape/reasons';
import { SampleTag } from './SampleTag';
import {
  ACTION_LABELS,
  NEXT_STATUS,
  caseReasonData,
  formatDate,
  formatWaitAge,
  isSameInstant,
  platformLabel,
  toPlatform,
} from './caseShape';

interface CaseQueueProps {
  cases: ReadonlyArray<Case>;
  updatingId: string | null;
  recentId: string | null;
  onOpen: (caseItem: Case) => void;
  onAdvance: (caseItem: Case, nextStatus: CaseStatus) => void;
}

export function CaseQueue({ cases, updatingId, recentId, onOpen, onAdvance }: CaseQueueProps) {
  return (
    <div className="table-wrap">
      <table className="table cases-table">
        <colgroup>
          <col className="cases-col-form" />
          <col className="cases-col-account" />
          <col className="cases-col-verdict" />
          <col className="cases-col-why" />
          <col className="cases-col-status" />
          <col className="cases-col-date" />
          <col className="cases-col-actions" />
        </colgroup>
        <thead>
          <tr>
            <th aria-label="Account shape" />
            <th>Account</th>
            <th>Verdict</th>
              <th className="cases-cell-why">Why</th>
            <th>Status</th>
            <th>Opened</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {cases.map((c) => {
            const nextStatus = NEXT_STATUS[c.status];
            const busy = updatingId === c.id;
            const { radii, hasMapped } = caseReasonData(c.reasons, toPlatform(c.platform));
            const { model, content } = splitReasons(c.reasons);
            const waitAge = formatWaitAge(c.created_at);
            const hasUpdate = !isSameInstant(c.created_at, c.updated_at);
            const reviewer = c.reviewed_by && c.reviewed_by !== 'Unassigned' ? c.reviewed_by : null;

            return (
              <tr
                key={c.id}
                data-case={c.id}
                data-recent={recentId === c.id ? 'true' : undefined}
                onClick={() => onOpen(c)}
              >
                <td className="cases-row-form">
                  <FormMark radii={radii} size={56} className={hasMapped ? undefined : 'case-mark-unmapped'} />
                </td>
                <td className="cases-cell-account">
                  <button
                    type="button"
                    className="cases-account-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(c);
                    }}
                  >
                    <span className="cases-account-name handle">@{c.handle}</span>
                    <SampleTag handle={c.handle} score={c.risk_score} />
                    <span className="cases-account-meta">
                      {platformLabel(c.platform)}
                      {reviewer ? ` · ${reviewer}` : ' · Unassigned'}
                      {c.report_generated ? ' · Report ready' : ''}
                    </span>
                  </button>
                </td>
                <td className="cases-cell-verdict">
                  <div className="cases-verdict-cell">
                    <VerdictTag classification={c.classification} />
                    <span className="cases-score tnum">{c.risk_score.toFixed(1)} / 100</span>
                  </div>
                </td>
                <td className="cases-cell-why">{model[0] ?? content[0] ?? 'No reason stored.'}</td>
                <td className="cases-cell-status">
                  <StatusBadge status={c.status} />
                </td>
                <td className="cases-cell-date">
                  <div className="cases-date">
                    <span className="tnum">{formatDate(c.created_at)}</span>
                    <small>
                      {waitAge ?? ''}
                      {hasUpdate ? `${waitAge ? ' · ' : ''}Updated ${formatDate(c.updated_at)}` : ''}
                    </small>
                  </div>
                </td>
                <td
                  className="cases-cell-actions"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="cases-actions-cell">
                    <button
                      type="button"
                      className="btn btn-s"
                      onClick={() => onOpen(c)}
                    >
                      Review <ChevronRight size={14} aria-hidden="true" />
                    </button>
                    {nextStatus && (
                      <button
                        type="button"
                        className="btn btn-s"
                        disabled={busy}
                        onClick={() => onAdvance(c, nextStatus)}
                      >
                        {busy && <span className="spinner" aria-hidden="true" />}
                        {ACTION_LABELS[c.status]}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

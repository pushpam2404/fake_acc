import { useState } from 'react';
import { ChevronRight, Circle, CircleCheck, FileText, Flag, Eye, Send } from 'lucide-react';
import { errMsg, getCaseReport, updateCaseStatus } from './api';
import {
  ACTION_LABELS,
  NEXT_STATUS,
  STATUS_LABELS,
  STATUS_ORDER,
  StatusBadge,
  formatDate,
} from './EscalationShared';
import {
  caseReasonData,
  isSameInstant,
  platformFullLabel,
  toPlatform,
} from './cases/caseShape';
import { Form } from './shape/Form';
import { reasonAxes } from './shape/reasons';
import type { Case, CaseReport, CaseStatus } from './types';
import { Dialog } from './ui/Dialog';
import { ErrorNote } from './ui/States';
import { Toasts } from './ui/Toast';
import type { Toast } from './ui/Toast';
import { VERDICTS } from './ui/verdict';
import { SampleTag } from './cases/SampleTag';

const TRAIL_ICONS: Record<CaseStatus, typeof Flag> = {
  FLAGGED: Flag,
  UNDER_REVIEW: Eye,
  REPORT_SENT: Send,
  TAKEDOWN_CONFIRMED: CircleCheck,
};

interface CaseDrawerProps {
  caseItem: Case;
  onClose: () => void;
  onStatusUpdate: (updated: Case) => void;
  onReportGenerated: (report: CaseReport) => void;
  showToasts: boolean;
  toasts: Array<Toast>;
  onDismissToast: (id: number) => void;
  addToast: (msg: string, type: Toast['type']) => void;
}

export function CaseDrawer({
  caseItem,
  onClose,
  onStatusUpdate,
  onReportGenerated,
  showToasts,
  toasts,
  onDismissToast,
  addToast,
}: CaseDrawerProps) {
  const [updating, setUpdating] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [reviewedBy, setReviewedBy] = useState(
    caseItem.reviewed_by && caseItem.reviewed_by !== 'Unassigned' ? caseItem.reviewed_by : '',
  );

  const nextStatus = NEXT_STATUS[caseItem.status];
  const platform = toPlatform(caseItem.platform);
  const { axes, model, content, ranked, dent, hasMapped, validChosen, presses, formRadii } = caseReasonData(
    caseItem.reasons,
    platform,
    picked,
  );
  const { label: verdictLabel, Icon: VerdictIcon } = VERDICTS[caseItem.classification];
  const currentIndex = STATUS_ORDER.indexOf(caseItem.status);
  const hasUpdate = !isSameInstant(caseItem.created_at, caseItem.updated_at);

  const handleAdvanceStatus = async () => {
    if (!nextStatus || updating) { return; }
    setUpdating(true);
    setActionError(null);
    try {
      const name = reviewedBy.trim() || undefined;
      const updated = await updateCaseStatus(caseItem.id, nextStatus, name);
      onStatusUpdate(updated);
      addToast(`@${caseItem.handle} moved to ${STATUS_LABELS[nextStatus]}`, 'success');
    } catch (error) {
      setActionError(errMsg(error, 'Could not update the case status.'));
    } finally {
      setUpdating(false);
    }
  };

  const handleGenerateReport = async () => {
    if (generatingReport) { return; }
    setGeneratingReport(true);
    setActionError(null);
    try {
      const report = await getCaseReport(caseItem.id);
      onReportGenerated(report);
    } catch (error) {
      setActionError(errMsg(error, 'Could not generate the report.'));
    } finally {
      setGeneratingReport(false);
    }
  };

  const title = (
    <div className="drawer-title">
      <h2 className="handle">@{caseItem.handle}</h2>
      <SampleTag handle={caseItem.handle} score={caseItem.risk_score} />
      <div className="drawer-meta">
        <span>{platformFullLabel(caseItem.platform)}</span>
        <span aria-hidden="true">·</span>
        <span className="mono" title={caseItem.id}>
          {caseItem.id.length <= 18 ? caseItem.id : `${caseItem.id.slice(0, 8)}…`}
        </span>
        <StatusBadge status={caseItem.status} />
      </div>
    </div>
  );

  return (
    <Dialog title={title} onClose={onClose} drawer>
      <section className="drawer-stage" data-verdict={caseItem.classification}>
        <h3>
          <VerdictIcon size="0.82em" strokeWidth={2.5} aria-hidden="true" />
          {verdictLabel}
        </h3>
        <p className="drawer-stage-lead">
          Risk score <strong className="tnum">{caseItem.risk_score.toFixed(1)}</strong> out of 100, where 100 is fake or bot.
        </p>
        <div className={hasMapped ? 'drawer-form' : 'drawer-form case-form-unmapped'}>
          <Form
            radii={formRadii}
            axes={axes}
            presses={presses}
            dent={dent}
            label={
              hasMapped
                ? `Neutral shape for @${caseItem.handle} with equal dents where the ranked reasons push. ${verdictLabel}.`
                : `Dashed neutral outline for @${caseItem.handle}; no ranked reasons map to a shape feature. ${verdictLabel}.`
            }
          />
        </div>
        <p className="drawer-stage-note">
          {hasMapped
            ? 'No account numbers are saved, so each ranked reason dents a neutral shape equally to show where it presses, not how strongly.'
            : 'No account numbers are saved and none of the reasons point to a shape feature, so this outline stays neutral and dashed.'}
        </p>
      </section>

      <section className="panel drawer-section">
        <h3>{ranked ? 'Why, strongest first' : 'Why'}</h3>
        {model.length > 0 ? (
          <>
            <p className="muted">
              {ranked
                ? 'Pick one to see its push alone.'
                : 'The model did not rank its reasons for this one, so these are general notes.'}
            </p>
            <ol className="drawer-reasons">
              {model.map((reason, i) => (
                <li key={reason}>
                  <button
                    type="button"
                    disabled={!ranked}
                    aria-pressed={validChosen === i}
                    onClick={() => setPicked(validChosen === i ? null : i)}
                  >
                    {ranked && <span className="drawer-reason-rank tnum">{i + 1}</span>}
                    <span>
                      {reason}
                      {ranked && reasonAxes(reason).every((a) => !axes.includes(a)) && (
                        <small>Not part of the shape.</small>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <p className="muted">No ranked model reasons were saved with this case.</p>
        )}

        {content.length > 0 && (
          <>
            <h4 className="drawer-content-head">Also found in the posts and bio</h4>
            <ul className="drawer-content-list">
              {content.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="panel drawer-section">
        <h3>Case history</h3>
        <ol className="case-trail" aria-label="Case status progress">
          {STATUS_ORDER.map((status, idx) => {
            const state = idx < currentIndex ? 'done' : idx === currentIndex ? 'current' : 'ahead';
            const Icon = state === 'done' ? CircleCheck : state === 'current' ? TRAIL_ICONS[status] : Circle;
            return (
              <li key={status} data-state={state} aria-current={state === 'current' ? 'step' : undefined}>
                <Icon size={16} strokeWidth={2.2} aria-hidden="true" />
                <span>{STATUS_LABELS[status]}</span>
                <span className="case-trail-step">
                  {state === 'done' ? 'Done' : state === 'current' ? 'Current' : idx === currentIndex + 1 ? 'Next' : 'Later'}
                </span>
              </li>
            );
          })}
        </ol>
        <dl className="case-facts">
          <dt>Opened</dt>
          <dd className="tnum">{formatDate(caseItem.created_at)}</dd>
          <dt>Last updated</dt>
          <dd className="tnum">{hasUpdate ? formatDate(caseItem.updated_at) : 'No changes since opening'}</dd>
          <dt>Reviewer</dt>
          <dd>{caseItem.reviewed_by || 'Unassigned'}</dd>
          <dt>Written report</dt>
          <dd>{caseItem.report_generated ? 'Generated' : 'Not generated yet'}</dd>
        </dl>
      </section>

      <section className="panel drawer-section">
        <h3>Actions</h3>
        <div className="drawer-actions">
          {actionError && <ErrorNote>{actionError}</ErrorNote>}

          {nextStatus ? (
            <>
              <label className="field">
                Reviewer name (recorded with the status change)
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. Inspector R. Sharma"
                  value={reviewedBy}
                  onChange={(e) => setReviewedBy(e.target.value)}
                />
              </label>
              <div className="drawer-action-row">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={updating}
                  onClick={() => { void handleAdvanceStatus(); }}
                >
                  {updating ? <span className="spinner" aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
                  {ACTION_LABELS[caseItem.status]}
                </button>
              </div>
            </>
          ) : (
            <div className="drawer-closed">
              <CircleCheck size={16} aria-hidden="true" />
              <span>Takedown confirmed. This case is closed.</span>
            </div>
          )}

          <div className="drawer-action-row">
            <button
              type="button"
              className="btn"
              disabled={generatingReport}
              onClick={() => { void handleGenerateReport(); }}
            >
              {generatingReport ? <span className="spinner" aria-hidden="true" /> : <FileText size={16} aria-hidden="true" />}
              {caseItem.report_generated ? 'Re-generate report' : 'Generate report'}
            </button>
          </div>
        </div>
      </section>

      {showToasts && <Toasts toasts={toasts} onDismiss={onDismissToast} />}
    </Dialog>
  );
}

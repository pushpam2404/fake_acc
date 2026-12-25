import { useState } from 'react';
import { Check, Copy, Printer } from 'lucide-react';
import { STATUS_LABELS, formatDate } from './EscalationShared';
import {
  caseReasonData,
  platformFullLabel,
  toCaseStatus,
  toClassification,
  toPlatform,
} from './cases/caseShape';
import { FormMark } from './shape/Form';
import type { CaseReport } from './types';
import { Dialog } from './ui/Dialog';
import { Toasts } from './ui/Toast';
import type { Toast } from './ui/Toast';
import { VerdictTag } from './ui/VerdictTag';
import { SampleTag } from './cases/SampleTag';

interface ReportModalProps {
  report: CaseReport;
  onClose: () => void;
  toasts?: Array<Toast>;
  onDismissToast?: (id: number) => void;
  addToast?: (msg: string, type: Toast['type']) => void;
}

export function ReportModal({
  report,
  onClose,
  toasts = [],
  onDismissToast = () => undefined,
  addToast,
}: ReportModalProps) {
  const [copied, setCopied] = useState(false);

  const statusKey = toCaseStatus(report.status);
  const statusText = statusKey ? STATUS_LABELS[statusKey] : report.status;
  const classification = toClassification(report.classification);
  const { model, content, ranked, hasMapped, radii } = caseReasonData(report.reasons, toPlatform(report.platform));

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      addToast?.('Could not copy to clipboard.', 'error');
    }
  };

  const title = (
    <div className="report-dialog-title">
      <h2>Escalation report</h2>
      <span className="handle">@{report.handle}</span>
    </div>
  );

  return (
    <Dialog title={title} onClose={onClose}>
      <div className="report-toolbar">
        <button
          type="button"
          className="btn btn-primary btn-s"
          onClick={() => window.print()}
        >
          <Printer size={15} aria-hidden="true" />
          Print or save PDF
        </button>
        <button
          type="button"
          className="btn btn-s"
          onClick={() => { void handleCopy(); }}
        >
          {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          {copied ? 'Copied JSON' : 'Copy JSON'}
        </button>
      </div>

      <article className="report-doc" aria-label={`Escalation notice for @${report.handle}`}>
        <header className="report-masthead">
          <div className="report-masthead-text">
            <span className="report-kicker">Takedown notice · IT Rules 2021, Rule 3(1)(d)</span>
            <h3 className="handle">@{report.handle}</h3>
            <div className="report-verdict-row">
              {classification ? (
                <VerdictTag classification={classification} />
              ) : (
                <span className="tag">{report.classification}</span>
              )}
              <span className="tag">{statusText}</span>
              <SampleTag handle={report.handle} score={report.risk_score} />
            </div>
          </div>
          <FormMark radii={radii} size={84} className={hasMapped ? undefined : 'case-mark-unmapped'} />
        </header>

        <dl className="report-facts">
          <div className="report-fact">
            <dt>Risk score</dt>
            <dd className="tnum">{report.risk_score.toFixed(2)} / 100</dd>
          </div>
          <div className="report-fact">
            <dt>Platform</dt>
            <dd>{platformFullLabel(report.platform)}</dd>
          </div>
          <div className="report-fact">
            <dt>Case ID</dt>
            <dd className="mono">{report.case_id}</dd>
          </div>
          <div className="report-fact">
            <dt>Generated</dt>
            <dd className="tnum">{formatDate(report.generated_at)}</dd>
          </div>
        </dl>

        <p className="report-shape-note">
          {hasMapped
            ? 'No account numbers are saved, so each ranked reason dents a neutral shape equally to show where it presses, not how strongly.'
            : 'No account numbers are saved and none of the reasons point to a shape feature, so this outline stays neutral and dashed.'}
        </p>

        <section className="report-section">
          <h4>Evidence summary</h4>
          <p className="report-prose">{report.evidence_summary}</p>
        </section>

        <section className="report-section">
          <h4>{ranked ? 'Why, strongest first' : 'Why'}</h4>
          {model.length > 0 ? (
            <ol className="report-reasons">
              {model.map((reason, i) => (
                <li key={reason}>
                  {ranked && <span className="report-reason-rank tnum">{i + 1}</span>}
                  <span>{reason}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">No ranked model reasons recorded.</p>
          )}

          {content.length > 0 && (
            <>
              <h4>Also found in the posts and bio</h4>
              <ul className="report-content-list">
                {content.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="report-section">
          <h4>Legal basis</h4>
          <p className="report-legal">{report.legal_basis}</p>
        </section>

        <footer className="report-foot">
          Generated by Fake account detector. Review the linked account and evidence before sending a formal notice.
        </footer>
      </article>

      <Toasts toasts={toasts} onDismiss={onDismissToast} />
    </Dialog>
  );
}

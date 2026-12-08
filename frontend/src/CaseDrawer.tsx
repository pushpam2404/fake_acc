import { useState } from 'react';
import { ChevronRight, X, FileText, BookOpen, CheckCircle2 } from 'lucide-react';
import { getCaseReport, updateCaseStatus, errMsg } from './api';
import type { Case, CaseReport } from './types';
import type { Toast} from './EscalationShared';
import { NEXT_STATUS, STATUS_LABELS, STATUS_COLORS, RISK_COLOR, formatDate, StatusBadge } from './EscalationShared';
import { ReportModal } from './ReportModal';

// ── Case Detail Drawer ───────────────────────────────────────────────────────

export function CaseDrawer({
  caseItem,
  onClose,
  onStatusUpdate,
  addToast,
}: {
  caseItem: Case;
  onClose: () => void;
  onStatusUpdate: (updated: Case) => void;
  addToast: (msg: string, type: Toast['type']) => void;
}) {
  const [updating, setUpdating] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [report, setReport] = useState<CaseReport | null>(null);
  const [reviewedBy, setReviewedBy] = useState(caseItem.reviewed_by ?? 'Unassigned');
  const nextStatus = NEXT_STATUS[caseItem.status];

  const handleAdvanceStatus = async () => {
    if (!nextStatus || updating) { return; }
    setUpdating(true);
    try {
      const updated = await updateCaseStatus(caseItem.id, nextStatus, reviewedBy || undefined);
      onStatusUpdate(updated);
      addToast(`Status advanced to ${STATUS_LABELS[nextStatus]}`, 'success');
    } catch (error) {
      addToast(errMsg(error, 'Status update failed'), 'error');
    } finally {
      setUpdating(false);
    }
  };

  const handleGenerateReport = async () => {
    if (generatingReport) { return; }
    setGeneratingReport(true);
    try {
      const r = await getCaseReport(caseItem.id);
      setReport(r);
      addToast('Report generated', 'success');
    } catch (error) {
      addToast(errMsg(error, 'Report generation failed'), 'error');
    } finally {
      setGeneratingReport(false);
    }
  };

  return (
    <>
      {/* Backdrop */}
      <div
        style={{ position: 'fixed', inset: 0, zIndex: 5000, background: 'rgba(31,27,22,0.4)' }}
        onClick={onClose}
      />

      {/* Drawer */}
      <div style={{
        position: 'fixed', top: 0, right: 0, bottom: 0, zIndex: 5001,
        width: 'min(520px, 92vw)',
        background: 'var(--bg-panel)',
        borderLeft: '1px solid var(--border-default)',
        boxShadow: '-8px 0 40px rgba(31,27,22,0.12)',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        animation: 'slideInRight 0.22s ease',
      }}>

        {/* Drawer Header */}
        <div style={{
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid var(--border-default)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
          background: 'var(--bg-card)',
        }}>
          <div>
            <div className="eyebrow">Case</div>
            <h3 style={{ fontSize: '1.15rem', marginTop: '0.15rem' }}>
              @{caseItem.handle}
            </h3>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '3px', fontFamily: 'var(--font-mono)' }}>
              {caseItem.platform.toUpperCase()} · ID {caseItem.id.slice(0, 8)}…
            </div>
          </div>
          <button type="button" onClick={onClose} style={{ padding: '0.45rem', border: '1px solid var(--border-default)', background: 'var(--bg-panel)', borderRadius: '5px', color: 'var(--text-muted)' }}>
            <X size={16} />
          </button>
        </div>

        {/* Drawer Body */}
        <div style={{ padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', flex: 1 }}>

          {/* Quick Stats */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '0.75rem' }}>
              <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '4px' }}>Risk score</div>
              <div style={{ fontSize: '1.2rem', fontFamily: 'var(--font-mono)', fontWeight: 600, color: RISK_COLOR(caseItem.risk_score) }}>{caseItem.risk_score.toFixed(1)}</div>
            </div>
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '0.75rem' }}>
              <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '4px' }}>Classification</div>
              <div style={{ fontSize: '0.88rem', fontWeight: 600, color: caseItem.classification === 'FAKE' ? '#b4232a' : '#9a5b06' }}>{caseItem.classification === 'FAKE' ? 'Likely fake' : 'Suspicious'}</div>
            </div>
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '0.75rem' }}>
              <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '4px' }}>Flagged</div>
              <div style={{ fontSize: '0.78rem', fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>{formatDate(caseItem.created_at)}</div>
            </div>
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '0.75rem' }}>
              <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '4px' }}>Reviewed by</div>
              <div style={{ fontSize: '0.78rem', fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>{caseItem.reviewed_by ?? 'Unassigned'}</div>
            </div>
          </div>

          {/* Current Status */}
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>Status</div>
            <StatusBadge status={caseItem.status} />
          </div>

          {/* SHAP Reasons */}
          <div>
            <h4 className="reasons-title" style={{ fontSize: '0.92rem' }}>
              <BookOpen size={15} color="#9a4a08" /> SHAP Decision Attribution
            </h4>
            <ul className="reasons-list">
              {caseItem.reasons.map((r, i) => (
                <li key={i} className="reason-item">
                  <div className="reason-bullet">{i + 1}</div>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Reviewed By Input */}
          {nextStatus && (
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
                Officer Name (for audit log)
              </div>
              <input
                type="text"
                className="form-input"
                style={{ width: '100%', margin: 0 }}
                placeholder="e.g. Inspector R. Sharma"
                value={reviewedBy}
                onChange={e => setReviewedBy(e.target.value)}
              />
            </div>
          )}

          {/* Advance Status Button */}
          {nextStatus && (
            <button
              type="button"
              onClick={() => { void handleAdvanceStatus(); }}
              disabled={updating}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                padding: '0.75rem',
                background: STATUS_COLORS[nextStatus].color,
                color: '#fff',
                border: 'none',
                borderRadius: '5px',
                fontFamily: 'var(--font-serif)',
                fontWeight: 600,
                fontSize: '0.9rem',
                opacity: updating ? 0.6 : 1,
                cursor: updating ? 'not-allowed' : 'pointer',
                transition: 'background-color 0.15s, border-color 0.15s, color 0.15s',
              }}>
              {updating ? <div className="spinner" /> : <ChevronRight size={16} />}
              Advance to: {STATUS_LABELS[nextStatus]}
            </button>
          )}

          {caseItem.status === 'TAKEDOWN_CONFIRMED' && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'center',
              padding: '0.65rem',
              background: STATUS_COLORS.TAKEDOWN_CONFIRMED.bg,
              border: `1px solid ${STATUS_COLORS.TAKEDOWN_CONFIRMED.border}`,
              borderRadius: '5px',
              color: STATUS_COLORS.TAKEDOWN_CONFIRMED.color,
              fontWeight: 600, fontSize: '0.85rem',
            }}>
              <CheckCircle2 size={15} /> Takedown Confirmed — case closed
            </div>
          )}

          {/* Generate Report */}
          <button
            type="button"
            onClick={() => { void handleGenerateReport(); }}
            disabled={generatingReport}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
              padding: '0.7rem',
              background: 'var(--bg-card)',
              color: '#5e554a',
              border: '1px solid rgba(94,85,74,0.35)',
              borderRadius: '5px',
              fontFamily: 'var(--font-serif)',
              fontWeight: 600,
              fontSize: '0.88rem',
              opacity: generatingReport ? 0.6 : 1,
            }}>
            {generatingReport ? <div className="spinner" style={{ borderTopColor: '#5e554a', borderColor: 'rgba(94,85,74,0.3)' }} /> : <FileText size={15} />}
            {caseItem.report_generated ? 'Re-generate Report' : 'Generate report'}
          </button>

        </div>
      </div>

      {/* Report Modal (rendered on top of drawer) */}
      {report && <ReportModal report={report} onClose={() => setReport(null)} />}
    </>
  );
}

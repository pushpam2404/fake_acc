import { useState } from 'react';
import { X, Copy, Check, BookOpen, Printer } from 'lucide-react';
import type { CaseReport } from './types';
import { STATUS_LABELS, formatDate } from './EscalationShared';

// ── Report Modal ─────────────────────────────────────────────────────────────

export function ReportModal({ report, onClose }: { report: CaseReport; onClose: () => void }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard.writeText(JSON.stringify(report, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 8000,
      background: 'rgba(31,27,22,0.55)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '1.5rem',
    }} onClick={onClose}>
      <div style={{
        background: 'var(--bg-panel)',
        border: '1px solid var(--border-default)',
        borderRadius: '10px',
        width: '100%',
        maxWidth: '680px',
        maxHeight: '88vh',
        overflowY: 'auto',
        boxShadow: '0 20px 60px rgba(31,27,22,0.18)',
      }} onClick={e => e.stopPropagation()}>

        {/* Report Header */}
        <div style={{
          padding: '1.5rem 1.75rem 1rem',
          borderBottom: '2px solid var(--text-primary)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
        }}>
          <div>
            <div className="eyebrow">Takedown report</div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: '1.5rem', marginTop: '2px' }}>
              Escalation notice
            </h2>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem', fontFamily: 'var(--font-mono)' }}>
              Case ID: {report.case_id} &nbsp;·&nbsp; Generated: {formatDate(report.generated_at)}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
            <button
              type="button"
              onClick={handleCopy}
              title="Copy as JSON"
              style={{
                display: 'flex', alignItems: 'center', gap: '0.4rem',
                padding: '0.5rem 0.85rem',
                border: '1px solid var(--border-default)',
                background: 'var(--bg-card)',
                borderRadius: '5px',
                fontSize: '0.78rem',
                fontWeight: 600,
                color: 'var(--text-secondary)',
              }}>
              {copied ? <Check size={14} color="#1f7a45" /> : <Copy size={14} />}
              {copied ? 'Copied!' : 'Copy JSON'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              title="Print report"
              style={{
                display: 'flex', alignItems: 'center', gap: '0.4rem',
                padding: '0.5rem 0.85rem',
                border: '1px solid var(--border-default)',
                background: 'var(--bg-card)',
                borderRadius: '5px',
                fontSize: '0.78rem',
                fontWeight: 600,
                color: 'var(--text-secondary)',
              }}>
              <Printer size={14} />
              Print (Cmd+P)
            </button>
            <button type="button" onClick={onClose} style={{ padding: '0.45rem', border: '1px solid var(--border-default)', background: 'var(--bg-card)', borderRadius: '5px', color: 'var(--text-muted)' }}>
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Report Body */}
        <div style={{ padding: '1.5rem 1.75rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

          {/* Target */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            {[
              ['Handle', `@${report.handle}`],
              ['Platform', report.platform.toUpperCase()],
              ['Classification', report.classification],
              ['Risk score', `${report.risk_score.toFixed(2)} / 100`],
              ['Status', Object.entries(STATUS_LABELS).find(([k]) => k === report.status)?.[1] ?? report.status],
            ].map(([label, val]) => (
              <div key={label} style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '0.75rem 1rem' }}>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '4px' }}>{label}</div>
                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>{val}</div>
              </div>
            ))}
          </div>

          {/* Evidence Summary */}
          <div>
            <h4 style={{ fontSize: '1rem', marginBottom: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <BookOpen size={16} color="#9a4a08" /> Evidence Summary
            </h4>
            <div style={{
              background: 'var(--bg-card)', border: '1px solid var(--border-default)',
              borderRadius: '6px', padding: '1rem',
              fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.65,
              whiteSpace: 'pre-line', fontFamily: 'var(--font-sans)',
            }}>
              {report.evidence_summary}
            </div>
          </div>

          {/* SHAP Reasons */}
          <div>
            <h4 style={{ fontSize: '1rem', marginBottom: '0.65rem' }}>
              SHAP Forensic Indicators
            </h4>
            <ul className="reasons-list">
              {report.reasons.map((r, i) => (
                <li key={i} className="reason-item">
                  <div className="reason-bullet">{i + 1}</div>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal Basis */}
          <div>
            <h4 style={{ fontSize: '1rem', marginBottom: '0.65rem' }}>
              Legal Basis
            </h4>
            <div style={{
              background: 'rgba(94,85,74,0.06)',
              border: '1px solid rgba(94,85,74,0.25)',
              borderRadius: '6px',
              padding: '1rem 1.1rem',
              fontSize: '0.8rem',
              color: 'var(--text-secondary)',
              fontFamily: 'var(--font-mono)',
              lineHeight: 1.7,
            }}>
              {report.legal_basis}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}

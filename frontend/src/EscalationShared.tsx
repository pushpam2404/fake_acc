import { X, FileText, AlertTriangle, XCircle, Shield, CheckCircle2 } from 'lucide-react';
import type { CaseSummary, CaseStatus } from './types';

// ── Status helpers ───────────────────────────────────────────────────────────

export const STATUS_ORDER: Array<CaseStatus> = [
  'FLAGGED', 'UNDER_REVIEW', 'REPORT_SENT', 'TAKEDOWN_CONFIRMED',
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

export const STATUS_COLORS: Record<CaseStatus, { color: string; bg: string; border: string }> = {
  FLAGGED:            { color: '#b4232a', bg: 'rgba(180,35,42,0.10)',   border: 'rgba(180,35,42,0.30)'   },
  UNDER_REVIEW:       { color: '#9a5b06', bg: 'rgba(154,91,6,0.10)',   border: 'rgba(154,91,6,0.30)'   },
  REPORT_SENT:        { color: '#5e554a', bg: 'rgba(94,85,74,0.10)',  border: 'rgba(94,85,74,0.30)'  },
  TAKEDOWN_CONFIRMED: { color: '#1f7a45', bg: 'rgba(31,122,69,0.10)',   border: 'rgba(31,122,69,0.30)'   },
};

export const RISK_COLOR = (score: number) =>
  score >= 65 ? '#b4232a' : score >= 35 ? '#9a5b06' : '#1f7a45';

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

// ── Toast ────────────────────────────────────────────────────────────────────

export interface Toast { id: number; message: string; type: 'success' | 'error' | 'info' }

export function ToastContainer({ toasts, onDismiss }: { toasts: Array<Toast>; onDismiss: (id: number) => void }) {
  return (
    <div style={{ position: 'fixed', bottom: '1.5rem', right: '1.5rem', zIndex: 9999, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {toasts.map(t => (
        <div key={t.id} style={{
          display: 'flex', alignItems: 'center', gap: '0.65rem',
          padding: '0.75rem 1rem',
          background: t.type === 'error' ? '#1f1b16' : t.type === 'success' ? '#1f1b16' : 'rgba(31,27,22,0.93)',
          color: '#fff',
          borderRadius: '6px',
          fontSize: '0.83rem',
          fontFamily: 'var(--font-sans)',
          fontWeight: 600,
          boxShadow: '0 4px 16px rgba(0,0,0,0.18)',
          minWidth: '260px',
          maxWidth: '380px',
          animation: 'fadeInUp 0.2s ease',
        }}>
          {t.type === 'success' && <CheckCircle2 size={15} />}
          {t.type === 'error' && <AlertTriangle size={15} />}
          {t.type === 'info' && <Shield size={15} />}
          <span style={{ flex: 1 }}>{t.message}</span>
          <button type="button" onClick={() => onDismiss(t.id)} style={{ background: 'none', color: 'rgba(255,255,255,0.7)', padding: '2px', borderRadius: '3px' }}>
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}

// ── Status Badge ─────────────────────────────────────────────────────────────

export function StatusBadge({ status }: { status: CaseStatus }) {
  const c = STATUS_COLORS[status];
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: '5px',
      padding: '3px 9px',
      borderRadius: '4px',
      fontSize: '0.72rem',
      fontWeight: 600,
      fontFamily: 'var(--font-sans)',
      color: c.color,
      background: c.bg,
      border: `1px solid ${c.border}`,
      whiteSpace: 'nowrap' as const,
    }}>
      {status === 'FLAGGED' && <XCircle size={11} />}
      {status === 'UNDER_REVIEW' && <AlertTriangle size={11} />}
      {status === 'REPORT_SENT' && <FileText size={11} />}
      {status === 'TAKEDOWN_CONFIRMED' && <CheckCircle2 size={11} />}
      {STATUS_LABELS[status]}
    </span>
  );
}

// ── Summary Strip ────────────────────────────────────────────────────────────

export function SummaryStrip({ summary, loading }: { summary: CaseSummary | null; loading: boolean }) {
  const cards = [
    { label: 'Opened', value: summary?.total_flagged ?? '—', note: 'all cases' },
    { label: 'Waiting for review', value: summary?.pending_review ?? '—', note: 'not yet picked up' },
    { label: 'Reports sent', value: summary?.reports_sent ?? '—', note: 'to the agency' },
    {
      label: 'Time to takedown',
      value: typeof summary?.avg_time_to_takedown_hours === 'number' ? `${summary.avg_time_to_takedown_hours.toFixed(1)} h` : '—',
      note: 'average, confirmed cases',
    },
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '24px' }}>
      {cards.map((c, i) => (
        <div key={i} style={{ background: 'var(--bg-panel)', border: '1px solid var(--border-default)', borderRadius: '12px', padding: '16px 20px' }}>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '8px' }}>{c.label}</div>
          <div className="tnum" style={{ fontSize: '1.75rem', lineHeight: 1, fontFamily: 'var(--font-mono)', color: loading ? 'var(--text-muted)' : 'var(--text-primary)' }}>
            {loading ? '…' : c.value}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '8px' }}>{c.note}</div>
        </div>
      ))}
    </div>
  );
}

import { useState, useEffect, useCallback } from 'react';
import { Scale, RefreshCw, ChevronRight } from 'lucide-react';
import { getCases, getCaseSummary, updateCaseStatus, errMsg } from './api';
import type { Case, CaseSummary, CaseStatus } from './types';
import type { Toast} from './EscalationShared';
import { STATUS_ORDER, NEXT_STATUS, STATUS_LABELS, STATUS_COLORS, RISK_COLOR, formatDate, ToastContainer, StatusBadge, SummaryStrip } from './EscalationShared';
import { CaseDrawer } from './CaseDrawer';

// ── Main EscalationView ──────────────────────────────────────────────────────

export function EscalationView({
  onEscalationTabActive,
}: {
  onEscalationTabActive?: () => void;
}) {
  const [cases, setCases] = useState<Array<Case>>([]);
  const [summary, setSummary] = useState<CaseSummary | null>(null);
  const [loadingCases, setLoadingCases] = useState(true);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [selectedCase, setSelectedCase] = useState<Case | null>(null);
  const [toasts, setToasts] = useState<Array<Toast>>([]);
  const [statusFilter, setStatusFilter] = useState<CaseStatus | 'ALL'>('ALL');

  const addToast = useCallback((message: string, type: Toast['type'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000);
  }, []);

  const dismissToast = (id: number) => setToasts(prev => prev.filter(t => t.id !== id));

  const loadData = useCallback(async () => {
    setLoadingCases(true);
    setLoadingSummary(true);
    try {
      const [casesData, summaryData] = await Promise.all([getCases(), getCaseSummary()]);
      setCases(casesData);
      setSummary(summaryData);
    } catch {
      addToast('Failed to load escalation data from backend', 'error');
    } finally {
      setLoadingCases(false);
      setLoadingSummary(false);
    }
  }, [addToast]);

  useEffect(() => { void loadData(); }, [loadData]);

  const handleStatusUpdate = (updated: Case) => {
    setCases(prev => prev.map(c => c.id === updated.id ? updated : c));
    setSelectedCase(updated);
    // Refresh summary counts
    getCaseSummary().then(setSummary).catch(() => undefined);
  };

  const filtered = statusFilter === 'ALL' ? cases : cases.filter(c => c.status === statusFilter);

  return (
    <div style={{ padding: '0' }}>
      {/* Header */}
      <div style={{ marginBottom: '1.75rem' }}>
        <div className="eyebrow">IT Rules 2021, Rule 3(1)(d)</div>
        <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: '1.75rem', color: 'var(--text-primary)', marginTop: '2px', letterSpacing: '-0.01em' }}>
          Cases
        </h2>
        <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.35rem', maxWidth: '600px', lineHeight: 1.6 }}>
          Accounts opened for review. Each case moves from detection to agency review, a written report and, if it happens, a confirmed takedown.
        </p>
      </div>

      {/* Summary Strip */}
      <SummaryStrip summary={summary} loading={loadingSummary} />

      {/* Cases Table */}
      <div style={{ background: 'var(--bg-panel)', border: '1px solid var(--border-default)', borderRadius: '8px', boxShadow: '0 4px 12px rgba(31,27,22,0.05)' }}>
        {/* Table Toolbar */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '1rem 1.25rem',
          borderBottom: '1px solid var(--border-subtle)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Scale size={16} color="var(--accent-gold)" />
            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              Open cases
            </span>
            <span style={{
              fontSize: '0.7rem', fontWeight: 600,
              background: 'rgba(154,74,8,0.12)', color: '#9a4a08',
              border: '1px solid rgba(154,74,8,0.25)',
              borderRadius: '12px', padding: '2px 8px',
            }}>{filtered.length}</span>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            {/* Filter */}
            <select
              className="form-input custom-select"
              style={{ margin: 0, fontSize: '0.78rem', padding: '0.4rem 2rem 0.4rem 0.75rem', width: 'auto' }}
              value={statusFilter}
              onChange={(e) => {
                const match = STATUS_ORDER.find(s => s === e.target.value);
                setStatusFilter(match ?? 'ALL');
              }}
            >
              <option value="ALL">All statuses</option>
              {STATUS_ORDER.map(s => (
                <option key={s} value={s}>{STATUS_LABELS[s]}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => { void loadData(); }}
              title="Refresh"
              style={{
                display: 'flex', alignItems: 'center', gap: '0.4rem',
                padding: '0.4rem 0.75rem',
                border: '1px solid var(--border-default)',
                background: 'var(--bg-card)', borderRadius: '5px',
                fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)',
              }}>
              <RefreshCw size={13} style={{ animation: loadingCases ? 'spin 0.8s linear infinite' : 'none' }} />
              Refresh
            </button>
          </div>
        </div>

        {/* Table */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--bg-card)' }}>
                {['Handle', 'Platform', 'Risk score', 'Classification', 'Status', 'Flagged', 'Actions'].map(h => (
                  <th key={h} style={{
                    padding: '0.7rem 1rem',
                    textAlign: 'left',
                    fontSize: '0.68rem',
                    fontWeight: 600,
                    color: 'var(--text-muted)',
                    borderBottom: '1px solid var(--border-default)',
                    whiteSpace: 'nowrap',
                  }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loadingCases ? (
                <tr>
                  <td colSpan={7} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                      <div className="spinner" style={{ borderTopColor: '#9a4a08', borderColor: 'rgba(154,74,8,0.2)' }} />
                      Loading cases…
                    </div>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                    No cases found{statusFilter !== 'ALL' ? ` with status "${STATUS_LABELS[statusFilter]}"` : ''}.
                  </td>
                </tr>
              ) : (
                filtered.map((c, idx) => {
                  const nextS = NEXT_STATUS[c.status];
                  const nextC = nextS ? STATUS_COLORS[nextS] : null;
                  return (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedCase(c)}
                      style={{
                        cursor: 'pointer',
                        background: idx % 2 === 0 ? 'var(--bg-panel)' : 'var(--bg-card)',
                        transition: 'background 0.15s',
                        borderBottom: '1px solid var(--border-subtle)',
                      }}
                      onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-card-hover)')}
                      onMouseLeave={e => (e.currentTarget.style.background = idx % 2 === 0 ? 'var(--bg-panel)' : 'var(--bg-card)')}
                    >
                      <td style={{ padding: '0.75rem 1rem', fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                        @{c.handle}
                      </td>
                      <td style={{ padding: '0.75rem 1rem' }}>
                        <span style={{
                          fontSize: '0.7rem', fontWeight: 600,
                          background: 'var(--bg-dark)', border: '1px solid var(--border-default)',
                          borderRadius: '3px', padding: '2px 7px', color: 'var(--text-secondary)',
                        }}>{c.platform === 'twitter' ? 'X' : 'Meta'}</span>
                      </td>
                      <td style={{ padding: '0.75rem 1rem', fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '0.88rem', color: RISK_COLOR(c.risk_score) }}>
                        {c.risk_score.toFixed(1)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 600, color: c.classification === 'FAKE' ? '#b4232a' : '#9a5b06' }}>
                          {c.classification === 'FAKE' ? 'Likely fake' : c.classification === 'SUSPICIOUS' ? 'Suspicious' : 'Likely real'}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem 1rem' }}>
                        <StatusBadge status={c.status} />
                      </td>
                      <td style={{ padding: '0.75rem 1rem', fontSize: '0.77rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>
                        {formatDate(c.created_at)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem' }} onClick={e => e.stopPropagation()}>
                        <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                          <button
                            type="button"
                            onClick={() => setSelectedCase(c)}
                            style={{
                              display: 'flex', alignItems: 'center', gap: '3px',
                              padding: '4px 9px', borderRadius: '4px',
                              border: '1px solid var(--border-default)',
                              background: 'var(--bg-card)',
                              fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)',
                            }}>
                            <ChevronRight size={12} /> View
                          </button>
                          {nextS && nextC && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void (async () => {
                                  try {
                                    const updated = await updateCaseStatus(c.id, nextS);
                                    setCases(prev => prev.map(x => x.id === updated.id ? updated : x));
                                    void getSummaryQuietly(setSummary);
                                    addToast(`Case advanced to ${STATUS_LABELS[nextS]}`, 'success');
                                  } catch (error) {
                                    addToast(errMsg(error, 'Update failed'), 'error');
                                  }
                                })();
                              }}
                              style={{
                                display: 'flex', alignItems: 'center', gap: '3px',
                                padding: '4px 9px', borderRadius: '4px',
                                border: `1px solid ${nextC.border}`,
                                background: nextC.bg,
                                fontSize: '0.72rem', fontWeight: 600, color: nextC.color,
                              }}>
                              Move to {STATUS_LABELS[nextS].toLowerCase()}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail Drawer */}
      {selectedCase && (
        <CaseDrawer
          caseItem={selectedCase}
          onClose={() => setSelectedCase(null)}
          onStatusUpdate={handleStatusUpdate}
          addToast={addToast}
        />
      )}

      {/* Toasts */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Keyframe styles */}
      <style>{`
        @keyframes slideInRight {
          from { transform: translateX(40px); opacity: 0; }
          to   { transform: translateX(0);    opacity: 1; }
        }
        @keyframes fadeInUp {
          from { transform: translateY(8px); opacity: 0; }
          to   { transform: translateY(0);   opacity: 1; }
        }
      `}</style>
    </div>
  );
}

// Helper used inline in the table row quick-advance button
async function getSummaryQuietly(setSummary: (s: CaseSummary) => void) {
  try {
    const s = await getCaseSummary();
    setSummary(s);
  } catch {
    // summary refresh is best-effort
  }
}

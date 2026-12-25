import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { errMsg, getCaseSummary, updateCaseStatus } from './api';
import { CaseDrawer } from './CaseDrawer';
import { CaseQueue } from './cases/CaseQueue';
import { caseReasonData, toPlatform } from './cases/caseShape';
import { FormMark } from './shape/Form';
import {
  countByStatus,
  needsDecision,
  sortCasesByPriority,
} from './cases/caseShape';
import { caseMark, keptCases, loadCases } from './cases/keptCases';
import type { Filter } from './cases/keptCases';
import './cases/cases.css';
import { STATUS_LABELS, STATUS_ORDER, SummaryLine } from './EscalationShared';
import { ReportModal } from './ReportModal';
import type { Case, CaseReport, CaseStatus, CaseSummary } from './types';
import { transition } from './ui/motion';
import { EmptyState, ErrorNote, LoadingState } from './ui/States';
import { Toasts, useToasts } from './ui/Toast';

const drawerShape = () => document.querySelector<SVGElement>('.drawer-form [data-travel]');

export function EscalationView({
  onEscalationTabActive: _onEscalationTabActive,
}: {
  onEscalationTabActive?: () => void;
}) {
  const [cases, setCases] = useState<Array<Case>>(keptCases.cases ?? []);
  const [summary, setSummary] = useState<CaseSummary | null>(keptCases.summary);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<Filter>(keptCases.filter);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [report, setReport] = useState<CaseReport | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [recentId, setRecentId] = useState<string | null>(keptCases.recentId);
  const recentTimer = useRef<number | null>(null);
  const { toasts, push: addToast, dismiss: dismissToast } = useToasts();

  const flashRecent = useCallback((id: string) => {
    setRecentId(id);
    if (recentTimer.current !== null) {
      window.clearTimeout(recentTimer.current);
    }
    recentTimer.current = window.setTimeout(() => {
      keptCases.recentId = null;
      setRecentId(null);
    }, 2200);
  }, []);

  // A case just opened elsewhere arrives marked, once.
  useEffect(() => {
    if (keptCases.recentId) { flashRecent(keptCases.recentId); }
  }, [flashRecent]);

  useEffect(() => {
    // Until the first load there is nothing worth keeping.
    if (summary) { keptCases.cases = cases; }
    Object.assign(keptCases, { summary, filter: statusFilter });
  }, [cases, summary, statusFilter]);

  useEffect(() => () => {
    if (recentTimer.current !== null) {
      window.clearTimeout(recentTimer.current);
    }
  }, []);

  const refreshSummary = useCallback(() => {
    getCaseSummary().then(setSummary).catch(() => undefined);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const loaded = await loadCases();
      setCases(loaded.cases);
      setSummary(loaded.summary);
    } catch (error) {
      setLoadError(errMsg(error, 'Could not load cases from the server.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  const sortedCases = useMemo(() => sortCasesByPriority(cases), [cases]);
  const counts = useMemo(() => countByStatus(cases), [cases]);
  const selectedCase = useMemo(
    () => (selectedId ? cases.find((c) => c.id === selectedId) ?? null : null),
    [cases, selectedId],
  );

  const visibleCases = statusFilter === 'ALL'
    ? sortedCases
    : sortedCases.filter((c) => c.status === statusFilter);
  const decisionCases = statusFilter === 'ALL'
    ? visibleCases.filter((c) => needsDecision(c.status))
    : [];
  const laterCases = statusFilter === 'ALL'
    ? visibleCases.filter((c) => !needsDecision(c.status))
    : [];

  const open = (c: Case) => { void transition(() => setSelectedId(c.id), { from: caseMark(c.id), to: drawerShape }); };
  const close = (id: string) => { void transition(() => setSelectedId(null), { from: drawerShape(), to: () => caseMark(id) }); };

  const handleStatusUpdate = useCallback((updated: Case) => {
    setCases((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    flashRecent(updated.id);
    refreshSummary();
  }, [flashRecent, refreshSummary]);

  const handleQuickAdvance = useCallback(async (caseItem: Case, nextStatus: CaseStatus) => {
    setUpdatingId(caseItem.id);
    try {
      const updated = await updateCaseStatus(caseItem.id, nextStatus);
      handleStatusUpdate(updated);
      addToast(`@${caseItem.handle} moved to ${STATUS_LABELS[nextStatus]}`, 'success');
    } catch (error) {
      addToast(errMsg(error, 'Could not update the case status.'), 'error');
    } finally {
      setUpdatingId(null);
    }
  }, [addToast, handleStatusUpdate]);

  const handleReportGenerated = useCallback((generated: CaseReport) => {
    setCases((prev) => prev.map((c) => (c.id === generated.case_id ? { ...c, report_generated: true } : c)));
    setReport(generated);
  }, []);

  const dialogOpen = selectedCase !== null || report !== null;

  return (
    <div className="cases-page">
      <header className="cases-head">
        {decisionCases.length > 0 && (
          <FormMark className="cases-crop" size={460} radii={caseReasonData(decisionCases[0].reasons, toPlatform(decisionCases[0].platform)).radii} />
        )}
        <h1 className="page-title">Cases</h1>
        <p className="page-lede">
          Accounts opened for review under IT Rules 2021, Rule 3(1)(d). A new database starts with made-up sample cases.
        </p>
        <div className="cases-summary-row">
          <SummaryLine summary={summary} loading={loading} />
          <button
            type="button"
            className="btn btn-s"
            disabled={loading}
            onClick={() => { void loadData(); }}
          >
            <RefreshCw size={14} className={loading ? 'spin' : undefined} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </header>

      {loadError && (
        <ErrorNote>
          {loadError}{' '}
          <button type="button" className="btn btn-s" onClick={() => { void loadData(); }}>
            Try again
          </button>
        </ErrorNote>
      )}

      <div className="cases-toolbar">
        <div className="cases-filters" role="group" aria-label="Filter cases by status">
          <button
            type="button"
            aria-pressed={statusFilter === 'ALL'}
            onClick={() => setStatusFilter('ALL')}
          >
            All <span className="cases-filter-count tnum">{cases.length}</span>
          </button>
          {STATUS_ORDER.map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() => setStatusFilter(status)}
            >
              {STATUS_LABELS[status]} <span className="cases-filter-count tnum">{counts[status]}</span>
            </button>
          ))}
        </div>
      </div>

      {loading && cases.length === 0 ? (
        <LoadingState label="Loading cases" />
      ) : cases.length === 0 ? (
        !loadError && (
          <EmptyState title="No cases yet">
            Open a case from Scan or Batch when an account needs review.
          </EmptyState>
        )
      ) : visibleCases.length === 0 ? (
        <EmptyState title={`No ${STATUS_LABELS[statusFilter === 'ALL' ? 'FLAGGED' : statusFilter].toLowerCase()} cases`}>
          <button type="button" className="btn btn-s" onClick={() => setStatusFilter('ALL')}>
            Show all cases
          </button>
        </EmptyState>
      ) : statusFilter === 'ALL' ? (
        <div className="cases-groups">
          {decisionCases.length > 0 && (
            <section className="cases-group" aria-labelledby="cases-needs-decision">
              <div className="cases-group-head">
                <h2 id="cases-needs-decision">Needs a decision</h2>
                <span className="cases-group-count tnum">{decisionCases.length}</span>
              </div>
              <CaseQueue
                cases={decisionCases}
                updatingId={updatingId}
                recentId={recentId}
                onOpen={open}
                onAdvance={(c, next) => { void handleQuickAdvance(c, next); }}
              />
            </section>
          )}
          {laterCases.length > 0 && (
            <section className="cases-group" aria-labelledby="cases-sent-closed">
              <div className="cases-group-head">
                <h2 id="cases-sent-closed">Sent and closed</h2>
                <span className="cases-group-count tnum">{laterCases.length}</span>
              </div>
              <CaseQueue
                cases={laterCases}
                updatingId={updatingId}
                recentId={recentId}
                onOpen={open}
                onAdvance={(c, next) => { void handleQuickAdvance(c, next); }}
              />
            </section>
          )}
        </div>
      ) : (
        <CaseQueue
          cases={visibleCases}
          updatingId={updatingId}
          recentId={recentId}
          onOpen={open}
          onAdvance={(c, next) => { void handleQuickAdvance(c, next); }}
        />
      )}

      {selectedCase && (
        <CaseDrawer
          key={selectedCase.id}
          caseItem={selectedCase}
          onClose={() => close(selectedCase.id)}
          onStatusUpdate={handleStatusUpdate}
          onReportGenerated={handleReportGenerated}
          showToasts={report === null}
          toasts={toasts}
          onDismissToast={dismissToast}
          addToast={addToast}
        />
      )}

      {report && (
        <ReportModal
          report={report}
          onClose={() => setReport(null)}
          toasts={toasts}
          onDismissToast={dismissToast}
          addToast={addToast}
        />
      )}

      {!dialogOpen && <Toasts toasts={toasts} onDismiss={dismissToast} />}
    </div>
  );
}

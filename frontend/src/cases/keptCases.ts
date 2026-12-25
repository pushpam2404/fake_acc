import { getCases, getCaseSummary } from '../api';
import type { Case, CaseStatus, CaseSummary } from '../types';
import { navigate } from '../ui/route';

export type Filter = CaseStatus | 'ALL';

interface Kept { cases: Array<Case> | null; summary: CaseSummary | null; filter: Filter; recentId: string | null }

/** Outlives the screen: Cases opens on what it last had and refreshes behind it. */
export const keptCases: Kept = { cases: null, summary: null, filter: 'ALL', recentId: null };

export async function loadCases() {
  const [cases, summary] = await Promise.all([getCases(), getCaseSummary()]);
  Object.assign(keptCases, { cases, summary });
  return { cases, summary };
}

export const caseMark = (id: string) => document.querySelector<SVGElement>(`[data-case="${CSS.escape(id)}"] .form-mark`);

/** Go to Cases with this case's row in view, and the shape landing on it. */
export async function showCase(id: string, from: SVGElement | null) {
  // The row has to be there for the shape to land on; if the list can't load, Cases says so itself.
  if (!keptCases.cases?.some((c) => c.id === id)) { await loadCases().catch(() => undefined); }
  keptCases.filter = 'ALL';
  keptCases.recentId = id;
  await navigate('/app/cases', {
    from,
    to: () => {
      const mark = caseMark(id);
      mark?.scrollIntoView({ block: 'center', behavior: 'instant' });
      return mark;
    },
  });
}

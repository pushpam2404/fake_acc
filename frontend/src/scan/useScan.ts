import { useEffect, useRef, useState } from 'react';
import { analyzeAccount, analyzeUrl, createCase, downloadReport, errMsg } from '../api';
import { PRESET_ACCOUNTS } from '../presets';
import type { Platform } from '../shape/geometry';
import type { AccountFeatures, AnalyzeResponse } from '../types';
import { loadCases, showCase } from '../cases/keptCases';
import { msToken, stageShape, transition } from '../ui/motion';
import { useToasts } from '../ui/Toast';
import { toForm } from './link';

/** Below this the form and the verdict stack, so the page has to move to whichever matters. */
export const stacked = () => window.matchMedia('(max-width: 960px)').matches;
const toTopWhenStacked = () => { if (stacked()) { window.scrollTo({ top: 0, behavior: 'instant' }); } };

export function toFirstNumber() {
  const input = document.querySelector<HTMLInputElement>('.metrics input');
  input?.focus({ preventScroll: true });
  if (stacked()) { input?.closest('form')?.scrollIntoView({ block: 'center', behavior: 'instant' }); }
}

/** A result together with exactly the inputs that produced it. */
export interface Scored {
  result: AnalyzeResponse;
  features: AccountFeatures;
  platform: Platform;
  /** Its numbers were read from a link, not typed. */
  fromLink?: boolean;
}

export function useScan() {
  const [platform, setPlatform] = useState<Platform>('twitter');
  const [presetId, setPresetId] = useState<string>('tw_bot');
  const [form, setForm] = useState<AccountFeatures>(PRESET_ACCOUNTS[0].features);
  const [scored, setScored] = useState<Scored | null>(null);
  /** The handle of a scanned link that didn't show enough to score. */
  const [unread, setUnread] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState<'score' | 'url' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [escalating, setEscalating] = useState(false);
  const [caseId, setCaseId] = useState<string | null>(null);
  /** The form is open beside a result, to change its numbers. */
  const [editing, setEditing] = useState(false);
  /** The verdict has just landed, so it plays its entrance once and not again on every return to the page. */
  const [fresh, setFresh] = useState(false);
  const [link, setLink] = useState('');
  const running = useRef(false);
  const toasts = useToasts();

  useEffect(() => {
    if (!fresh) { return undefined; }
    const timer = window.setTimeout(() => setFresh(false), msToken('--settle') * 3);
    return () => window.clearTimeout(timer);
  }, [fresh]);

  const clear = () => { setScored(null); setUnread(null); setStale(false); setError(null); setCaseId(null); setEditing(false); };

  const load = (nextPlatform: Platform, id?: string) => {
    const preset = PRESET_ACCOUNTS.find((p) => (id ? p.id === id : p.platform === nextPlatform));
    setPlatform(nextPlatform);
    if (preset) {
      setPresetId(preset.id);
      setForm({ ...preset.features });
    }
    clear();
  };

  const edit = <K extends keyof AccountFeatures>(field: K, value: AccountFeatures[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setStale(true);
  };

  const run = async (kind: 'score' | 'url', request: () => Promise<Scored | null>, fallback: string) => {
    if (running.current) { return; }
    running.current = true;
    // The form folds away and the shape moves to where the verdict will land, so nothing jumps when it does.
    await transition(() => { setBusy(kind); clear(); }, { way: 'fold', from: stageShape(), to: stageShape, after: toTopWhenStacked });
    try {
      setScored(await request());
      setFresh(true);
    } catch (error_) {
      setError(errMsg(error_, fallback));
    } finally {
      setBusy(null);
      running.current = false;
    }
  };

  const score = () => {
    if (![form.followers, form.following].every(Number.isFinite)) {
      setError('Enter followers and following first.');
      return Promise.resolve();
    }
    return run('score', async () => {
      const features: AccountFeatures = { ...form, platform };
      return { result: await analyzeAccount(features), features, platform };
    }, 'The scoring server did not answer. If it was asleep, wait a moment and score again.');
  };

  const scanUrl = (url: string) => run('url', async () => {
    const result = await analyzeUrl(url);
    const features = toForm({ ...result.raw_features, username: result.username });
    const found: Platform = result.platform === 'twitter' ? 'twitter' : 'meta';
    setForm(features);
    setPlatform(found);
    setPresetId('');
    if (result.classification === null) {
      setUnread(result.username);
      return null;
    }
    return { result, features, platform: found, fromLink: true };
  }, 'Could not scan that profile. The server may be offline or rate-limited.');

  const exportPdf = async () => {
    if (!scored) { return; }
    const username = scored.result.username || scored.features.username || 'target_profile';
    try {
      const blob = await downloadReport(username, scored.features, scored.result);
      const href = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = href;
      a.download = `ITBP_Forensic_Report_${username}.pdf`;
      document.body.append(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(href);
    } catch {
      setError('Could not export the PDF report.');
    }
  };

  const openCase = async () => {
    if (!scored || escalating) { return; }
    if (caseId) { return showCase(caseId, stageShape()); }
    const { result, features } = scored;
    if (result.classification === 'REAL') { return; }
    setEscalating(true);
    const handle = result.username || features.username || 'unknown_handle';
    try {
      const { id } = await createCase({
        platform: result.platform === 'twitter' ? 'twitter' : 'meta',
        handle,
        risk_score: result.risk_score,
        classification: result.classification,
        reasons: result.reasons ?? [],
      });
      setCaseId(id);
      // The row has to be there for the shape to land on; if the list can't load, Cases says so itself.
      await loadCases().catch(() => undefined);
      await showCase(id, stageShape());
    } catch (error_) {
      toasts.push(errMsg(error_, 'Could not open the case'), 'error');
    } finally {
      setEscalating(false);
    }
  };

  const reset = () => { void transition(clear, { way: 'clear', from: stageShape(), to: stageShape, after: toTopWhenStacked }); };
  const toggleForm = () => { void transition(() => setEditing(!editing), { way: 'fold', from: stageShape(), to: stageShape, after: editing ? undefined : toFirstNumber }); };

  return { platform, presetId, form, scored, unread, stale, busy, error, escalating, caseId, editing, fresh, link, setLink, toasts, load, edit, score, scanUrl, exportPdf, openCase, reset, toggleForm };
}

export type Scan = ReturnType<typeof useScan>;

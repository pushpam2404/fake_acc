import { useState } from 'react';
import { analyzeAccount, analyzeUrl, createCase, downloadReport, errMsg } from '../api';
import { PRESET_ACCOUNTS } from '../presets';
import type { Platform } from '../shape/geometry';
import type { AccountFeatures, AnalyzeResponse } from '../types';
import { useToasts } from '../ui/Toast';
import { toForm } from './link';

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
  const toasts = useToasts();

  const clear = () => { setScored(null); setUnread(null); setStale(false); setError(null); };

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
    if (busy) { return; }
    setBusy(kind);
    clear();
    try {
      setScored(await request());
    } catch (error_) {
      setError(errMsg(error_, fallback));
    } finally {
      setBusy(null);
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
    const features = toForm(result.raw_features);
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
    const { result, features } = scored;
    if (result.classification === 'REAL') { return; }
    setEscalating(true);
    const handle = result.username || features.username || 'unknown_handle';
    try {
      await createCase({
        platform: result.platform === 'twitter' ? 'twitter' : 'meta',
        handle,
        risk_score: result.risk_score,
        classification: result.classification,
        reasons: result.reasons ?? [],
      });
      toasts.push(`@${handle} opened as a case`, 'success');
    } catch (error_) {
      toasts.push(errMsg(error_, 'Could not open the case'), 'error');
    } finally {
      setEscalating(false);
    }
  };

  const reset = () => { clear(); };

  return { platform, presetId, form, scored, unread, stale, busy, error, escalating, toasts, load, edit, score, scanUrl, exportPdf, openCase, reset };
}

export type Scan = ReturnType<typeof useScan>;

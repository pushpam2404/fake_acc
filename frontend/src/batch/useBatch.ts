import { useEffect, useMemo, useRef, useState } from 'react';
import { analyzeCsv, createCase, errMsg } from '../api';
import { NEUTRAL_RADII, axisRadii } from '../shape/geometry';
import type { Platform } from '../shape/geometry';
import type { BatchResult } from '../types';
import { useToasts } from '../ui/Toast';
import { NEEDED, readAccounts } from './parseCsv';
import type { CsvAccount } from './parseCsv';

/** One CSV row. `score` and `error` are both unset until the API answers. */
export interface Account extends CsvAccount {
  id: number;
  radii: ReadonlyArray<number>;
  platform: Platform;
  score?: BatchResult;
  error?: string;
}

type Csv = ReturnType<typeof readAccounts>;

const toAccount = (id: number, row: CsvAccount, platform: Platform): Account =>
  ({ ...row, id, platform, radii: row.features ? axisRadii(row.features, platform) : NEUTRAL_RADII });

/** The API answers one result per row, in order, so rows and results join by index when the counts agree. */
function join(csv: Csv | null, results: ReadonlyArray<BatchResult> | null) {
  // The same rule the API uses to choose a model for the whole file.
  const platform: Platform = csv?.columns.some((c) => c === 'has_profile_pic' || c === 'bio_length') ? 'meta' : 'twitter';
  if (!results) { return { aligned: true, accounts: (csv?.accounts ?? []).map((row, i) => toAccount(i, row, platform)) }; }
  const aligned = csv?.accounts.length === results.length;
  const accounts = results.map((result, i): Account => {
    const row = aligned ? csv.accounts[i] : { handle: result.account_id, features: null };
    if (result.error) { return { ...toAccount(i, row, platform), handle: result.account_id, error: result.error }; }
    const scored = result.platform === 'twitter' ? 'twitter' : 'meta';
    return { ...toAccount(i, row, scored), handle: result.account_id, score: result };
  });
  return { aligned, accounts };
}

interface Kept { file: File | null; csv: Csv | null; results: Array<BatchResult> | null; opened: ReadonlySet<number> }

// Outlives the screen, so a trip to Cases doesn't throw the scored file away.
let kept: Kept = { file: null, csv: null, results: null, opened: new Set() };

export function useBatch() {
  const [file, setFile] = useState(kept.file);
  const [csv, setCsv] = useState(kept.csv);
  const [results, setResults] = useState(kept.results);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState(kept.opened);
  const [opening, setOpening] = useState<ReadonlySet<number>>(new Set());
  const toasts = useToasts();
  // Bumped on every new or cleared file, so a late answer for the old one is dropped.
  const run = useRef(0);

  useEffect(() => { kept = { file, csv, results, opened }; }, [file, csv, results, opened]);

  const reset = () => {
    run.current += 1;
    setFile(null);
    setCsv(null);
    setResults(null);
    setLoading(false);
    setError(null);
    setOpened(new Set());
    setOpening(new Set());
  };

  const pick = async (next: File) => {
    reset();
    if (!next.name.endsWith('.csv')) {
      setError(`${next.name} is not a .csv file.`);
      return;
    }
    const ticket = run.current;
    setFile(next);
    setLoading(true);
    const text = await next.text();
    if (ticket !== run.current) { return; }
    const read = readAccounts(text);
    setCsv(read);
    // A missing column would be scored as 0 for every account, so that needs a deliberate press.
    if (NEEDED.some((c) => !read.columns.includes(c))) { setLoading(false); }
    else { await score(next); }
  };

  const score = async (target = file) => {
    if (!target) { return; }
    const ticket = run.current;
    setLoading(true);
    setError(null);
    try {
      const answer = await analyzeCsv(target);
      if (ticket === run.current) { setResults(answer); }
    } catch (error_) {
      if (ticket === run.current) {
        setError(errMsg(error_, 'No answer from the scoring server. The free one sleeps when idle, so wait a minute and try again.'));
      }
    } finally {
      if (ticket === run.current) { setLoading(false); }
    }
  };

  const openCase = async ({ id, handle, score: result }: Account) => {
    if (!result || result.classification === 'REAL') { return; }
    const ticket = run.current;
    setOpening((prev) => new Set(prev).add(id));
    try {
      await createCase({
        platform: result.platform === 'twitter' ? 'twitter' : 'meta',
        handle,
        risk_score: result.risk_score,
        classification: result.classification,
        reasons: result.reasons ?? [],
      });
      if (ticket === run.current) { setOpened((prev) => new Set(prev).add(id)); }
      toasts.push(`@${handle} opened as a case`, 'success');
    } catch (error_) {
      toasts.push(errMsg(error_, 'Could not open the case'), 'error');
    } finally {
      if (ticket === run.current) { setOpening((prev) => new Set([...prev].filter((v) => v !== id))); }
    }
  };

  const { accounts, aligned } = useMemo(() => join(csv, results), [csv, results]);

  return {
    file, columns: csv?.columns ?? null, accounts, aligned, scored: results !== null,
    loading, error, opened, opening, toasts, pick, score, reset, openCase,
  };
}

export type Batch = ReturnType<typeof useBatch>;

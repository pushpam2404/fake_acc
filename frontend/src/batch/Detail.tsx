import { useState } from 'react';
import { ArrowRight, Check, Scale } from 'lucide-react';
import { Form } from '../shape/Form';
import type { Press } from '../shape/Form';
import { AXES, missingAxes } from '../shape/geometry';
import { reasonAxes, supportsAccount } from '../shape/reasons';
import { VERDICTS } from '../ui/verdict';
import type { Account } from './useBatch';

const MODELS = { twitter: 'X', meta: 'Instagram and Facebook' };

/** One account: verdict, form, ranked reasons and what to do next. */
export function Detail({ account, opened, opening, onOpenCase, onCases }: {
  account: Account;
  opened: boolean;
  opening: boolean;
  onOpenCase: (account: Account) => void;
  onCases: () => void;
}) {
  const [picked, setPicked] = useState<{ id: number; index: number } | null>(null);
  const { score, error, features, platform, handle } = account;
  const axes = AXES[platform];
  const reasons = score?.reasons ?? [];
  const chosen = picked?.id === account.id ? picked.index : null;
  const presses: Array<Press> = features ? reasons.flatMap((reason, i) =>
    chosen === null || chosen === i
      ? reasonAxes(reason).flatMap((a) => (axes.includes(a) ? [{ axis: axes.indexOf(a), rank: i + 1 }] : []))
      : [],
  ) : [];
  const verdict = score && VERDICTS[score.classification];

  return (
    <div className="batch-detail">
      <section className="batch-verdict" data-verdict={score?.classification}>
        <h2>{verdict ? <><verdict.Icon size="0.85em" strokeWidth={2.5} aria-hidden="true" /> {verdict.label}</> : 'Not scored'}</h2>
        <p>
          <span className="handle">@{handle}</span>
          {score && <>
            {' '}has a risk score of <strong className="tnum">{score.risk_score.toFixed(1)}</strong> out of 100, where 100 is
            fake or bot. Model confidence {Math.round(score.confidence * 100)}%, {MODELS[platform]} model.
          </>}
        </p>
        {error && <p>The API said: {error}. Fix that row and upload the file again.</p>}
        {features ? (
          <Form
            radii={account.radii}
            axes={axes}
            presses={presses}
            dent={!supportsAccount(reasons)}
            unlabelled={missingAxes(features, platform)}
            label={`Shape of the account: ${axes.join(', ')}.`}
          />
        ) : <p>This row can’t be drawn: it needs readable followers, following and post_count.</p>}
      </section>

      {score && (
        <>
          <div className="batch-next">
            {score.classification === 'REAL' ? <p>No case needed. The model reads this account as likely real.</p>
              : opened ? (
                <>
                  <p><Check size={16} aria-hidden="true" /> Opened as a case for review.</p>
                  <button type="button" className="btn" onClick={onCases}>See it in Cases <ArrowRight size={16} /></button>
                </>
              ) : (
                <button type="button" className="btn btn-primary" disabled={opening} onClick={() => onOpenCase(account)}>
                  {opening ? <><span className="spinner" /> Opening case</> : <><Scale size={16} /> Open a case for review</>}
                </button>
              )}
          </div>

          <section className="batch-reasons">
            <h3>Why, strongest first</h3>
            {reasons.length === 0 ? <p className="muted">The model gave no reasons for this one.</p> : (
              <ol>
                {reasons.map((reason, i) => (
                  <li key={reason}>
                    <button type="button" aria-pressed={chosen === i} onClick={() => setPicked(chosen === i ? null : { id: account.id, index: i })}>
                      <span className="batch-rank tnum">{i + 1}</span>
                      <span>{reason}{reasonAxes(reason).every((a) => !axes.includes(a)) && <small>Not part of the shape.</small>}</span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      )}
    </div>
  );
}

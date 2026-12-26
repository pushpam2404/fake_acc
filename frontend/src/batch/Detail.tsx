import { useState } from 'react';
import { ArrowRight, Check, Scale } from 'lucide-react';
import { Form } from '../shape/Form';
import { AXES, missingAxes } from '../shape/geometry';
import { captionsFor } from '../shape/captions';
import { isRanked, reasonPresses, supportsAccount } from '../shape/reasons';
import { Reasons } from '../ui/Reasons';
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
  const ranked = isRanked(reasons);
  const presses = features && ranked ? reasonPresses(reasons, axes, chosen) : [];
  const verdict = score && VERDICTS[score.classification];

  return (
    <div className="batch-detail" data-account={account.id}>
      <section className="batch-verdict" data-verdict={score?.classification}>
        <h2>{verdict ? <><verdict.Icon size="0.85em" strokeWidth={2.5} aria-hidden="true" /> {verdict.label}</> : 'Not scored'}</h2>
        <p>
          <span className="handle">@{handle}</span>
          {score && <>
            {' '}has a risk score of <strong className="tnum">{score.risk_score.toFixed(1)}</strong> out of 100. Higher means more likely
            fake. The {MODELS[platform]} model is {Math.round(score.confidence * 100)}% confident.
          </>}
        </p>
        {error && <p>The API said: {error}. Fix that row and upload the file again.</p>}
        {score && (
          <div className="batch-next">
            {score.classification === 'REAL' ? <p>The model thinks this one is real, so there’s no case to open.</p>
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
        )}
        {features ? (
          <Form
            key={account.id}
            radii={account.radii}
            axes={axes}
            presses={presses}
            dent={!supportsAccount(reasons)}
            unlabelled={missingAxes(features, platform)}
            captions={captionsFor(axes, features, platform)}
            label={`Shape of the account: ${axes.join(', ')}.`}
          />
        ) : <p>Not drawn: this row has no followers or following number.</p>}
      </section>

      {score && (
          <section className="batch-reasons">
            <Reasons
              heading="h3"
              reasons={reasons}
              axes={axes}
              ranked={ranked}
              chosen={chosen}
              onPick={(index) => setPicked(index === null ? null : { id: account.id, index })}
            />
          </section>
      )}
    </div>
  );
}

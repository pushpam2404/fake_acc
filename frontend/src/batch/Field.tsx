import { memo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { AlertTriangle } from 'lucide-react';
import { FormMark } from '../shape/Form';
import { VERDICTS } from '../ui/verdict';
import type { Account } from './useBatch';

export function describe({ handle, score, error }: Account) {
  if (error) { return `${handle}, could not be scored`; }
  if (!score) { return `${handle}, not scored yet`; }
  return `${handle}, ${VERDICTS[score.classification].label}, risk score ${score.risk_score.toFixed(1)}`;
}

const Tile = memo(function Tile({ account, selected, tabbable, onPick, onFocus }: {
  account: Account;
  selected: boolean;
  tabbable: boolean;
  onFocus: (id: number) => void;
  onPick?: (id: number) => void;
}) {
  const { score, error } = account;
  const Icon = error ? AlertTriangle : score && VERDICTS[score.classification].Icon;
  return (
    <button
      type="button"
      className="batch-tile"
      data-verdict={score?.classification}
      data-failed={Boolean(error)}
      aria-pressed={onPick ? selected : undefined}
      aria-label={describe(account)}
      title={describe(account)}
      tabIndex={tabbable ? 0 : -1}
      onClick={() => onPick?.(account.id)}
      onFocus={() => onFocus(account.id)}
    >
      {Icon && <Icon className="batch-tile-icon" size={16} strokeWidth={2.5} aria-hidden="true" />}
      <FormMark radii={account.radii} size={64} />
      <span className="handle">{account.handle}</span>
    </button>
  );
});

/** Arrow keys walk the field, so it is one tab stop however many rows there are. */
function walk(e: KeyboardEvent<HTMLDivElement>) {
  const tiles = [...e.currentTarget.querySelectorAll('button')];
  const at = tiles.findIndex((t) => t.matches(':focus'));
  const columns = tiles.filter((t) => t.offsetTop === tiles[0].offsetTop).length;
  const to = {
    ArrowLeft: at - 1, ArrowRight: at + 1, ArrowUp: at - columns, ArrowDown: at + columns, Home: 0, End: tiles.length - 1,
  }[e.key];
  if (to === undefined || at < 0) { return; }
  e.preventDefault();
  tiles[to]?.focus();
}

export function Field({ accounts, selected, busy, onPick }: {
  accounts: ReadonlyArray<Account>;
  selected?: number;
  busy: boolean;
  onPick?: (id: number) => void;
}) {
  // The one tab stop: where focus last was, else the selected account, else the first.
  const [last, setLast] = useState<number | null>(null);
  const stop = [last, selected].find((id) => accounts.some((a) => a.id === id)) ?? accounts[0]?.id;
  return (
    <div className="batch-field" data-busy={busy} role="group" aria-label="Accounts. Arrow keys move between them." onKeyDown={walk}>
      {accounts.map((a) => <Tile key={a.id} account={a} selected={a.id === selected} tabbable={a.id === stop} onPick={onPick} onFocus={setLast} />)}
    </div>
  );
}

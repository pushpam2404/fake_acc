import { memo, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { AlertTriangle } from 'lucide-react';
import { FormMark } from '../shape/Form';
import { easeToken, msToken, reducedMotion } from '../ui/motion';
import { VERDICTS } from '../ui/verdict';
import type { Account } from './useBatch';

export function describe({ handle, score, error }: Account) {
  if (error) { return `${handle}, could not be scored`; }
  if (!score) { return `${handle}, not scored yet`; }
  return `${handle}, ${VERDICTS[score.classification].label}, risk score ${score.risk_score.toFixed(1)}`;
}

const Tile = memo(function Tile({ account, big, selected, tabbable, onPick, onFocus }: {
  account: Account;
  big: boolean;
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
      data-account={account.id}
      data-big={big || undefined}
      data-verdict={score?.classification}
      data-failed={Boolean(error)}
      aria-pressed={onPick ? selected : undefined}
      aria-label={describe(account)}
      title={describe(account)}
      tabIndex={tabbable ? 0 : -1}
      onClick={() => onPick?.(account.id)}
      onFocus={() => onFocus(account.id)}
    >
      {Icon && <Icon className="batch-tile-icon" size={big ? 16 : 12} strokeWidth={2.5} aria-hidden="true" />}
      <FormMark radii={account.radii} size={big ? 72 : 40} />
      <span className="handle">{account.handle}</span>
    </button>
  );
});

/** Arrow keys walk the field, so it is one tab stop however many rows there are. */
function walk(e: KeyboardEvent<HTMLDivElement>) {
  const tiles = [...e.currentTarget.querySelectorAll('button')];
  const at = tiles.findIndex((t) => t.matches(':focus'));
  const to = {
    ArrowLeft: () => tiles[at - 1], ArrowRight: () => tiles[at + 1], ArrowUp: () => nearest(tiles, tiles[at], -1),
    ArrowDown: () => nearest(tiles, tiles[at], 1), Home: () => tiles[0], End: () => tiles.reduce((_, tile) => tile),
  }[e.key];
  if (!to || at < 0) { return; }
  e.preventDefault();
  to()?.focus();
}

const middle = (t: HTMLButtonElement) => t.offsetLeft + t.offsetWidth / 2;

/** Tiles come in two sizes, so up and down go by position: the closest row that way, then the closest column. */
function nearest(tiles: ReadonlyArray<HTMLButtonElement>, from: HTMLButtonElement, way: 1 | -1) {
  const away = (t: HTMLButtonElement) => (way > 0 ? t.offsetTop - from.offsetTop - from.offsetHeight : from.offsetTop - t.offsetTop - t.offsetHeight);
  const cost = (t: HTMLButtonElement) => away(t) * 1000 + Math.abs(middle(t) - middle(from));
  return tiles.filter((t) => away(t) >= 0).sort((a, b) => cost(a) - cost(b))[0];
}

interface Box { x: number; y: number; w: number; h: number }

/** Tiles travel from where they were to where the new order puts them. Only ones seen on screen are animated. */
function useTravel() {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useRef(new Map<Element, Box>());
  useLayoutEffect(() => {
    const field = ref.current;
    if (!field) { return; }
    const { top } = field.getBoundingClientRect();
    const shows = ({ y, h }: Box) => top + y < window.innerHeight && top + y + h > 0;
    const now = new Map<Element, Box>();
    for (const tile of field.querySelectorAll('button')) {
      const box = { x: tile.offsetLeft, y: tile.offsetTop, w: tile.offsetWidth, h: tile.offsetHeight };
      now.set(tile, box);
      const was = seen.current.get(tile);
      if (!was || (was.x === box.x && was.y === box.y && was.w === box.w) || !(shows(was) || shows(box)) || reducedMotion()) { continue; }
      tile.animate(
        [{ transform: `translate(${was.x - box.x}px, ${was.y - box.y}px) scale(${was.w / box.w})` }, { transform: 'none' }],
        { duration: msToken('--settle'), easing: easeToken() },
      );
    }
    seen.current = now;
  });
  return ref;
}

export function Field({ accounts, big = accounts.length, selected, busy, onPick }: {
  accounts: ReadonlyArray<Account>;
  /** how many from the front are drawn large; the rest are small */
  big?: number;
  selected?: number;
  busy: boolean;
  onPick?: (id: number) => void;
}) {
  // The one tab stop: where focus last was, else the selected account, else the first.
  const [last, setLast] = useState<number | null>(null);
  const stop = [last, selected].find((id) => accounts.some((a) => a.id === id)) ?? accounts[0]?.id;
  const ref = useTravel();
  return (
    <div ref={ref} className="batch-field" data-few={accounts.length <= 60 || undefined} data-busy={busy} role="group" aria-label="Accounts. Arrow keys move between them." onKeyDown={walk}>
      {accounts.map((a, i) => <Tile key={a.id} account={a} big={i < big} selected={a.id === selected} tabbable={a.id === stop} onPick={onPick} onFocus={setLast} />)}
    </div>
  );
}

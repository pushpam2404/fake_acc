import type { MouseEvent, ReactNode } from 'react';
import { FormMark } from '../shape/Form';
import { navigate } from './route';
import type { Health } from './useHealth';

const TABS = [
  ['/app', 'Check account'],
  ['/app/batch', 'Check a list'],
  ['/app/cases', 'Cases'],
  ['/app/sessions', 'Connected logins'],
] as const;

const HEALTH_TEXT: Record<Health, string> = {
  checking: 'Checking the server',
  waking: 'Server is waking up',
  ready: 'Server ready',
  unreachable: 'Server unreachable',
};

const BRAND_RADII = [1, 0.45, 0.85, 0.6, 0.95, 0.5];

function follow(e: MouseEvent<HTMLAnchorElement>, to: string) {
  if (e.metaKey || e.ctrlKey || e.shiftKey) { return; }
  e.preventDefault();
  navigate(to);
}

export function Shell({ path, health, children }: { path: string; health: Health; children: ReactNode }) {
  return (
    <div className="shell">
      <header className="shell-head">
        <a className="brand" href="/" onClick={(e) => follow(e, '/')}>
          <FormMark radii={BRAND_RADII} size={30} /> Fake account detector
        </a>
        <nav className="nav" aria-label="Sections">
          {TABS.map(([to, label]) => (
            <a key={to} href={to} aria-current={path === to ? 'page' : undefined} onClick={(e) => follow(e, to)}>{label}</a>
          ))}
        </nav>
        <span className="server" role="status">{HEALTH_TEXT[health]}</span>
      </header>
      <main>{children}</main>
    </div>
  );
}

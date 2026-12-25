import { useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { FormMark } from '../shape/Form';
import { follow } from './route';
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

/** The labels again in the inverse colours, cut to the current tab. The cut slides, so no letter is ever half legible. */
function useSlidingPill(path: string) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = ref.current;
    const place = () => {
      const tab = nav?.querySelector<HTMLElement>('[aria-current]');
      const pill = nav?.querySelector<HTMLElement>('.nav-pill');
      if (!nav || !tab || !pill) { return; }
      const [left, top] = [tab.offsetLeft, tab.offsetTop];
      pill.style.clipPath = `inset(${top}px ${nav.clientWidth - left - tab.offsetWidth}px ${nav.clientHeight - top - tab.offsetHeight}px ${left}px round 999px)`;
    };
    place();
    const watch = new ResizeObserver(place);
    if (nav) { watch.observe(nav); }
    return () => watch.disconnect();
  }, [path]);
  return ref;
}

export function Shell({ path, health, children }: { path: string; health: Health; children: ReactNode }) {
  const nav = useSlidingPill(path);
  return (
    <div className="shell">
      <header className="shell-head">
        <a className="brand" href="/" onClick={(e) => follow(e, '/')}>
          <FormMark radii={BRAND_RADII} size={30} /> Fake account detector
        </a>
        <nav className="nav" aria-label="Sections" ref={nav}>
          {TABS.map(([to, label]) => (
            <a key={to} href={to} aria-current={path === to ? 'page' : undefined} onClick={(e) => follow(e, to)}>{label}</a>
          ))}
          <div className="nav-pill" aria-hidden="true">{TABS.map(([to, label]) => <span key={to}>{label}</span>)}</div>
        </nav>
        <span className="server" role="status">{HEALTH_TEXT[health]}</span>
      </header>
      <main>{children}</main>
    </div>
  );
}

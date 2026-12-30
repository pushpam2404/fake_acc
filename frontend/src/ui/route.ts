import { useEffect, useState } from 'react';
import type { MouseEvent } from 'react';
import { stageShape, transition } from './motion';

/** In tab order, so moving along the list slides the page the same way. */
const TITLES = new Map([
  ['/', 'Fake account detector'],
  ['/app', 'Check account'],
  ['/app/batch', 'Check a list'],
  ['/app/cases', 'Cases'],
  ['/app/sessions', 'Connected logins'],
]);
const ORDER = [...TITLES.keys()];

/** Each history entry carries its own key, and the tab remembers where that entry was scrolled to. */
const newKey = () => `${Date.now()}-${Math.random()}`;
const entry = () => {
  if (typeof window.history.state !== 'string') { window.history.replaceState(newKey(), ''); }
  return String(window.history.state);
};
const scrollKey = (key: string) => `scroll ${key}`;
/** What the page is showing now, which trails the address while a change is on its way. */
let shown = { path: window.location.pathname, key: entry() };

const saveScroll = () => { sessionStorage.setItem(scrollKey(shown.key), String(window.scrollY)); };
const restoreScroll = () => { window.scrollTo({ top: Number(sessionStorage.getItem(scrollKey(shown.key)) ?? 0), behavior: 'instant' }); };

window.history.scrollRestoration = 'manual';
window.addEventListener('pagehide', saveScroll);

const listeners = new Set<(path: string) => void>();

function setTitle(path: string) {
  const title = TITLES.get(path) ?? 'Check account';
  document.title = path === '/' ? 'Fake account detector for X, Instagram and Facebook' : `${title} · ${TITLES.get('/')}`;
}

function arrive() {
  shown = { path: window.location.pathname, key: entry() };
  for (const tell of listeners) { tell(shown.path); }
}

function settle() {
  setTitle(shown.path);
  const heading = document.querySelector<HTMLElement>('main h1, main h2');
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  restoreScroll();
}

/** The shape is on both the front page and the stage, so it travels between them. */
const hasShape = (path: string) => path === '/' || path === '/app';

interface Trip {
  /** Where the shape leaves from and lands, when it isn't the front page and the stage. */
  from?: SVGElement | null;
  to?: () => SVGElement | null;
}

function show(trip: Trip = {}, plain = false) {
  const to = window.location.pathname;
  if (to === shown.path) {
    arrive();
    return Promise.resolve();
  }
  saveScroll();
  if (plain) {
    arrive();
    requestAnimationFrame(settle);
    return Promise.resolve();
  }
  const travels = hasShape(to) && hasShape(shown.path);
  return transition(arrive, {
    way: ORDER.indexOf(to) < ORDER.indexOf(shown.path) ? 'back' : 'forward',
    from: trip.from ?? (travels ? stageShape() : null),
    to: trip.to ?? (travels ? stageShape : undefined),
    after: settle,
  });
}

window.addEventListener('popstate', (e) => { void show({}, e.hasUAVisualTransition); });

/** Resolves once the new page is on screen. */
export function navigate(to: string, trip?: Trip): Promise<void> {
  if (to === window.location.pathname) { return Promise.resolve(); }
  window.history.pushState(newKey(), '', to);
  return show(trip);
}

export function follow(e: MouseEvent<HTMLAnchorElement>, to: string) {
  if (e.metaKey || e.ctrlKey || e.shiftKey) { return; }
  e.preventDefault();
  void navigate(to);
}

export function usePath() {
  const [path, setPath] = useState(shown.path);
  useEffect(() => {
    listeners.add(setPath);
    setTitle(shown.path);
    restoreScroll();
    return () => { listeners.delete(setPath); };
  }, []);
  return path;
}

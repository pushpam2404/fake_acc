import { flushSync } from 'react-dom';

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** An easing or duration from tokens.css, for the few animations written in script. */
export const easeToken = () => getComputedStyle(document.documentElement).getPropertyValue('--ease').trim();
export function msToken(name: '--fast' | '--move' | '--slow' | '--settle') {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return Number.parseFloat(value) * (value.endsWith('ms') ? 1 : 1000);
}

interface Trip {
  /** forward and back slide the page; fold rearranges it; still changes one part; clear drains the colour back into the shape. */
  way?: 'forward' | 'back' | 'fold' | 'still' | 'clear';
  /** The shape before, and where it is once the update is on the page. */
  from?: SVGElement | null;
  to?: () => SVGElement | null;
  /** Runs on the updated page before it is shown: scroll, focus. */
  after?: () => void;
}

const SHAPE = 'view-transition-name';
let named: SVGElement | null = null;

/** One element at a time holds the name, so a trip that interrupts another can't leave two. */
function nameShape(el: SVGElement | null) {
  named?.style.removeProperty(SHAPE);
  named = el;
  named?.style.setProperty(SHAPE, 'shape');
}

function onScreen(el: SVGElement | null | undefined) {
  const box = el?.getBoundingClientRect();
  return el && box && box.width > 0 && box.bottom > 0 && box.top < window.innerHeight ? el : null;
}

function setOrigin(el: SVGElement | null | undefined) {
  const box = el?.getBoundingClientRect();
  if (!box) { return; }
  document.documentElement.style.setProperty('--clear-at', `${box.x + box.width / 2}px ${box.y + box.height / 2}px`);
}

interface Step { update: () => void; after?: () => void }
let queued: { steps: Array<Step>; trip: Trip; done: Promise<void> } | null = null;
let current: ViewTransition | null = null;

function apply(steps: ReadonlyArray<Step>) {
  for (const { update, after } of steps) {
    flushSync(update);
    after?.();
  }
}

/**
 * Apply a state change as one view transition, or plainly where that isn't possible. Resolves once the page is
 * updated, not once it stops moving. Changes asked for before the browser gets to the first one join it.
 */
export function transition(update: () => void, trip: Trip = {}): Promise<void> {
  const root = document.documentElement;
  const step = { update, after: trip.after };
  if (queued) {
    queued.steps.push(step);
    queued.trip = trip;
    root.dataset.way = trip.way ?? root.dataset.way;
    return queued.done;
  }
  if (typeof document.startViewTransition !== 'function' || reducedMotion() || document.hidden) {
    apply([step]);
    return Promise.resolve();
  }
  root.dataset.way = trip.way ?? 'still';
  nameShape(onScreen(trip.from));
  const mine = { steps: [step], trip, done: Promise.resolve() };
  const started = document.startViewTransition(() => {
    queued = null;
    const travels = named !== null;
    nameShape(null);
    apply(mine.steps);
    const landing = mine.trip.to?.();
    setOrigin(landing);
    if (travels) { nameShape(onScreen(landing)); }
  });
  queued = mine;
  current = started;
  mine.done = started.updateCallbackDone;
  // A trip cut short by the next one rejects `ready`; the page itself is already right.
  started.ready.catch(() => undefined);
  void started.finished.finally(() => {
    if (current !== started) { return; }
    current = null;
    nameShape(null);
    delete root.dataset.way;
  });
  return mine.done;
}

/**
 * While a trip runs the browser hit-tests nothing but the root, so a click on the page would be lost. End the trip
 * and hand the click to whatever is there.
 */
window.addEventListener('click', ({ target, clientX, clientY }) => {
  const trip = current;
  if (!trip || target !== document.documentElement) { return; }
  trip.skipTransition();
  void trip.finished.then(() => {
    const hit = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>('a, button, input, select, summary');
    hit?.focus({ preventScroll: true });
    hit?.click();
  });
});

export const stageShape = () => document.querySelector<SVGElement>('[data-travel]');

import type * as THREE from 'three';

/**
 * Keeping model loading out of the way of play (docs/CHARACTER-MODELS.md, "Loading"):
 * - every model load is tracked, so a land's loading screen can wait for what the land asked for (with a
 *   cap: on a slow connection the shapes built in code stand in and the models arrive later);
 * - a model that arrives after its land is shown has its shaders compiled in the background first;
 * - other models can be fetched in idle time ahead of need, the bytes kept until they are asked for;
 * - figures that put on a model take turns, a couple a frame, so a crowd whose model just arrived does
 *   not all change in the same frame.
 */

// --- Tracking ---------------------------------------------------------------------------------

const pending = new Set<Promise<unknown>>();
let started = 0;
let finished = 0;

/** Count a load in (returns it). */
export function trackLoad<T>(p: Promise<T>): Promise<T> {
  pending.add(p);
  started++;
  const done = (): void => {
    pending.delete(p);
    finished++;
  };
  p.then(done, done);
  return p;
}

/** Loads under way. */
export function loadsPending(): number {
  return pending.size;
}

/**
 * Wait for every load under way (and any started meanwhile) to finish, or `capMs` to pass. `onProgress`
 * hears how many of the loads since the call have finished, of how many.
 */
export async function settleLoads(capMs: number, onProgress?: (done: number, total: number) => void): Promise<boolean> {
  // The loads already under way count in, as do the ones started from now on.
  const base = { started: started - pending.size, finished };
  const end = performance.now() + capMs;
  while (pending.size) {
    onProgress?.(finished - base.finished, started - base.started);
    const left = end - performance.now();
    if (left <= 0) return false;
    await Promise.race([Promise.allSettled([...pending]), new Promise((r) => setTimeout(r, Math.min(left, 120)))]);
  }
  onProgress?.(finished - base.finished, started - base.started);
  return true;
}

// --- Shader warm-up -------------------------------------------------------------------------------

let warmer: ((o: THREE.Object3D) => void) | null = null;

/** The game's way of compiling a model's shaders ahead of its first frame (set once the renderer exists). */
export function setModelWarmer(fn: ((o: THREE.Object3D) => void) | null): void {
  warmer = fn;
}

/** A model is ready to wear or place: compile what it draws with before anyone does. */
export function warmModel(o: THREE.Object3D): void {
  try {
    warmer?.(o);
  } catch {
    /* the first frame that draws it compiles it instead */
  }
}

// --- Prefetch -------------------------------------------------------------------------------------

const fetched = new Map<string, ArrayBuffer>();
const fetching = new Map<string, Promise<void>>();

/** Bytes fetched ahead for `url`, handed over once (the loader parses them instead of downloading). */
export function takePrefetched(url: string): ArrayBuffer | null {
  const b = fetched.get(url) ?? null;
  fetched.delete(url);
  return b;
}

/** Fetch these files one after another in idle time; `skip` says which are loaded or loading already. */
export function prefetchIdle(urls: string[], skip: (url: string) => boolean): void {
  const queue = urls.filter((u) => !skip(u) && !fetched.has(u) && !fetching.has(u));
  const idle = (fn: () => void): void => {
    const ric = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) ric(fn, { timeout: 3000 });
    else setTimeout(fn, 200);
  };
  const next = (): void => {
    const url = queue.shift();
    if (!url) return;
    if (skip(url)) return idle(next);
    const p = fetch(url, { priority: 'low' } as RequestInit)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((b) => { if (b && !skip(url)) fetched.set(url, b); })
      .catch(() => undefined)
      .finally(() => {
        fetching.delete(url);
        idle(next);
      });
    fetching.set(url, p);
  };
  idle(next);
}

// --- Staggered wearing ----------------------------------------------------------------------------

/** How many figures may put on a model in one frame. */
const PER_FRAME = 2;
const waiting: (() => void)[] = [];
let ticking = false;

function tick(): void {
  for (let i = 0; i < PER_FRAME && waiting.length; i++) waiting.shift()!();
  if (!waiting.length) {
    ticking = false;
    return;
  }
  schedule();
}

function schedule(): void {
  // A frame if the page is drawing; a timer otherwise (a hidden tab, a test stepping the game by hand).
  let ran = false;
  const go = (): void => {
    if (ran) return;
    ran = true;
    tick();
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go);
  setTimeout(go, 34);
}

/** Resolves when it is this figure's turn to put on its model. */
export function wearTurn(): Promise<void> {
  return new Promise((resolve) => {
    waiting.push(resolve);
    if (!ticking) {
      ticking = true;
      schedule();
    }
  });
}

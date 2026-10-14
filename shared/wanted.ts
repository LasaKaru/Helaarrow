/**
 * Wanted (README §14.9b): hide-and-hunt PvP in a secret city. Everyone is
 * dressed as a townsperson and has lookalikes in the crowd. Each archer is
 * given one rival to hunt and is hunted by someone else; the only clues are
 * a proximity compass and how people move. A hit from your hunter, or on
 * your target, is fatal; everyone else is untouchable. The host runs these
 * rules and shares the state in its world snapshot.
 */
export const WANTED_TIME = 300;
export const WANTED_RESPAWN = 4;

/** How the blow landed. */
export type KillHow = 'arrow' | 'melee' | 'thrown';
export const KILL_HOWS: readonly KillHow[] = ['arrow', 'melee', 'thrown'];

/** Points for taking your target: a blade up close beats a shot from the rooftops. */
export const WANTED_POINTS = {
  melee: 500,
  thrown: 350,
  arrow: 250,
  /** Bonus when the target never saw you coming (you were outside their view). */
  incognito: 300,
  /** Turning on your own hunter. */
  stun: 200,
} as const;

/** Proximity compass bands (metres). */
export const BANDS = [
  { max: 15, name: 'here', label: 'Close enough to touch' },
  { max: 35, name: 'close', label: 'Close by' },
  { max: 70, name: 'near', label: 'Nearby' },
  { max: Infinity, name: 'far', label: 'Far away' },
] as const;
export type Band = (typeof BANDS)[number]['name'];

export function band(d: number): Band {
  return BANDS.find((b) => d <= b.max)!.name;
}

/** The target's marker shows only this close and in sight. */
export const REVEAL_DISTANCE = 30;
/** Lookalikes per archer walking in the crowd. */
export const DOUBLES = 2;

export interface WantedState {
  /** hunter id → target id. */
  targets: Record<string, string>;
  scores: Record<string, number>;
  time: number;
  /** '' while playing, then the winner's id ('-' for a draw). */
  winner: string;
  /** Counts reassignments so clients notice a new contract. */
  round: number;
}

export function newWanted(): WantedState {
  return { targets: {}, scores: {}, time: WANTED_TIME, winner: '', round: 0 };
}

/** Deterministic shuffle so tests (and seeded hosts) can reproduce a draw. */
function shuffled<T>(list: T[], rnd: () => number): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Hand out contracts as one ring (A hunts B hunts C hunts A), so everyone
 * has exactly one target and exactly one hunter. Two archers hunt each
 * other; one alone has nobody.
 */
export function assignTargets(w: WantedState, ids: string[], rnd: () => number = Math.random): void {
  const ring = shuffled([...new Set(ids)], rnd);
  w.targets = {};
  if (ring.length >= 2) ring.forEach((id, i) => { w.targets[id] = ring[(i + 1) % ring.length]; });
  for (const id of ring) w.scores[id] ??= 0;
  w.round++;
}

/** Keep the ring valid when archers join or leave; returns true when it changed. */
export function syncRoster(w: WantedState, ids: string[], rnd: () => number = Math.random): boolean {
  const set = new Set(ids);
  const hunters = Object.keys(w.targets);
  const valid = ids.length >= 2 && hunters.length === set.size && hunters.every((h) => set.has(h) && set.has(w.targets[h]) && w.targets[h] !== h);
  if (valid) return false;
  assignTargets(w, ids, rnd);
  return true;
}

export function hunterOf(w: WantedState, id: string): string | null {
  for (const [h, t] of Object.entries(w.targets)) if (t === id) return h;
  return null;
}

/** May `a` hurt `b`? Only along a contract: hunter → target, or target → hunter. */
export function canStrike(w: WantedState, a: string, b: string): boolean {
  if (w.winner || a === b) return false;
  return w.targets[a] === b || w.targets[b] === a;
}

export type KillKind = 'contract' | 'stun' | 'none';

/** What a kill is worth, without changing anything (clients use it for the feed). */
export function killValue(w: WantedState, killer: string, victim: string, how: KillHow, incognito: boolean): { kind: KillKind; points: number } {
  if (w.winner) return { kind: 'none', points: 0 };
  if (w.targets[killer] === victim) return { kind: 'contract', points: WANTED_POINTS[how] + (incognito ? WANTED_POINTS.incognito : 0) };
  if (w.targets[victim] === killer) return { kind: 'stun', points: WANTED_POINTS.stun };
  return { kind: 'none', points: 0 };
}

/** Host: score a kill and redraw the ring so the victim gets a fresh hunter. */
export function scoreKill(w: WantedState, killer: string, victim: string, how: KillHow, incognito: boolean, ids: string[], rnd: () => number = Math.random): { kind: KillKind; points: number } {
  const v = killValue(w, killer, victim, how, incognito);
  if (v.kind === 'none') return v;
  w.scores[killer] = (w.scores[killer] ?? 0) + v.points;
  assignTargets(w, ids, rnd);
  return v;
}

/** Advance the clock; returns true on the step the match ends. */
export function stepWanted(w: WantedState, dt: number): boolean {
  if (w.winner) return false;
  w.time = Math.max(0, w.time - dt);
  if (w.time > 0) return false;
  const ranked = ranking(w);
  w.winner = !ranked.length ? '-' : ranked.length > 1 && ranked[0][1] === ranked[1][1] ? '-' : ranked[0][0];
  return true;
}

/** [id, score] best first. */
export function ranking(w: WantedState): [string, number][] {
  return Object.entries(w.scores).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** Stable per-player number for the disguise (same on every client). */
export function disguiseSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) % 100000;
}

/** Validate a Wanted state from a snapshot. */
export function parseWanted(raw: unknown): WantedState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  const id = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 40;
  if (!num(r.time) || !num(r.round) || typeof r.winner !== 'string' || r.winner.length > 40) return null;
  const targets: Record<string, string> = {};
  const scores: Record<string, number> = {};
  if (r.targets && typeof r.targets === 'object') {
    for (const [k, v] of Object.entries(r.targets as Record<string, unknown>).slice(0, 16)) if (id(k) && id(v)) targets[k] = v;
  }
  if (r.scores && typeof r.scores === 'object') {
    for (const [k, v] of Object.entries(r.scores as Record<string, unknown>).slice(0, 16)) if (id(k) && num(v)) scores[k] = Math.max(-1e6, Math.min(1e6, v));
  }
  return { targets, scores, time: Math.max(0, Math.min(WANTED_TIME, r.time)), winner: r.winner, round: r.round };
}

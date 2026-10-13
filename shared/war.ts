/**
 * Banner War (README §14.9): two teams, Blue and Crimson, fight over the
 * zone's banner sites. Standing at a site pushes it toward your team; held
 * sites score a point a second, banishing a rival archer scores five. First
 * to the target score (or ahead when time runs out) wins. The host runs the
 * rules below and shares the state in its world snapshot.
 */
export const WAR_TARGET = 250;
export const WAR_TIME = 480;
export const CAPTURE_RADIUS = 9;
/** Capture progress per second per extra archer on the site (max 3). */
export const CAPTURE_RATE = 0.22;
export const KILL_POINTS = 5;
export const RESPAWN_TIME = 5;
/** PvP arrows hit for a fraction of their Yaksha damage. */
export const PVP_DAMAGE = 0.26;

export type Team = 0 | 1;
export const TEAM_NAMES = ['Blue', 'Crimson'] as const;
export const TEAM_COLORS = ['#1e3bd6', '#b5121b'] as const;

export interface WarState {
  score: [number, number];
  /** Per site: -1 (Crimson) .. +1 (Blue). Owned at the ends. */
  sites: number[];
  time: number;
  /** -1 playing, 0/1 winning team, 2 draw. */
  winner: number;
  teams: Record<string, Team>;
}

export function newWar(sites: number): WarState {
  return { score: [0, 0], sites: new Array(sites).fill(0), time: WAR_TIME, winner: -1, teams: {} };
}

/** Site owner: 0 Blue, 1 Crimson, -1 contested/neutral. */
export function owner(progress: number): number {
  return progress >= 1 ? 0 : progress <= -1 ? 1 : -1;
}

/** Put a new archer on the smaller team (ties go Blue). */
export function assignTeam(w: WarState, id: string): Team {
  if (id in w.teams) return w.teams[id];
  const n = [0, 0];
  for (const t of Object.values(w.teams)) n[t]++;
  const t: Team = n[1] < n[0] ? 1 : 0;
  w.teams[id] = t;
  return t;
}

/**
 * Advance the war by `dt`. `presence[i]` is [blue, crimson] archers alive on
 * site i. Returns the sites that changed owner this step.
 */
export function stepWar(w: WarState, presence: [number, number][], dt: number): { site: number; team: number }[] {
  if (w.winner >= 0) return [];
  const flips: { site: number; team: number }[] = [];
  w.sites.forEach((p, i) => {
    const [b, r] = presence[i] ?? [0, 0];
    const before = owner(p);
    const diff = Math.max(-3, Math.min(3, b - r));
    if (diff !== 0) p = Math.max(-1, Math.min(1, p + diff * CAPTURE_RATE * dt));
    w.sites[i] = p;
    const after = owner(p);
    if (after !== before && after >= 0) flips.push({ site: i, team: after });
    if (after >= 0) w.score[after] += dt;
  });
  w.time = Math.max(0, w.time - dt);
  if (w.score[0] >= WAR_TARGET || w.score[1] >= WAR_TARGET || w.time <= 0) {
    w.winner = Math.floor(w.score[0]) === Math.floor(w.score[1]) ? 2 : w.score[0] > w.score[1] ? 0 : 1;
  }
  return flips;
}

export function scoreKill(w: WarState, by: string): void {
  const t = w.teams[by];
  if (t === undefined || w.winner >= 0) return;
  w.score[t] += KILL_POINTS;
}

/** Validate a war state from a snapshot. */
export function parseWar(raw: unknown): WarState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  if (!Array.isArray(r.score) || r.score.length !== 2 || !r.score.every(num)) return null;
  if (!Array.isArray(r.sites) || r.sites.length > 8 || !r.sites.every(num)) return null;
  if (!num(r.time) || !num(r.winner)) return null;
  const teams: Record<string, Team> = {};
  if (r.teams && typeof r.teams === 'object') {
    for (const [id, t] of Object.entries(r.teams as Record<string, unknown>)) if ((t === 0 || t === 1) && id.length <= 40) teams[id] = t;
  }
  return { score: [r.score[0], r.score[1]], sites: r.sites.map((p) => Math.max(-1, Math.min(1, p as number))), time: r.time, winner: r.winner, teams };
}

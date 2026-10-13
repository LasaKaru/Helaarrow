/**
 * City restoration (README §12.5): spend shards in a secret city's plaza to
 * reopen its shops and mend its walls. Each project gives a perk in that
 * city's zone and raises a blue banner over the plaza; restored projects
 * also pay a trickle of shards into the city coffer, collected at the ledger.
 */

export type ProjectId = 'smithy' | 'tailor' | 'apothecary' | 'watch' | 'walls' | 'tavern';

export interface ProjectDef {
  id: ProjectId;
  name: string;
  icon: string;
  cost: number;
  perk: string;
}

export const PROJECTS: ProjectDef[] = [
  { id: 'tavern', name: 'Reopen the tavern', icon: '🍺', cost: 150, perk: 'The city coffer earns twice as fast' },
  { id: 'smithy', name: 'Rekindle the smithy', icon: '⚒', cost: 250, perk: '+10% melee and arrow damage in this zone' },
  { id: 'tailor', name: 'Restock the tailor', icon: '🧵', cost: 200, perk: 'City cloaks are free and last three minutes' },
  { id: 'apothecary', name: 'Open the apothecary', icon: '⚗', cost: 200, perk: 'Slowly heal while inside the city walls' },
  { id: 'watch', name: 'Restore the honest watch', icon: '🛡', cost: 300, perk: 'Notoriety fades on its own; fewer patrols' },
  { id: 'walls', name: 'Mend the walls', icon: '🧱', cost: 350, perk: 'Rescue raids come less often' },
];

export const PROJECT_IDS = PROJECTS.map((p) => p.id);

/** Shards per minute each restored project pays into the coffer, and the coffer's cap. */
export const COFFER = { perProject: 1.5, cap: 400 } as const;

/** Shards waiting in the coffer after `minutes` with these projects. */
export function cofferIncome(projects: readonly ProjectId[], minutes: number, waiting: number): number {
  const rate = projects.length * COFFER.perProject * (projects.includes('tavern') ? 2 : 1);
  return Math.min(COFFER.cap, waiting + Math.max(0, minutes) * rate);
}

export interface CityRestore {
  done: ProjectId[];
  /** Shards waiting and when they were last counted (ms since epoch). */
  coffer: number;
  at: number;
}

export function parseRestore(raw: unknown): Record<string, CityRestore> {
  const out: Record<string, CityRestore> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^[a-z]{1,20}$/.test(k) || !v || typeof v !== 'object') continue;
    const r = v as Record<string, unknown>;
    const done = Array.isArray(r.done) ? r.done.filter((x): x is ProjectId => typeof x === 'string' && (PROJECT_IDS as string[]).includes(x)) : [];
    const coffer = typeof r.coffer === 'number' && Number.isFinite(r.coffer) ? Math.max(0, Math.min(COFFER.cap, r.coffer)) : 0;
    const at = typeof r.at === 'number' && Number.isFinite(r.at) ? r.at : Date.now();
    out[k] = { done: [...new Set(done)], coffer, at };
  }
  return out;
}

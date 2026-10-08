/**
 * Endless Siege modifiers (README §6.4). Every third wave an Omen falls on
 * the siege: a stacking curse that makes the Yakshas worse (chosen by the
 * host, shared with everyone). In return each archer picks one of three
 * Boons for their own run. Curses raise the score multiplier.
 */
import type { SkillEffects } from './skills';

export interface CurseDef {
  id: string;
  name: string;
  icon: string;
  text: string;
}

export const CURSES: readonly CurseDef[] = [
  { id: 'iron', name: 'Iron Skin', icon: '🛡', text: 'Yakshas have 35% more health' },
  { id: 'swift', name: 'Quickened', icon: '💨', text: 'Yakshas move 20% faster' },
  { id: 'horde', name: 'The Horde', icon: '👥', text: '40% more Yakshas each wave' },
  { id: 'masks', name: 'Masquerade', icon: '🎭', text: 'Every Yaksha wears a Sanni mask' },
  { id: 'brutes', name: 'Brute Force', icon: '🪨', text: 'Two extra brutes every wave' },
  { id: 'regrowth', name: 'Regrowth', icon: '🌱', text: 'Yakshas regenerate health' },
  { id: 'volatile', name: 'Volatile', icon: '💥', text: 'Banished Yakshas burst in a shockwave' },
  { id: 'tempest', name: 'Tempest', icon: '⛈', text: 'A permanent thunderstorm over the siege' },
  { id: 'nightfall', name: 'Nightfall', icon: '🌑', text: 'Endless night falls on the field' },
  { id: 'dry', name: 'Dry Ink', icon: '🏜', text: 'Your ink refills 30% slower' },
];

export interface BoonDef {
  id: string;
  name: string;
  icon: string;
  text: string;
  apply(e: SkillEffects): void;
}

export const BOONS: readonly BoonDef[] = [
  { id: 'nib', name: 'Sharpened Nib', icon: '✒', text: '+15% arrow damage', apply: (e) => { e.damage *= 1.15; } },
  { id: 'well', name: 'Deep Well', icon: '💧', text: '+30% ink regeneration', apply: (e) => { e.inkRegen *= 1.3; } },
  { id: 'vigor', name: 'Vigor', icon: '❤', text: '+20% health', apply: (e) => { e.maxHealth *= 1.2; } },
  { id: 'quick', name: 'Quickdraw', icon: '🏹', text: '+12% draw speed', apply: (e) => { e.drawSpeed *= 1.12; } },
  { id: 'leech', name: 'Ink Leech', icon: '🩸', text: 'Each banish restores 4 health', apply: (e) => { e.killHeal += 4; } },
  { id: 'catalyst', name: 'Catalyst', icon: '⚗', text: 'Ink reactions deal 30% more damage', apply: (e) => { e.reactionDamage *= 1.3; } },
  { id: 'fleet', name: 'Fleet', icon: '👣', text: '+10% move speed and stamina', apply: (e) => { e.moveSpeed *= 1.1; e.stamina *= 1.1; } },
  { id: 'focus', name: 'Focus', icon: '✴', text: 'Powers recharge 15% faster', apply: (e) => { e.cooldown *= 0.85; } },
  { id: 'volley', name: 'Twin Volley', icon: '➶', text: 'Perfect releases loose a second arrow', apply: (e) => { e.volley = true; } },
  { id: 'marks', name: 'Lingering Ink', icon: '◉', text: 'Ink marks last 3 s longer', apply: (e) => { e.markTime += 3; } },
];

/** Waves after which an Omen falls (every third wave). */
export function omenAfterWave(wave: number): boolean {
  return wave > 0 && wave % 3 === 0;
}

function rng(seed: number): () => number {
  let h = (seed * 2654435761) >>> 0 || 1;
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return (h >>> 0) / 4294967296;
  };
}

/** Next curse: one not already in play (null when all are). */
export function rollCurse(active: readonly string[], seed: number): CurseDef | null {
  const pool = CURSES.filter((c) => !active.includes(c.id));
  if (!pool.length) return null;
  return pool[Math.floor(rng(seed)() * pool.length)];
}

/** Three boon choices (Twin Volley only once). */
export function rollBoons(taken: readonly string[], seed: number): BoonDef[] {
  const r = rng(seed);
  const pool = BOONS.filter((b) => !(b.id === 'volley' && taken.includes('volley')));
  const out: BoonDef[] = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  return out;
}

/** Enemy-side effects of the active curses (applied by the host). */
export function curseEffects(active: readonly string[]): { hp: number; speed: number; count: number; extraBrutes: number; allMasked: boolean; regen: number; volatile: boolean } {
  const has = (id: string): boolean => active.includes(id);
  return {
    hp: has('iron') ? 1.35 : 1,
    speed: has('swift') ? 1.2 : 1,
    count: has('horde') ? 1.4 : 1,
    extraBrutes: has('brutes') ? 2 : 0,
    allMasked: has('masks'),
    regen: has('regrowth') ? 0.02 : 0,
    volatile: has('volatile'),
  };
}

/** Score multiplier for a run with these curses. */
export function scoreMultiplier(active: readonly string[]): number {
  return 1 + 0.25 * active.length;
}

/** Apply boons (and the player-side Dry Ink curse) on top of skill effects. */
export function applyRunMods(e: SkillEffects, boons: readonly string[], curses: readonly string[]): void {
  for (const id of boons) BOONS.find((b) => b.id === id)?.apply(e);
  if (curses.includes('dry')) e.inkRegen *= 0.7;
}

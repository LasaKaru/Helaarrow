/**
 * Weapon and ink mastery (F25). Every Yaksha you banish counts toward the
 * weapon or ink that landed the last blow. Five ranks per track, each a
 * small permanent edge with that weapon or ink; rank 5 earns a title. Kept
 * on the profile, so it spans heroes, modes and save slots.
 */
import { INKS, type InkId } from './inks';
import { WEAPONS, WEAPON_ORDER, type WeaponId } from './weapons';

export type MasteryId = WeaponId | `ink-${string}`;

export interface MasteryTrack {
  id: MasteryId;
  name: string;
  icon: string;
  kind: 'weapon' | 'ink';
  /** What each rank grants, in words. */
  perRank: string;
  /** The title earned at the top rank. */
  title: string;
}

/** Banishes needed for ranks 1–5. */
export const MASTERY_THRESHOLDS = [20, 60, 150, 300, 550] as const;
export const MASTERY_MAX = MASTERY_THRESHOLDS.length;

/** Per rank: weapons +3% damage and +1% critical chance; inks +3% damage and 5% cheaper. */
export const MASTERY_BONUS = { damage: 0.03, crit: 0.01, cost: 0.05 } as const;

const WEAPON_TITLES: Record<WeaponId, string> = {
  bow: 'Bowmaster',
  kastane: 'Kastane Adept',
  chakram: 'Ring of Ink',
  vel: 'Spear of Murugan',
  gada: 'Mace of the Mountain',
  shuriken: 'Shadow of Iga',
  katana: 'Sword Saint',
  woldo: 'Moon Reaper',
};

const INK_ICONS = ['🦴', '🔥', '💧', '🌙'];
const INK_TITLES = ['Bone Scribe', 'Crimson Hand', 'Azure Tide', 'Dreamwalker'];

export const MASTERY_TRACKS: readonly MasteryTrack[] = [
  ...WEAPON_ORDER.map((w): MasteryTrack => ({
    id: w,
    name: WEAPONS[w].name,
    icon: WEAPONS[w].icon,
    kind: 'weapon',
    perRank: `+${MASTERY_BONUS.damage * 100}% damage, +${MASTERY_BONUS.crit * 100}% critical chance`,
    title: WEAPON_TITLES[w],
  })),
  ...INKS.map((k): MasteryTrack => ({
    id: inkTrack(k.id),
    name: `${k.name[0]}${k.name.slice(1).toLowerCase()} ink`,
    icon: INK_ICONS[k.id] ?? '✒',
    kind: 'ink',
    perRank: `+${MASTERY_BONUS.damage * 100}% arrow damage, ${MASTERY_BONUS.cost * 100}% cheaper`,
    title: INK_TITLES[k.id] ?? `${k.name} Master`,
  })),
];

export function inkTrack(ink: InkId | number): MasteryId {
  return `ink-${INKS[ink]?.key ?? 'bone'}`;
}

export function isMasteryId(id: string): id is MasteryId {
  return MASTERY_TRACKS.some((t) => t.id === id);
}

/** Rank 0–5 for a banish count. */
export function masteryRank(count: number): number {
  let r = 0;
  while (r < MASTERY_MAX && count >= MASTERY_THRESHOLDS[r]) r++;
  return r;
}

/** 0..1 toward the next rank (1 at the top). */
export function masteryFraction(count: number): number {
  const r = masteryRank(count);
  if (r >= MASTERY_MAX) return 1;
  const a = r === 0 ? 0 : MASTERY_THRESHOLDS[r - 1], b = MASTERY_THRESHOLDS[r];
  return (count - a) / (b - a);
}

export interface MasteryEffects {
  /** Damage multiplier per weapon (melee/thrown) and per ink (arrows). */
  weapon: Record<WeaponId, number>;
  weaponCrit: Record<WeaponId, number>;
  ink: number[];
  inkCost: number[];
}

export function masteryEffects(counts: Readonly<Record<string, number>>): MasteryEffects {
  const rank = (id: MasteryId): number => masteryRank(counts[id] ?? 0);
  const weapon = {} as Record<WeaponId, number>, weaponCrit = {} as Record<WeaponId, number>;
  for (const w of WEAPON_ORDER) {
    weapon[w] = 1 + MASTERY_BONUS.damage * rank(w);
    weaponCrit[w] = MASTERY_BONUS.crit * rank(w);
  }
  return {
    weapon,
    weaponCrit,
    ink: INKS.map((k) => 1 + MASTERY_BONUS.damage * rank(inkTrack(k.id))),
    inkCost: INKS.map((k) => 1 - MASTERY_BONUS.cost * rank(inkTrack(k.id))),
  };
}

/** Titles earned (rank 5 tracks). */
export function masteryTitles(counts: Readonly<Record<string, number>>): string[] {
  return MASTERY_TRACKS.filter((t) => masteryRank(counts[t.id] ?? 0) >= MASTERY_MAX).map((t) => t.title);
}

/** Clean a stored record: known tracks only, whole non-negative counts. */
export function parseMastery(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (isMasteryId(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = Math.floor(v);
  }
  return out;
}

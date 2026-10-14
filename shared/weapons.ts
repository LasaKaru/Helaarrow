/**
 * Weapons (README §7.4). The bow stays the signature weapon; four Sri Lankan
 * and South Asian arms join it for close and mid-range fights:
 *
 *   Kastane  — the curved Sri Lankan sword: fast three-hit combo, spin heavy
 *   Vel      — Murugan's leaf-bladed spear: long thrusts, heavy is a javelin
 *   Gada     — the war mace: slow, huge hits, ground-slam heavy, cracks masks
 *   Chakram  — a thrown ink ring that cuts through a line and flies back
 *
 * and from the eastern provinces (F28):
 *
 *   Katana   — the Yamato sword: quick two-handed cuts, heavy is an iai dash
 *   Woldo    — the Joseon crescent glaive: the widest sweeps of any weapon
 *   Shuriken — iron throwing stars, three in a fan, thrown straight and fast
 *
 * Tap the attack button for the combo, hold past `chargeTime` and release for
 * the heavy. Data and damage maths live here so tests can check the balance.
 */
import { CRIT_MUL } from './rules';

export type WeaponId = 'bow' | 'kastane' | 'vel' | 'gada' | 'chakram' | 'katana' | 'woldo' | 'shuriken';
export type WeaponKind = 'bow' | 'melee' | 'thrown';
export type SwingStyle = 'slash' | 'backslash' | 'thrust' | 'overhead' | 'spin' | 'slam' | 'throw';

export interface Swing {
  style: SwingStyle;
  /** Seconds for the whole move. */
  dur: number;
  /** Fraction of `dur` when the blow lands. */
  hitAt: number;
  /** Reach in metres (radius for spin / slam). */
  reach: number;
  /** Half-angle of the cutting arc in degrees (180 = all around). */
  arc: number;
  /** Damage multiplier on the weapon's base damage. */
  mul: number;
  /** Forward step (m/s) during the windup. */
  lunge: number;
  /** Knockback strength. */
  knock: number;
  /** Stun seconds on hit (0 = none). */
  stun: number;
  stamina: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  icon: string;
  kind: WeaponKind;
  /** Base damage per hit before the swing multiplier. */
  damage: number;
  combo: Swing[];
  heavy: Swing | null;
  /** Hold time that turns a tap into a heavy attack. */
  chargeTime: number;
  /** Extra critical chance while wielded. */
  crit: number;
  /** Seconds after a swing during which the next tap continues the combo. */
  comboWindow: number;
  /** Thrown weapons: launch speed (m/s) and range (m). */
  throwSpeed?: number;
  range?: number;
  /** Thrown weapons: enemies one throw can cut through. */
  pierce?: number;
  /** Heavy hits break Sanni masks outright. */
  maskBreaker?: boolean;
  /** Held in both hands (animation). */
  twoHanded?: boolean;
  /** Thrown weapons: flies straight (no lob), and how many leave the hand at once (fanned). */
  flat?: boolean;
  volley?: number;
  /** Thrown weapons that don't come back: the hand is free again at once. */
  expendable?: boolean;
  /** Where it comes from (shown in the arsenal). */
  origin?: string;
  /** Hero level that unlocks the weapon (a story reward can unlock it sooner). */
  level: number;
  text: string;
  /** Model colour accents. */
  metal: number;
  trim: number;
}

const sw = (style: SwingStyle, dur: number, hitAt: number, reach: number, arc: number, mul: number, o: Partial<Swing> = {}): Swing => ({
  style, dur, hitAt, reach, arc, mul, lunge: 0, knock: 4, stun: 0, stamina: 6, ...o,
});

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  bow: {
    id: 'bow', name: 'Ink Bow', icon: '🏹', kind: 'bow', damage: 0, combo: [], heavy: null, chargeTime: 0, crit: 0, comboWindow: 0,
    level: 1, text: 'Draw and loose ink arrows. Perfect releases and headshots hit hardest.', metal: 0x2a2420, trim: 0xe2a72e,
  },
  kastane: {
    id: 'kastane', name: 'Kastane', icon: '🗡️', kind: 'melee', damage: 62, chargeTime: 0.45, crit: 0.15, comboWindow: 0.45,
    combo: [
      sw('slash', 0.34, 0.42, 2.7, 70, 1),
      sw('backslash', 0.34, 0.42, 2.7, 70, 1.1),
      sw('thrust', 0.44, 0.45, 3.1, 30, 1.9, { lunge: 7, knock: 7, stamina: 8 }),
    ],
    heavy: sw('spin', 0.6, 0.5, 3.3, 180, 2.6, { knock: 8, stun: 0.5, stamina: 18 }),
    level: 1, text: 'The curved lion-hilted sword of Lanka. Fast cuts that crit often; hold for a whirling spin.',
    metal: 0xdad6cc, trim: 0xe2a72e,
  },
  vel: {
    id: 'vel', name: 'Vel', icon: '🔱', kind: 'melee', damage: 72, chargeTime: 0.5, crit: 0.05, comboWindow: 0.5,
    combo: [
      sw('thrust', 0.4, 0.45, 3.8, 22, 1, { lunge: 3 }),
      sw('thrust', 0.4, 0.45, 3.8, 22, 1.2, { lunge: 4 }),
      sw('slash', 0.5, 0.45, 3.6, 110, 1.35, { knock: 8, stamina: 8 }),
    ],
    heavy: sw('throw', 0.5, 0.45, 0, 0, 3, { stun: 1.2, stamina: 16 }),
    throwSpeed: 46, range: 60, pierce: 3,
    level: 3, text: 'Murugan’s leaf-bladed spear. Out-reaches every Yaksha; hold to hurl it as a pinning javelin.',
    metal: 0xe8e2d0, trim: 0xb5121b,
  },
  gada: {
    id: 'gada', name: 'Gada', icon: '🔨', kind: 'melee', damage: 115, chargeTime: 0.6, crit: 0, comboWindow: 0.55,
    combo: [
      sw('overhead', 0.66, 0.5, 2.9, 55, 1, { knock: 10, stun: 0.4, stamina: 10 }),
      sw('slash', 0.62, 0.5, 2.9, 80, 1.25, { knock: 11, stamina: 10 }),
    ],
    heavy: sw('slam', 0.85, 0.55, 5.2, 180, 2.4, { knock: 15, stun: 1.4, stamina: 24 }),
    maskBreaker: true,
    level: 5, text: 'The war mace of legend. Slow, crushing blows; hold to slam the ground and crack Sanni masks.',
    metal: 0xe2a72e, trim: 0x5a3a2a,
  },
  chakram: {
    id: 'chakram', name: 'Chakram', icon: '⭕', kind: 'thrown', damage: 88, chargeTime: 0.5, crit: 0.1, comboWindow: 0,
    combo: [sw('throw', 0.36, 0.4, 0, 0, 1, { stamina: 5 })],
    heavy: sw('throw', 0.42, 0.4, 0, 0, 1.9, { stamina: 12 }),
    throwSpeed: 30, range: 28, pierce: 5,
    level: 2, text: 'A razor ring of hardened ink. Cuts through a line of Yakshas and flies back to your hand.',
    metal: 0x2348e8, trim: 0xf2d22e,
  },
  katana: {
    id: 'katana', name: 'Katana', icon: '⚔️', kind: 'melee', damage: 70, chargeTime: 0.5, crit: 0.2, comboWindow: 0.45,
    combo: [
      sw('slash', 0.32, 0.4, 2.9, 75, 1),
      sw('backslash', 0.32, 0.4, 2.9, 75, 1.1),
      sw('overhead', 0.42, 0.45, 3, 45, 1.6, { knock: 6, stamina: 8 }),
    ],
    // Iai: a dashing draw-cut that crosses several metres in an instant.
    heavy: sw('thrust', 0.5, 0.42, 3.4, 40, 3, { lunge: 16, knock: 6, stun: 0.6, stamina: 18 }),
    twoHanded: true, origin: 'Yamato',
    level: 7, text: 'The Yamato sword, folded a thousand times. Quick two-handed cuts that crit often; hold for an iai dash that cuts through a line.',
    metal: 0xe8e6e0, trim: 0x1a1a1a,
  },
  woldo: {
    id: 'woldo', name: 'Woldo', icon: '🌙', kind: 'melee', damage: 90, chargeTime: 0.55, crit: 0.05, comboWindow: 0.55,
    combo: [
      sw('slash', 0.55, 0.48, 3.9, 130, 1, { knock: 9, stamina: 9 }),
      sw('backslash', 0.55, 0.48, 3.9, 130, 1.15, { knock: 9, stamina: 9 }),
      sw('thrust', 0.5, 0.45, 4.3, 25, 1.5, { lunge: 4, knock: 10, stamina: 9 }),
    ],
    heavy: sw('spin', 0.8, 0.5, 4.4, 180, 2.4, { knock: 13, stun: 0.8, stamina: 22 }),
    twoHanded: true, origin: 'Joseon',
    level: 9, text: 'The crescent-moon glaive of the Joseon guard. The widest sweeps of any weapon keep a crowd at bay; hold for a whirling reap.',
    metal: 0xd8d4c8, trim: 0xb5121b,
  },
  shuriken: {
    id: 'shuriken', name: 'Shuriken', icon: '✴️', kind: 'thrown', damage: 34, chargeTime: 0.45, crit: 0.25, comboWindow: 0,
    combo: [sw('throw', 0.24, 0.35, 0, 0, 1, { stamina: 4 })],
    heavy: sw('throw', 0.32, 0.35, 0, 0, 1.6, { stamina: 10 }),
    throwSpeed: 52, range: 40, pierce: 1, flat: true, volley: 3, expendable: true, origin: 'Yamato',
    level: 4, text: 'Iron throwing stars from the hidden village of Iga. Three leave the hand at once, flat and fast; hold for a wider, harder fan.',
    metal: 0x3a3a40, trim: 0xb5121b,
  },
};

/** Arsenal order; new weapons go on the end so network indices stay stable. */
export const WEAPON_ORDER: WeaponId[] = ['bow', 'kastane', 'chakram', 'vel', 'gada', 'shuriken', 'katana', 'woldo'];

export function weaponById(id: string): WeaponDef {
  return WEAPONS[id as WeaponId] ?? WEAPONS.bow;
}

/** Weapons available at a hero level, plus any granted early by the story. */
export function unlockedWeapons(level: number, granted: Iterable<string> = []): WeaponId[] {
  const g = new Set(granted);
  return WEAPON_ORDER.filter((id) => WEAPONS[id].level <= level || g.has(id));
}

/** Damage scales gently with hero level so weapons keep up with tougher zones. */
export function levelScale(level: number): number {
  return 1 + 0.03 * Math.max(0, Math.min(40, level) - 1);
}

export interface WeaponHit {
  weapon: WeaponId;
  /** Swing used (combo step or the heavy). */
  swing: Swing;
  level: number;
  crit: boolean;
  /** Player damage multiplier (perks, skills, gear). */
  mul?: number;
}

export function weaponDamage(h: WeaponHit): number {
  const def = WEAPONS[h.weapon];
  return Math.round(def.damage * h.swing.mul * levelScale(h.level) * (h.crit ? CRIT_MUL : 1) * (h.mul ?? 1));
}

/** Is a target at (dx, dz) from the attacker, facing (fx, fz) (unit), inside the swing? */
export function inSwing(s: Swing, dx: number, dz: number, fx: number, fz: number, targetRadius = 0.4): boolean {
  const d = Math.hypot(dx, dz);
  if (d > s.reach + targetRadius) return false;
  if (s.arc >= 180 || d < 0.5) return true;
  const cos = (dx * fx + dz * fz) / d;
  // Widen the arc a little for big targets at close range.
  const slack = Math.atan2(targetRadius, Math.max(0.5, d));
  return Math.acos(Math.max(-1, Math.min(1, cos))) <= (s.arc * Math.PI) / 180 + slack;
}

/** Combo step that follows `prev` when the tap lands within the window. */
export function nextCombo(def: WeaponDef, prev: number, sinceEnd: number): number {
  if (def.combo.length === 0) return 0;
  if (prev < 0 || sinceEnd > def.comboWindow) return 0;
  return (prev + 1) % def.combo.length;
}

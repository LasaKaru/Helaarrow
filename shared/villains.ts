import { DEFAULT_LOOK, type PlayerLook } from './protocol';

/**
 * The Red Quill (README §5.6, Acts V–VII): human lieutenants with their own
 * looks, and the boss phases of Lord Ashgrave, Morwen and Minister Gwak. Pure data for the game and tests.
 */

const look = (o: Partial<PlayerLook>): PlayerLook => ({ ...DEFAULT_LOOK, inkReactive: false, ...o });

export const VILLAINS: Record<string, { look: PlayerLook; weapon: 'kastane' | 'vel' | 'gada'; scale: number }> = {
  'Brother Malverne': { look: look({ skin: '#e8c4a0', hair: '#8a8a8a', cape: '#5a1a1a', top: '#3a1a1a', skirt: '#2a1010', legs: '#1a1a1a', hairStyle: 'short', outfit: 'robe', capeStyle: 'long', headgear: 'hood', height: 1.05, build: 1.05 }), weapon: 'gada', scale: 1.1 },
  'Captain Varga': { look: look({ skin: '#c98e62', hair: '#1a1a1a', cape: '#8a1a1a', top: '#1a2a4a', skirt: '#1a1a2a', legs: '#e8e0d0', hairStyle: 'ponytail', outfit: 'pants', capeStyle: 'short', headgear: 'hat', height: 1.08, build: 1.15 }), weapon: 'kastane', scale: 1.12 },
  'Lady Hester Vane': { look: look({ skin: '#f1d0b5', hair: '#2a1a12', cape: '#2a0a14', top: '#5a0a1a', skirt: '#1a0a10', legs: '#1a1a1a', hairStyle: 'bun', outfit: 'skirt', capeStyle: 'long', headgear: 'hat', height: 1.02 }), weapon: 'vel', scale: 1.08 },
  'Thane Corrach': { look: look({ skin: '#e8c4a0', hair: '#b0502a', cape: '#3a3a3a', top: '#5a5a5a', skirt: '#2a3a5a', legs: '#3a3a3a', hairStyle: 'long', outfit: 'skirt', capeStyle: 'long', headgear: 'none', height: 1.1, build: 1.2 }), weapon: 'gada', scale: 1.14 },
  'Morwen, the Grey Lady': { look: look({ skin: '#e8e4e0', hair: '#c8c8cc', cape: '#8a8a90', top: '#5a5a62', skirt: '#3a3a42', legs: '#2a2a30', bow: '#b00d1e', hairStyle: 'long', outfit: 'robe', capeStyle: 'long', headgear: 'hood', height: 1.06 }), weapon: 'vel', scale: 1.1 },
  'Lord Kurogane': { look: look({ skin: '#e6c39a', hair: '#141414', cape: '#1a1a1a', top: '#2a1a1a', skirt: '#141414', legs: '#2a2a2a', bow: '#b00d1e', hairStyle: 'bun', outfit: 'pants', capeStyle: 'short', headgear: 'mask', height: 1.08, build: 1.2 }), weapon: 'kastane', scale: 1.14 },
  'Minister Gwak': { look: look({ skin: '#e0bc94', hair: '#1a1a1a', cape: '#2a1030', top: '#4a1a3a', skirt: '#1a0a1a', legs: '#f0ece0', bow: '#b00d1e', hairStyle: 'bun', outfit: 'robe', capeStyle: 'long', headgear: 'hat', height: 1.06, build: 1.05 }), weapon: 'vel', scale: 1.18 },
  'Lord Ashgrave': { look: look({ skin: '#d8c0b0', hair: '#e8e8e8', cape: '#b00d1e', top: '#1a1a1a', skirt: '#2a0a0a', legs: '#111111', bow: '#b00d1e', hairStyle: 'long', outfit: 'robe', capeStyle: 'long', headgear: 'mask', height: 1.1, build: 1.1 }), weapon: 'vel', scale: 1.25 },
  // The Wardens' master (X10 finale): a figure cut out of the page, white on white.
  'The Erasure': { look: look({ skin: '#f4f2ec', hair: '#f4f2ec', cape: '#e8e6e0', top: '#f4f2ec', skirt: '#ecebe6', legs: '#f4f2ec', bow: '#f4f2ec', hairStyle: 'long', outfit: 'robe', capeStyle: 'long', headgear: 'mask' }), weapon: 'gada', scale: 1.35 },
};

/** Ashgrave's fight: phase by remaining health. */
export interface BossPhase {
  /** Starts when health drops to this fraction. */
  at: number;
  title: string;
  line: string;
  /** Masked Yakshas summoned; he is shielded until they fall. */
  summons: number;
  /** Seconds between red-rain strikes on the player (0 = none). */
  rain: number;
  /** Move-speed multiplier. */
  speed: number;
}

/** Morwen's fight: the mist summons her guard, then she rains frost-ink from the nib. */
export const MORWEN_PHASES: BossPhase[] = [
  { at: 1, title: 'THE GREY LADY', line: 'Hush, archer. The mist is listening.', summons: 0, rain: 0, speed: 1 },
  { at: 0.66, title: 'THE MIST RISES', line: 'Come out of the grey, my ink. Come and hold them.', summons: 5, rain: 0, speed: 1.1 },
  { at: 0.33, title: 'THE LAST SHARD', line: 'Then I will write the winter on you.', summons: 3, rain: 2.2, speed: 1.35 },
];

/** Minister Gwak's fight: the palace guard first, then ink rains from the eaves. */
export const GWAK_PHASES: BossPhase[] = [
  { at: 1, title: 'MINISTER GWAK', line: 'Kneel, archer. Every edict in this kingdom is written by my hand.', summons: 0, rain: 0, speed: 1 },
  { at: 0.66, title: 'THE ROYAL SEAL', line: 'Guards! The seal commands you, seize them!', summons: 5, rain: 0, speed: 1.1 },
  { at: 0.33, title: 'THE LAST EDICT', line: 'Then I decree the sky itself against you.', summons: 3, rain: 2.4, speed: 1.35 },
];

/** The Erasure's fight (X10 finale): the white shadows of old Wardens first, then the page itself goes blank around you. */
export const ERASURE_PHASES: BossPhase[] = [
  { at: 1, title: 'THE ERASURE', line: 'Hush now. Nothing needs to be written.', summons: 0, rain: 0, speed: 1 },
  { at: 0.66, title: 'WHITE SHADOWS', line: 'Come back, my Wardens. Come back blank.', summons: 6, rain: 0, speed: 1.15 },
  { at: 0.33, title: 'THE BLANK PAGE', line: 'Then I will unwrite the ground beneath you.', summons: 4, rain: 2, speed: 1.4 },
];

/** Boss phases for a named target (Ashgrave's by default). */
export function phasesFor(name: string): BossPhase[] {
  return name === 'Morwen, the Grey Lady' ? MORWEN_PHASES : name === 'Minister Gwak' ? GWAK_PHASES : name === 'The Erasure' ? ERASURE_PHASES : ASHGRAVE_PHASES;
}

export const ASHGRAVE_PHASES: BossPhase[] = [
  { at: 1, title: 'LORD ASHGRAVE', line: 'Come, archer. Let me read you your ending.', summons: 0, rain: 0, speed: 1 },
  { at: 0.66, title: 'THE QUILL WRITES', line: 'Rise, my ink! Rise and kneel!', summons: 4, rain: 0, speed: 1.1 },
  { at: 0.33, title: 'RED RAIN', line: 'Then let the sky bleed for you.', summons: 2, rain: 2.6, speed: 1.3 },
];

/** Which phase applies at a health fraction. */
export function bossPhase(hp01: number, phases: BossPhase[] = ASHGRAVE_PHASES): number {
  let p = 0;
  phases.forEach((ph, i) => { if (hp01 <= ph.at) p = i; });
  return p;
}

/** Red rain: damage, telegraph time and radius. */
export const RED_RAIN = { dmg: 22, warn: 1.1, radius: 3.2 } as const;

/** Human foot soldiers (README §11.1): the corrupted City Watch (slingers) and Red Quill cultists (blades). */
export const GUARD_LOOKS: Record<'watch' | 'cultist' | 'zealot', { look: PlayerLook; weapon: 'kastane' | 'vel' | 'gada' | null; scale: number }> = {
  // The city watch wears the police warrior model.
  watch: { look: look({ skin: '#e0b896', hair: '#4a3a2a', cape: '#1e2a4a', top: '#1e2a4a', skirt: '#2a2a32', legs: '#e8e0d0', hairStyle: 'short', outfit: 'pants', capeStyle: 'short', headgear: 'hat', build: 1.05, model: 'guard' }), weapon: null, scale: 1.04 },
  cultist: { look: look({ skin: '#c98e62', hair: '#1a1a1a', cape: '#8a0a14', top: '#5a0a10', skirt: '#2a0a0a', legs: '#1a1a1a', hairStyle: 'short', outfit: 'robe', capeStyle: 'scarf', headgear: 'mask', build: 1.0 }), weapon: 'kastane', scale: 1.04 },
  zealot: { look: look({ skin: '#b9784f', hair: '#1a1a1a', cape: '#b00d1e', top: '#3a0a0a', skirt: '#1a0505', legs: '#111111', hairStyle: 'short', outfit: 'robe', capeStyle: 'long', headgear: 'hood', height: 1.08, build: 1.2 }), weapon: 'gada', scale: 1.2 },
};

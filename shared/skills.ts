/**
 * Hero skill trees and XP (README §5.7). Every hero levels separately and
 * spends one point per level across three shared trees (Bow, Ink, Wing)
 * plus a signature skill of their own. Pure data and maths so the server,
 * saves and tests can share it.
 */
import { HEROES } from './heroes';

export const MAX_LEVEL = 40;
/** Prestige stars a hero can earn by going back to level 1 from MAX_LEVEL, and what each is worth. */
export const MAX_PRESTIGE = 10;
export const PRESTIGE_BONUS = 0.02;

export type SkillTree = 'bow' | 'ink' | 'wing' | 'hero';

/** Everything a skill can change. Multipliers default to 1, flags to false. */
export interface SkillEffects {
  maxHealth: number;
  stamina: number;
  drawSpeed: number;
  damage: number;
  inkRegen: number;
  maxInk: number;
  crowSpeed: number;
  moveSpeed: number;
  /** Perfect release fires a second arrow. */
  volley: boolean;
  /** Extra seconds on ink marks. */
  markTime: number;
  /** Reaction damage multiplier. */
  reactionDamage: number;
  /** Power cooldown multiplier. */
  cooldown: number;
  /** Ink refunded per reaction you set off. */
  reactionInk: number;
  /** Extra ultimate charge per reaction. */
  reactionUlt: number;
  /** Climbing stamina multiplier. */
  climbCost: number;
  /** No fall damage, cheaper gliding. */
  featherfall: boolean;
  /** Perfect-draw window multiplier. */
  perfectWindow: number;
  /** Damage taken multiplier. */
  damageTaken: number;
  /** Dream bloom radius multiplier. */
  bloom: number;
  /** Health restored per banish. */
  killHeal: number;
  /** Sprint stamina multiplier. */
  sprintCost: number;
  /** Extra critical-hit chance (added to BASE_CRIT). */
  crit: number;
  /** Damage multiplier against stunned or frozen foes (W1). */
  controlDamage: number;
  /** Reach, radius and duration multiplier for Ink Step, Winter Brush, Mending Circle and Ink Vortex (W1). */
  powerReach: number;
  /** Extra move speed (a fraction) for 4 seconds after casting a power (W1). */
  castHaste: number;
}

export const BASE_EFFECTS: SkillEffects = {
  maxHealth: 1, stamina: 1, drawSpeed: 1, damage: 1, inkRegen: 1, maxInk: 1, crowSpeed: 1, moveSpeed: 1,
  volley: false, markTime: 0, reactionDamage: 1, cooldown: 1, reactionInk: 0, reactionUlt: 0,
  climbCost: 1, featherfall: false, perfectWindow: 1, damageTaken: 1, bloom: 1, killHeal: 0, sprintCost: 1, crit: 0,
  controlDamage: 1, powerReach: 1, castHaste: 0,
};

export interface SkillDef {
  id: string;
  tree: SkillTree;
  name: string;
  icon: string;
  /** Text per rank (shown with the current and next rank). */
  text: string;
  ranks: number;
  /** Hero level needed to put a point here. */
  level: number;
  /** Previous skill in the tree that needs at least one point. */
  requires?: string;
  /** Hero signature skills belong to one hero. */
  hero?: string;
  apply(e: SkillEffects, rank: number): void;
}

const mul = (k: keyof SkillEffects, per: number) => (e: SkillEffects, r: number): void => {
  (e[k] as number) *= 1 + per * r;
};

export const SKILLS: readonly SkillDef[] = [
  // Bow: the archer's craft.
  { id: 'steady', tree: 'bow', name: 'Steady Hand', icon: '🏹', text: '+4% draw speed per rank', ranks: 3, level: 1, apply: mul('drawSpeed', 0.04) },
  { id: 'keen', tree: 'bow', name: 'Keen Eye', icon: '🎯', text: '+4% arrow damage and +3% critical chance per rank', ranks: 3, level: 3, requires: 'steady', apply: (e, r) => { e.damage *= 1 + 0.04 * r; e.crit += 0.03 * r; } },
  { id: 'quiver', tree: 'bow', name: 'Deep Inkwell', icon: '🫙', text: '+10% maximum ink per rank', ranks: 2, level: 6, requires: 'keen', apply: mul('maxInk', 0.1) },
  { id: 'poise', tree: 'bow', name: 'Poise', icon: '🪶', text: '+25% perfect-draw window per rank', ranks: 2, level: 9, requires: 'quiver', apply: mul('perfectWindow', 0.25) },
  { id: 'volley', tree: 'bow', name: 'Twin Volley', icon: '➶', text: 'Perfect releases loose a second arrow', ranks: 1, level: 14, requires: 'poise', apply: (e) => { e.volley = true; } },
  { id: 'hunter', tree: 'bow', name: 'Hunter’s Mark', icon: '🎯', text: '+10% damage per rank to stunned or frozen foes', ranks: 2, level: 20, requires: 'volley', apply: mul('controlDamage', 0.1) },
  { id: 'eagle', tree: 'bow', name: 'Eagle’s Eye', icon: '🦅', text: '+5% damage and +4% critical chance per rank', ranks: 2, level: 32, requires: 'volley', apply: (e, r) => { e.damage *= 1 + 0.05 * r; e.crit += 0.04 * r; } },
  { id: 'deadeye', tree: 'bow', name: 'Deadeye', icon: '◎', text: 'Perfect-draw window +40%, +10% damage', ranks: 1, level: 38, requires: 'eagle', apply: (e) => { e.perfectWindow *= 1.4; e.damage *= 1.1; } },
  // Ink: marks, reactions and powers.
  { id: 'flow', tree: 'ink', name: 'Ink Flow', icon: '💧', text: '+8% ink regeneration per rank', ranks: 3, level: 1, apply: mul('inkRegen', 0.08) },
  { id: 'potent', tree: 'ink', name: 'Lasting Marks', icon: '◉', text: '+2 s ink marks, +15% reaction damage per rank', ranks: 2, level: 4, requires: 'flow', apply: (e, r) => { e.markTime += 2 * r; e.reactionDamage *= 1 + 0.15 * r; } },
  { id: 'focus', tree: 'ink', name: 'Focus', icon: '✴', text: '-8% power cooldowns per rank', ranks: 2, level: 7, requires: 'potent', apply: (e, r) => { e.cooldown *= 1 - 0.08 * r; } },
  { id: 'siphon', tree: 'ink', name: 'Siphon', icon: '⟲', text: 'Reactions you set off refund 8 ink per rank', ranks: 2, level: 10, requires: 'focus', apply: (e, r) => { e.reactionInk += 8 * r; } },
  { id: 'overflow', tree: 'ink', name: 'Overflow', icon: '⚡', text: 'Reactions charge your ultimate twice as fast', ranks: 1, level: 15, requires: 'siphon', apply: (e) => { e.reactionUlt += 1; } },
  { id: 'longbrush', tree: 'ink', name: 'Long Brush', icon: '🖌', text: 'Ink Step, Winter Brush, Mending Circle and Ink Vortex reach 12% further and last 12% longer per rank', ranks: 2, level: 20, requires: 'overflow', apply: mul('powerReach', 0.12) },
  { id: 'wellspring', tree: 'ink', name: 'Wellspring', icon: '⛲', text: '+10% maximum ink and ink regeneration per rank', ranks: 2, level: 31, requires: 'overflow', apply: (e, r) => { e.maxInk *= 1 + 0.1 * r; e.inkRegen *= 1 + 0.1 * r; } },
  { id: 'catalyst', tree: 'ink', name: 'Catalyst', icon: '⚗', text: '+30% reaction damage, -10% power cooldowns', ranks: 1, level: 37, requires: 'wellspring', apply: (e) => { e.reactionDamage *= 1.3; e.cooldown *= 0.9; } },
  // Wing: movement and the crow.
  { id: 'stride', tree: 'wing', name: 'Fleet Foot', icon: '👣', text: '+3% move speed per rank', ranks: 3, level: 1, apply: mul('moveSpeed', 0.03) },
  { id: 'lungs', tree: 'wing', name: 'Second Wind', icon: '🌬', text: '+8% stamina per rank', ranks: 3, level: 3, requires: 'stride', apply: mul('stamina', 0.08) },
  { id: 'wing', tree: 'wing', name: 'Swift Wing', icon: '🐦', text: '+8% crow speed per rank', ranks: 2, level: 6, requires: 'lungs', apply: mul('crowSpeed', 0.08) },
  { id: 'grip', tree: 'wing', name: 'Sure Grip', icon: '🧗', text: 'Climbing costs 25% less stamina per rank', ranks: 2, level: 9, requires: 'wing', apply: (e, r) => { e.climbCost *= 1 - 0.25 * r; } },
  { id: 'feather', tree: 'wing', name: 'Featherfall', icon: '🍃', text: 'No fall damage; gliding costs half the stamina', ranks: 1, level: 13, requires: 'grip', apply: (e) => { e.featherfall = true; } },
  { id: 'slipstream', tree: 'wing', name: 'Slipstream', icon: '💨', text: 'After casting a power, move 12% faster per rank for 4 seconds', ranks: 2, level: 20, requires: 'feather', apply: (e, r) => { e.castHaste += 0.12 * r; } },
  { id: 'tempest', tree: 'wing', name: 'Tempest', icon: '🌪', text: '+5% move speed and +6% crow speed per rank', ranks: 2, level: 33, requires: 'feather', apply: (e, r) => { e.moveSpeed *= 1 + 0.05 * r; e.crowSpeed *= 1 + 0.06 * r; } },
  { id: 'stormrider', tree: 'wing', name: 'Stormrider', icon: '⛈', text: '+20% stamina, take 8% less damage', ranks: 1, level: 39, requires: 'tempest', apply: (e) => { e.stamina *= 1.2; e.damageTaken *= 0.92; } },
  // Signatures: one per hero, from level 10.
  { id: 'sig-nila', tree: 'hero', hero: 'nila', name: 'Perfect Form', icon: '✒', text: 'Perfect-draw window +40%, +8% damage', ranks: 1, level: 10, apply: (e) => { e.perfectWindow *= 1.4; e.damage *= 1.08; } },
  { id: 'sig-kavi', tree: 'hero', hero: 'kavi', name: 'Bulwark', icon: '🛡', text: 'Take 15% less damage, +10% health', ranks: 1, level: 10, apply: (e) => { e.damageTaken *= 0.85; e.maxHealth *= 1.1; } },
  { id: 'sig-sanda', tree: 'hero', hero: 'sanda', name: 'Pilgrim’s Calm', icon: '☸', text: '+25% ink regeneration, -10% power cooldowns', ranks: 1, level: 10, apply: (e) => { e.inkRegen *= 1.25; e.cooldown *= 0.9; } },
  { id: 'sig-rani', tree: 'hero', hero: 'rani', name: 'Dream Trail', icon: '✿', text: 'Dream blooms grow 35% wider, marks last 2 s longer', ranks: 1, level: 10, apply: (e) => { e.bloom *= 1.35; e.markTime += 2; } },
  { id: 'sig-dara', tree: 'hero', hero: 'dara', name: 'Blood Ink', icon: '🩸', text: 'Each banish restores 5 health', ranks: 1, level: 10, apply: (e) => { e.killHeal += 5; } },
  { id: 'sig-ashan', tree: 'hero', hero: 'ashan', name: 'Tireless', icon: '⛰', text: 'Sprinting and climbing cost 35% less stamina', ranks: 1, level: 10, apply: (e) => { e.sprintCost *= 0.65; e.climbCost *= 0.65; } },
  { id: 'sig-edmund', tree: 'hero', hero: 'edmund', name: 'Yeoman’s Eye', icon: '🏹', text: 'Perfect-draw window +25%, +6% damage', ranks: 1, level: 10, apply: (e) => { e.perfectWindow *= 1.25; e.damage *= 1.06; } },
  { id: 'sig-leela', tree: 'hero', hero: 'leela', name: 'Monsoon Legs', icon: '🌊', text: 'Sprinting costs 25% less stamina, +10% health', ranks: 1, level: 10, apply: (e) => { e.sprintCost *= 0.75; e.maxHealth *= 1.1; } },
  { id: 'sig-ada', tree: 'hero', hero: 'ada', name: 'Deduction', icon: '🔎', text: 'Ink marks last 3 s longer, -10% power cooldowns', ranks: 1, level: 10, apply: (e) => { e.markTime += 3; e.cooldown *= 0.9; } },
  { id: 'sig-isla', tree: 'hero', hero: 'isla', name: 'Ghillie’s Eye', icon: '🦌', text: '+6% critical chance, +10% move speed', ranks: 1, level: 10, apply: (e) => { e.crit += 0.06; e.moveSpeed *= 1.1; } },
  { id: 'sig-tomoe', tree: 'hero', hero: 'tomoe', name: 'Falling Petal', icon: '🌸', text: 'Perfect-draw window +30%, +8% critical chance', ranks: 1, level: 10, apply: (e) => { e.perfectWindow *= 1.3; e.crit += 0.08; } },
  { id: 'sig-seoyeon', tree: 'hero', hero: 'seoyeon', name: 'Five Darts', icon: '🎯', text: '+10% damage, -12% power cooldowns', ranks: 1, level: 10, apply: (e) => { e.damage *= 1.1; e.cooldown *= 0.88; } },
  { id: 'sig-chenda', tree: 'hero', hero: 'chenda', name: 'Apsara’s Grace', icon: '💃', text: 'Sprinting costs 30% less stamina, +15% reaction damage', ranks: 1, level: 10, apply: (e) => { e.sprintCost *= 0.7; e.reactionDamage *= 1.15; } },
  { id: 'sig-aigerim', tree: 'hero', hero: 'aigerim', name: 'Golden Eagle', icon: '🦅', text: '+15% crow speed, +6% critical chance', ranks: 1, level: 10, apply: (e) => { e.crowSpeed *= 1.15; e.crit += 0.06; } },
  { id: 'sig-karma', tree: 'hero', hero: 'karma', name: 'Butter-Lamp Mantra', icon: '🪔', text: '+20% ink regeneration, take 10% less damage', ranks: 1, level: 10, apply: (e) => { e.inkRegen *= 1.2; e.damageTaken *= 0.9; } },
  { id: 'sig-lanying', tree: 'hero', hero: 'lanying', name: 'Repeating Bolts', icon: '🎯', text: 'Perfect release looses a second bolt, +6% damage', ranks: 1, level: 10, apply: (e) => { e.volley = true; e.damage *= 1.06; } },
  { id: 'sig-vasilisa', tree: 'hero', hero: 'vasilisa', name: 'The Doll in the Apron', icon: '🪆', text: 'No fall damage, climbing costs 25% less', ranks: 1, level: 10, apply: (e) => { e.featherfall = true; e.climbCost *= 0.75; } },
  { id: 'sig-jaci', tree: 'hero', hero: 'jaci', name: 'Curare', icon: '🌿', text: 'Ink marks last 3 seconds longer, +15% reaction damage', ranks: 1, level: 10, apply: (e) => { e.markTime += 3; e.reactionDamage *= 1.15; } },
  { id: 'sig-ulrich', tree: 'hero', hero: 'ulrich', name: 'Woodsman’s Grit', icon: '🪓', text: 'Take 12% less damage, +10% stamina', ranks: 1, level: 10, apply: (e) => { e.damageTaken *= 0.88; e.stamina *= 1.1; } },
  { id: 'sig-kaya', tree: 'hero', hero: 'kaya', name: 'Parthian Shot', icon: '🐎', text: '+12% draw speed, perfect-draw window 20% wider', ranks: 1, level: 10, apply: (e) => { e.drawSpeed *= 1.12; e.perfectWindow *= 1.2; } },
  { id: 'sig-janosik', tree: 'hero', hero: 'janosik', name: 'Highwayman’s Luck', icon: '🪓', text: '+10% damage, +6% move speed', ranks: 1, level: 10, apply: (e) => { e.damage *= 1.1; e.moveSpeed *= 1.06; } },
  { id: 'sig-aurore', tree: 'hero', hero: 'aurore', name: 'Poacher’s Patience', icon: '🦌', text: '+8% critical chance, +6% draw speed', ranks: 1, level: 10, apply: (e) => { e.crit += 0.08; e.drawSpeed *= 1.06; } },
  { id: 'sig-citlali', tree: 'hero', hero: 'citlali', name: 'Desert Eyes', icon: '🌵', text: '+10% damage at long range, +6% draw speed', ranks: 1, level: 10, apply: (e) => { e.damage *= 1.1; e.drawSpeed *= 1.06; } },
  { id: 'sig-mai', tree: 'hero', hero: 'mai', name: 'Sea Legs', icon: '⛵', text: '+8% draw speed, +5% move speed', ranks: 1, level: 10, apply: (e) => { e.drawSpeed *= 1.08; e.moveSpeed *= 1.05; } },
  { id: 'sig-ranger', tree: 'hero', hero: 'ranger', name: 'Between Two Heartbeats', icon: '🌿', text: 'Perfect-draw window +20%, +5% damage', ranks: 1, level: 10, apply: (e) => { e.perfectWindow *= 1.2; e.damage *= 1.05; } },
  { id: 'sig-mei', tree: 'hero', hero: 'mei', name: 'Off the Page', icon: '✏️', text: '+8% critical chance, +6% move speed', ranks: 1, level: 10, apply: (e) => { e.crit += 0.08; e.moveSpeed *= 1.06; } },
  { id: 'sig-elowen', tree: 'hero', hero: 'elowen', name: 'Song of the Bow', icon: '🍃', text: '+20% ink regeneration, -8% power cooldowns', ranks: 1, level: 10, apply: (e) => { e.inkRegen *= 1.2; e.cooldown *= 0.92; } },
  { id: 'sig-arun', tree: 'hero', hero: 'arun', name: 'Pilgrim Roads', icon: '🧣', text: 'Sprinting costs 20% less stamina, +5% damage', ranks: 1, level: 10, apply: (e) => { e.sprintCost *= 0.8; e.damage *= 1.05; } },
  { id: 'sig-kiya', tree: 'hero', hero: 'kiya', name: 'Land of the Bow', icon: '🏺', text: '+10% damage, +5% draw speed', ranks: 1, level: 10, apply: (e) => { e.damage *= 1.1; e.drawSpeed *= 1.05; } },
];

export const SKILL_BY_ID: Record<string, SkillDef> = Object.fromEntries(SKILLS.map((s) => [s.id, s]));

/** Total XP needed to reach `level` (level 1 = 0 XP). */
export function xpForLevel(level: number): number {
  const l = Math.max(1, Math.min(MAX_LEVEL, level)) - 1;
  return Math.round(120 * l + 30 * l * l);
}

export function levelForXp(xp: number): number {
  let l = 1;
  while (l < MAX_LEVEL && xp >= xpForLevel(l + 1)) l++;
  return l;
}

export interface HeroProgress {
  xp: number;
  ranks: Record<string, number>;
  /** Prestige stars (times this hero went back to level 1 from MAX_LEVEL). */
  prestige?: number;
}

export function pointsSpent(p: HeroProgress): number {
  return Object.values(p.ranks).reduce((a, b) => a + b, 0);
}

export function pointsFree(p: HeroProgress): number {
  return levelForXp(p.xp) - 1 - pointsSpent(p);
}

/** Can a point go into `id` for this hero right now? Returns the reason if not. */
export function canRank(hero: string, p: HeroProgress, id: string): string | null {
  const s = SKILL_BY_ID[id];
  if (!s) return 'Unknown skill';
  if (s.hero && s.hero !== hero) return 'Another hero’s signature';
  const r = p.ranks[id] ?? 0;
  if (r >= s.ranks) return 'Mastered';
  if (levelForXp(p.xp) < s.level) return `Requires level ${s.level}`;
  if (s.requires && !(p.ranks[s.requires] > 0)) return `Requires ${SKILL_BY_ID[s.requires].name}`;
  if (pointsFree(p) <= 0) return 'No skill points';
  return null;
}

/** Combined effects of a hero's ranks. */
export function skillEffects(hero: string, p: HeroProgress | null): SkillEffects {
  const e = { ...BASE_EFFECTS };
  if (!p) return e;
  // Each prestige star: a little more damage and health, for good.
  const stars = Math.min(MAX_PRESTIGE, p.prestige ?? 0);
  e.damage *= 1 + PRESTIGE_BONUS * stars;
  e.maxHealth *= 1 + PRESTIGE_BONUS * stars;
  for (const [id, r] of Object.entries(p.ranks)) {
    const s = SKILL_BY_ID[id];
    if (!s || r <= 0 || (s.hero && s.hero !== hero)) continue;
    s.apply(e, Math.min(r, s.ranks));
  }
  return e;
}

/** Clean a saved progress record (drops unknown skills and overspent ranks). */
export function parseHeroProgress(raw: unknown): HeroProgress {
  const out: HeroProgress = { xp: 0, ranks: {} };
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  out.xp = typeof r.xp === 'number' && Number.isFinite(r.xp) ? Math.max(0, Math.min(xpForLevel(MAX_LEVEL), Math.floor(r.xp))) : 0;
  if (typeof r.prestige === 'number' && Number.isFinite(r.prestige) && r.prestige > 0) out.prestige = Math.min(MAX_PRESTIGE, Math.floor(r.prestige));
  let budget = levelForXp(out.xp) - 1;
  if (r.ranks && typeof r.ranks === 'object') {
    for (const s of SKILLS) {
      const v = (r.ranks as Record<string, unknown>)[s.id];
      if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) continue;
      const n = Math.min(Math.floor(v), s.ranks, budget);
      if (n > 0) {
        out.ranks[s.id] = n;
        budget -= n;
      }
    }
  }
  return out;
}

/** Can this hero prestige now? */
export function canPrestige(p: HeroProgress): boolean {
  return levelForXp(p.xp) >= MAX_LEVEL && (p.prestige ?? 0) < MAX_PRESTIGE;
}

/** XP rewards (README §5.7). */
export const XP = {
  /** By EnemyKind: Grunt, Brute, Thrower, Warden. */
  kill: [10, 30, 12, 300] as readonly number[],
  headshot: 3,
  reaction: 8,
  banner: 150,
  mission: 120,
  chapter: 250,
  victory: 400,
} as const;

export const HERO_IDS = HEROES.map((h) => h.id);

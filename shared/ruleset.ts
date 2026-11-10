/**
 * Rules (R4): how much the game helps you, in one choice. The Living World
 * changes how Hela looks; the rules change how it plays.
 *
 *  - Story: for the tale and the sights. Gentler fights, strong aim assist,
 *    generous timers and stealth, health that comes back quickly.
 *  - Classic: the game as designed (every value as it was).
 *  - Immersive: nothing on screen the archer couldn't know. No minimap or
 *    compass markers (open the map to find your way), no damage numbers, a
 *    reticle only at full draw, no aim assist, harder hits, falls that hurt,
 *    health that only returns at rest or with food and potions.
 *
 * Pure numbers and switches the game reads; the individual settings
 * (damage numbers, aim assist…) still apply on top in Classic, so nothing a
 * player tuned is lost. Story and Immersive set them for you.
 */

export const RULESETS = ['story', 'classic', 'immersive'] as const;
export type Ruleset = (typeof RULESETS)[number];

export const RULE_NAMES: Record<Ruleset, string> = { story: 'Story', classic: 'Classic', immersive: 'Immersive' };

export const RULE_HINTS: Record<Ruleset, string> = {
  story: 'For the tale and the sights: gentler fights, strong aim help, health returns quickly.',
  classic: 'HELARROW as designed.',
  immersive: 'Only what the archer could know: no minimap or markers, no numbers, a reticle only at full draw, no aim help, harder hits.',
};

export interface Rules {
  /** Minimap in the corner. */
  minimap: boolean;
  /** Markers on the compass (objectives, waypoints, banners). The bearing itself stays. */
  compassMarkers: boolean;
  /** Floating damage numbers. null = the player's own setting. */
  damageNumbers: boolean | null;
  /** When the reticle shows: while aiming, or only at full draw. */
  reticle: 'aiming' | 'drawn';
  /** Aim assist strength (0 = off); null = the player's own setting. */
  aimAssist: number | null;
  /** Damage the player takes, as a multiple. */
  damageTaken: number;
  /** Health regained out of combat, as a multiple (0 = only at rest, from food or potions). */
  healthRegen: number;
  /** Fall damage, as a multiple. */
  fallDamage: number;
  /** Timed challenges and the perfect-draw window, as a multiple of their time. */
  timing: number;
  /** How forgiving guards are when they half-see you, as a multiple. */
  stealth: number;
  /** Floating hints and button prompts over things you can use. null = the player's own setting. */
  prompts: boolean | null;
}

export const RULES: Record<Ruleset, Rules> = {
  story: { minimap: true, compassMarkers: true, damageNumbers: null, reticle: 'aiming', aimAssist: 0.8, damageTaken: 0.6, healthRegen: 1.6, fallDamage: 0.5, timing: 1.4, stealth: 1.4, prompts: true },
  classic: { minimap: true, compassMarkers: true, damageNumbers: null, reticle: 'aiming', aimAssist: null, damageTaken: 1, healthRegen: 1, fallDamage: 1, timing: 1, stealth: 1, prompts: null },
  immersive: { minimap: false, compassMarkers: false, damageNumbers: false, reticle: 'drawn', aimAssist: 0, damageTaken: 1.35, healthRegen: 0, fallDamage: 1.5, timing: 1, stealth: 0.85, prompts: false },
};

export function isRuleset(v: unknown): v is Ruleset {
  return typeof v === 'string' && (RULESETS as readonly string[]).includes(v);
}

/** The value the game uses: the ruleset's, or the player's own setting where the ruleset leaves it to them. */
export function ruleOr<T>(rule: T | null, own: T): T {
  return rule === null ? own : rule;
}

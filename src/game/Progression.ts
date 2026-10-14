import { HERO_IDS, canPrestige, canRank, levelForXp, parseHeroProgress, skillEffects, xpForLevel, MAX_LEVEL, type HeroProgress, type SkillEffects } from '../../shared/skills';

const KEY = 'helarrow.heroes.v1';

/**
 * Hero levels and skill ranks (README §5.7). Kept per hero in a profile that
 * spans every mode and save slot, so co-op and Endless Siege count too.
 */
export class Progression {
  private readonly heroes: Record<string, HeroProgress> = {};

  constructor() {
    let raw: Record<string, unknown> = {};
    try {
      raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
    } catch {
      raw = {};
    }
    for (const id of HERO_IDS) this.heroes[id] = parseHeroProgress(raw[id]);
  }

  get(hero: string): HeroProgress {
    return (this.heroes[hero] ??= { xp: 0, ranks: {} });
  }

  level(hero: string): number {
    return levelForXp(this.get(hero).xp);
  }

  /** 0..1 progress toward the next level. */
  levelFraction(hero: string): number {
    const p = this.get(hero);
    const l = levelForXp(p.xp);
    if (l >= MAX_LEVEL) return 1;
    const a = xpForLevel(l), b = xpForLevel(l + 1);
    return (p.xp - a) / (b - a);
  }

  effects(hero: string): SkillEffects {
    return skillEffects(hero, this.get(hero));
  }

  /** Add XP; returns the number of levels gained. */
  addXp(hero: string, amount: number): number {
    if (amount <= 0) return 0;
    const p = this.get(hero);
    const before = levelForXp(p.xp);
    p.xp = Math.min(xpForLevel(MAX_LEVEL), p.xp + Math.round(amount));
    const gained = levelForXp(p.xp) - before;
    this.saveSoon();
    return gained;
  }

  rank(hero: string, id: string): string | null {
    const p = this.get(hero);
    const why = canRank(hero, p, id);
    if (why) return why;
    p.ranks[id] = (p.ranks[id] ?? 0) + 1;
    this.save();
    return null;
  }

  /** Go back to level 1 for a prestige star (README §5.7, F20). */
  prestige(hero: string): boolean {
    const p = this.get(hero);
    if (!canPrestige(p)) return false;
    p.prestige = (p.prestige ?? 0) + 1;
    p.xp = 0;
    p.ranks = {};
    this.save();
    return true;
  }

  stars(hero: string): number {
    return this.get(hero).prestige ?? 0;
  }

  respec(hero: string): void {
    this.get(hero).ranks = {};
    this.save();
  }

  private timer = 0;
  private saveSoon(): void {
    if (this.timer) return;
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      this.save();
    }, 1500);
  }

  save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.heroes));
    } catch {
      // Storage unavailable: progress lasts for this session only.
    }
  }
}

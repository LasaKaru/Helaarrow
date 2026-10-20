import { PASS_CHALLENGE, PASS_TIERS, PASS_XP, passEndsIn, passSeason, passTheme, tierFor, tierReward, type Cosmetic } from '../../shared/seasonpass';

const KEY = 'helarrow.seasonPass.v1';

interface PassSave {
  season: number;
  xp: number;
  /** Every cosmetic ever unlocked (kept across seasons). */
  owned: Cosmetic[];
  title: string | null;
}

/**
 * The cosmetic seasonal pass (F43): season XP from play, a tier every
 * 1,200, and the tier's cosmetic unlocked and kept for good.
 */
export class SeasonPass {
  private s: PassSave = { season: -1, xp: 0, owned: [], title: null };
  onUnlock: (c: Cosmetic, tier: number) => void = () => undefined;

  constructor(private readonly clock: () => number = Date.now) {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as PassSave | null;
      if (raw && typeof raw.xp === 'number' && Array.isArray(raw.owned)) this.s = { season: raw.season, xp: raw.xp, owned: raw.owned.filter((c) => c && typeof c.id === 'string'), title: typeof raw.title === 'string' ? raw.title : null };
    } catch {
      /* fresh */
    }
    this.rollover();
  }

  /** A new season starts the track over (cosmetics stay). */
  private rollover(): void {
    const now = passSeason(this.clock());
    if (this.s.season !== now) {
      this.s.season = now;
      this.s.xp = 0;
      this.save();
    }
  }

  get season(): number {
    this.rollover();
    return this.s.season;
  }

  get xp(): number {
    return this.s.xp;
  }

  get tier(): number {
    return tierFor(this.s.xp);
  }

  get owned(): readonly Cosmetic[] {
    return this.s.owned;
  }

  get title(): string | null {
    return this.s.title;
  }

  themeName(): string {
    return passTheme(this.season).name;
  }

  endsInDays(): number {
    return Math.ceil(passEndsIn(this.clock()) / 86_400_000);
  }

  /** Season XP earned; unlocks any tiers it crosses. */
  add(xp: number): void {
    if (xp <= 0) return;
    this.rollover();
    const before = this.tier;
    this.s.xp = Math.min(PASS_TIERS * PASS_XP, this.s.xp + Math.round(xp));
    for (let t = before + 1; t <= this.tier; t++) {
      const c = tierReward(this.s.season, t);
      if (!this.s.owned.some((o) => o.id === c.id)) this.s.owned.push(c);
      this.onUnlock(c, t);
    }
    this.save();
  }

  challenge(weekly: boolean): void {
    this.add(weekly ? PASS_CHALLENGE.weekly : PASS_CHALLENGE.daily);
  }

  wearTitle(title: string | null): void {
    this.s.title = title && this.s.owned.some((c) => c.kind === 'title' && c.value === title) ? title : null;
    this.save();
  }

  /** The next few tiers of this season, for the track. */
  track(): { tier: number; reward: Cosmetic; unlocked: boolean }[] {
    const s = this.season;
    return Array.from({ length: PASS_TIERS }, (_, i) => ({ tier: i + 1, reward: tierReward(s, i + 1), unlocked: this.tier >= i + 1 }));
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.s));
    } catch {
      /* private */
    }
  }
}

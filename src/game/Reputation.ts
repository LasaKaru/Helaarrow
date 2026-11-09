import { REP_GAIN, REP_LANDS, REP_MAX, REP_TIERS, parseRep, repTier, type RepDeed, type RepTier } from '../../shared/reputation';
import { ZONES } from '../../shared/zones';
import type { ZoneId } from '../../shared/terrain';

export interface RepHost {
  zone(): ZoneId;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  /** Hero standing in a land: a gift from its people. */
  gift(zone: ZoneId): void;
}

const KEY = 'helarrow.reputation.v1';

/**
 * Regional reputation (F40): points per zone, raised by deeds done there,
 * with tier-ups announced and merchant prices following the tier.
 */
export class Reputation {
  private points: number[] = new Array<number>(REP_LANDS).fill(0);

  constructor(private readonly host: RepHost) {
    try {
      this.points = parseRep(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      /* fresh */
    }
  }

  of(zone: ZoneId): number {
    return this.points[zone] ?? 0;
  }

  tier(zone: ZoneId = this.host.zone()): RepTier {
    return repTier(this.of(zone));
  }

  /** A deed in the current zone. */
  earn(deed: RepDeed, times = 1): void {
    const z = this.host.zone();
    const before = this.tier(z);
    this.points[z] = Math.min(REP_MAX, this.of(z) + REP_GAIN[deed] * times);
    const after = this.tier(z);
    try {
      localStorage.setItem(KEY, JSON.stringify(this.points));
    } catch {
      /* private */
    }
    if (after !== before) {
      const off = Math.round((1 - after.buy) * 100);
      this.host.banner(`${ZONES[z].name.toUpperCase()} · ${after.name.toUpperCase()}`, `Its people think more of you now — merchants here give ${off}% off and pay ${Math.round((after.sell - 1) * 100)}% more`);
      if (after.name === 'Hero') this.host.gift(z);
    }
  }

  /** Every zone's standing (for the journal panel). */
  all(): { zone: ZoneId; name: string; points: number; tier: string }[] {
    return (Object.keys(ZONES).map(Number) as ZoneId[]).map((z) => ({ zone: z, name: ZONES[z].name, points: this.of(z), tier: repTier(this.of(z)).name }));
  }

  static tiers(): readonly RepTier[] {
    return REP_TIERS;
  }
}

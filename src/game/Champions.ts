import * as THREE from 'three';
import type { ZoneId } from '../../shared/terrain';
import { EnemyKind } from '../../shared/rules';
import { championIn, type ChampionDef } from '../../shared/champions';
import { weekIndex } from '../../shared/challenges';
import type { Yaksha } from '../ai/Yaksha';
import type { MapMarker } from '../ui/MapView';

export interface ChampionHost {
  readonly authority: boolean;
  playerPos(): THREE.Vector3;
  spawn(kind: EnemyKind, x: number, z: number, mask?: number): Yaksha;
  despawn(e: Yaksha): void;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  reward(shards: number, item: string): void;
  discover(id: string): void;
  /** The champion squares up as you close in (J5). */
  intro?(def: ChampionDef, e: Yaksha): void;
  /** Its bounty was claimed (J5). */
  claimed?(def: ChampionDef): void;
}

const KEY = 'helarrow.champions.v1';

/**
 * Bounty champions (F18). A zone's champion appears when you come near its
 * lair, wears its mask (trait) and either calls minions or heals between
 * blows; banish it for a trophy. It returns the following week.
 */
export class Champions {
  private def: ChampionDef | null = null;
  private e: Yaksha | null = null;
  private beaten: Record<string, number> = {};
  private announced = false;
  /** The hero has met this appearance of the champion (its entrance played). */
  private met = false;
  private summonT = 10;
  private lastHp = 0;
  private quietT = 0;

  constructor(private readonly host: ChampionHost, private readonly clock: () => number = Date.now) {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
      for (const [k, v] of Object.entries(raw)) if (typeof v === 'number') this.beaten[k] = v;
    } catch {
      this.beaten = {};
    }
  }

  /** Beaten this week already? */
  beatenNow(id: string): boolean {
    return this.beaten[id] === weekIndex(this.clock());
  }

  load(zone: ZoneId): void {
    this.clear();
    this.def = championIn(zone);
    this.announced = false;
  }

  private clear(): void {
    if (this.e?.alive) this.host.despawn(this.e);
    this.e = null;
  }

  update(dt: number): void {
    const d = this.def;
    if (!d || !this.host.authority || this.beatenNow(d.id)) return;
    const p = this.host.playerPos();
    const dist = Math.hypot(p.x - d.home[0], p.z - d.home[1]);
    if (!this.e || !this.e.alive) {
      if (this.e && !this.e.alive) return;
      if (dist > 140) return;
      const e = this.host.spawn(EnemyKind.Brute, d.home[0], d.home[1], d.mask);
      e.maxHp *= d.hp;
      e.hp = e.maxHp;
      this.e = e;
      this.met = false;
      this.lastHp = e.hp;
      this.summonT = 5;
      if (!this.announced) {
        this.announced = true;
        this.host.banner(`WANTED: ${d.name.toUpperCase()}`, `${d.title} · ${d.reward.shards} ◆ bounty`);
        this.host.toast(d.lore);
      }
      return;
    }
    const e = this.e;
    if (dist > 280) {
      this.clear();
      return;
    }
    // Close enough to meet it: its entrance (once per appearance).
    if (!this.met && e.pos.distanceTo(p) < 40) {
      this.met = true;
      this.host.intro?.(d, e);
    }
    if (d.extra === 'summoner') {
      this.summonT -= dt;
      if (this.summonT <= 0 && e.pos.distanceTo(p) < 60) {
        this.summonT = 15;
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * Math.PI * 2;
          this.host.spawn(EnemyKind.Grunt, e.pos.x + Math.cos(a) * 6, e.pos.z + Math.sin(a) * 6);
        }
        this.host.toast(`${d.name} calls for help!`);
      }
    } else {
      // Heals once it has gone a few seconds without being hit.
      if (e.hp < this.lastHp - 0.01) this.quietT = 0;
      else this.quietT += dt;
      if (this.quietT > 4 && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.02 * dt);
      this.lastHp = e.hp;
    }
  }

  /** An enemy died: was it the champion? */
  onDeath(id: number): void {
    const d = this.def;
    if (!d || !this.e || id !== this.e.id) return;
    this.beaten[d.id] = weekIndex(this.clock());
    try { localStorage.setItem(KEY, JSON.stringify(this.beaten)); } catch { /* private */ }
    this.host.reward(d.reward.shards, d.reward.item);
    this.host.banner('BOUNTY CLAIMED', `${d.name}, ${d.title} · +${d.reward.shards} ◆`);
    this.host.discover(`champion-${d.id}`);
    this.host.claimed?.(d);
    this.e = null;
  }

  /** The champion's boss bar while you are close. */
  bossBar(p: THREE.Vector3): { name: string; hp: number } | null {
    const e = this.e;
    if (!e?.alive || !this.def || e.pos.distanceTo(p) > 70) return null;
    return { name: this.def.name.toUpperCase(), hp: e.hp01 };
  }

  mapMarkers(): MapMarker[] {
    const d = this.def;
    if (!d || this.beatenNow(d.id)) return [];
    const at = this.e?.alive ? [this.e.pos.x, this.e.pos.z] : d.home;
    return [{ kind: 'target', x: at[0], z: at[1], label: `Wanted: ${d.name}` }];
  }
}

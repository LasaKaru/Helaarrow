import * as THREE from 'three';
import { EnemyKind } from '../../shared/rules';
import { TERRITORY, heldShare, marchOf, patrolSize, priceMul, territoryOf, threatFor } from '../../shared/territory';
import { campsFor, type CampDef } from '../../shared/outposts';
import type { ZoneId } from '../../shared/terrain';
import { ROUTINE } from '../../shared/civilians';

export interface TerritoryHost {
  readonly authority: boolean;
  /** Solo / host campaign, out of the tutorial, not mid-siege. */
  active(): boolean;
  playerPos(): THREE.Vector3;
  day(): number;
  /** Seconds until the next in-game dawn. */
  untilDawn(): number;
  blocked(x: number, z: number): boolean;
  /** Freed camps in this land, and making one fall. */
  cleared(): string[];
  lose(id: string): boolean;
  /** Ascension (G16): warband pace and whether every march strikes. */
  ascension(): { warbandEvery: number; marchAlways: boolean };
  spawn(kind: EnemyKind, x: number, z: number, masked: boolean): number | null;
  alive(id: number): boolean;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  reward(shards: number, xp: number): void;
}

/**
 * Yaksha territory control (G14). Tracks which camp's land you stand in,
 * announces crossings, sends warbands at you while you linger in Yaksha
 * land, and runs the counterattack on a freed camp every few days: get
 * there and beat two waves before the next march, or the camp falls and
 * its land is Yaksha land again.
 */
export class Territory {
  private zone: ZoneId | null = null;
  private here: string | null | undefined = undefined;
  private patrolT = 0;
  private patrol = new Set<number>();
  private march = -1;
  /** This march's counterattack: the camp, whether you have beaten it, and its war party. */
  private threat: { camp: CampDef; march: number; state: 'marching' | 'fighting' | 'held'; wave: number; ids: Set<number> } | null = null;

  constructor(private readonly host: TerritoryHost) {}

  load(zone: ZoneId): void {
    this.zone = zone;
    this.here = undefined;
    this.patrol.clear();
    this.patrolT = TERRITORY.patrolEvery * 0.5;
    this.march = -1;
    this.threat = null;
  }

  /** Where you are: the camp whose land it is and whether the Yakshas hold it (null in the city's peace). */
  current(): { camp: CampDef; held: boolean } | null {
    if (this.zone === null) return null;
    const p = this.host.playerPos();
    const c = territoryOf(this.zone, p.x, p.z);
    return c ? { camp: c, held: !this.host.cleared().includes(c.id) } : null;
  }

  /** Market price multiplier where you stand. */
  priceMul(): number {
    return this.host.active() ? priceMul(this.current()) : 1;
  }

  objective(): string | null {
    const t = this.threat;
    if (!t || t.state === 'held' || !this.host.active()) return null;
    const p = this.host.playerPos();
    const d = Math.round(Math.hypot(p.x - t.camp.x, p.z - t.camp.z));
    return t.state === 'fighting'
      ? `⚔ Hold ${t.camp.name} · wave ${t.wave + 1}/${TERRITORY.warParty.length} · ${t.ids.size} Yakshas left`
      : `⚔ The Yakshas march on ${t.camp.name} · ${d} m · ${Math.ceil(this.timeLeft() / 60)} min to defend it`;
  }

  update(dt: number): void {
    if (this.zone === null || !this.host.active()) return;
    const cleared = this.host.cleared();
    // A new march: settle the last counterattack, then see where they strike now.
    const march = marchOf(this.host.day());
    if (march !== this.march) {
      const t = this.threat;
      if (t && t.state !== 'held' && this.march >= 0 && this.host.authority) {
        if (this.host.lose(t.camp.id)) this.host.banner('CAMP LOST', `${t.camp.name} fell to the Yakshas while no one stood against them`);
      }
      this.threat = null;
      // Only march on a camp you are around to hear about (not the first frame after loading a save).
      const camp = this.march >= 0 ? threatFor(this.zone, march, this.host.cleared(), this.host.ascension().marchAlways) : null;
      this.march = march;
      if (camp && this.host.authority) {
        this.threat = { camp, march, state: 'marching', wave: 0, ids: new Set() };
        this.host.banner('COUNTERATTACK', `The Yakshas march on ${camp.name} — defend it within ${Math.ceil(this.timeLeft() / 60)} minutes`);
      }
    }
    this.updateThreat();
    // Crossing into another camp's land.
    const cur = this.current();
    const key = cur ? `${cur.camp.id}:${cur.held ? 1 : 0}` : null;
    if (key !== this.here) {
      if (this.here !== undefined) {
        if (!cur) this.host.toast('🏯 Under the city’s protection');
        else if (cur.held) this.host.toast(`⚔ Yaksha land — the ${cur.camp.name} warband rules here`);
        else this.host.toast(`🏳 Free land — you freed ${cur.camp.name}`);
      }
      this.here = key;
    }
    // Warbands roam Yaksha land.
    for (const id of [...this.patrol]) if (!this.host.alive(id)) this.patrol.delete(id);
    if (cur?.held && this.host.authority && this.patrol.size === 0) {
      this.patrolT -= dt;
      if (this.patrolT <= 0) {
        this.patrolT = TERRITORY.patrolEvery * this.host.ascension().warbandEvery;
        this.sendWarband(campsFor(this.zone).length - cleared.length);
      }
    } else if (!cur?.held) this.patrolT = Math.max(this.patrolT, TERRITORY.patrolEvery * 0.5);
  }

  private sendWarband(held: number): void {
    const p = this.host.playerPos();
    const [g, t] = patrolSize(held);
    // Rise out of sight, at one spot, and come looking.
    for (let k = 0; k < 10; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = TERRITORY.patrolRing[0] + Math.random() * (TERRITORY.patrolRing[1] - TERRITORY.patrolRing[0]);
      const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if (this.host.blocked(x, z)) continue;
      for (let i = 0; i < g + t; i++) {
        const id = this.host.spawn(i < g ? EnemyKind.Grunt : EnemyKind.Thrower, x + (i % 3) * 1.6, z + Math.floor(i / 3) * 1.6, false);
        if (id !== null) this.patrol.add(id);
      }
      this.host.toast('⚔ A Yaksha warband is out hunting');
      return;
    }
  }

  private updateThreat(): void {
    const t = this.threat;
    if (!t || t.state === 'held' || !this.host.authority) return;
    const p = this.host.playerPos();
    const d = Math.hypot(p.x - t.camp.x, p.z - t.camp.z);
    if (t.state === 'marching') {
      if (d < TERRITORY.defendRadius) {
        t.state = 'fighting';
        this.raiseWave(t);
      }
      return;
    }
    for (const id of [...t.ids]) if (!this.host.alive(id)) t.ids.delete(id);
    if (t.ids.size > 0) return;
    t.wave++;
    if (t.wave < TERRITORY.warParty.length) {
      this.raiseWave(t);
      return;
    }
    t.state = 'held';
    this.host.banner('CAMP HELD', `${t.camp.name} stands · the Yakshas fall back`);
    this.host.reward(TERRITORY.holdReward, 120);
  }

  private raiseWave(t: NonNullable<Territory['threat']>): void {
    const [g, th, b, m] = TERRITORY.warParty[t.wave];
    const kinds: [EnemyKind, boolean][] = [];
    for (let i = 0; i < g; i++) kinds.push([EnemyKind.Grunt, false]);
    for (let i = 0; i < th; i++) kinds.push([EnemyKind.Thrower, false]);
    for (let i = 0; i < b; i++) kinds.push([EnemyKind.Brute, false]);
    for (let i = 0; i < m; i++) kinds.push([EnemyKind.Grunt, true]);
    // They come over the stockade from the side facing the nearest Yaksha camp (or from outside the ring).
    const held = campsFor(this.zone!).filter((c) => !this.host.cleared().includes(c.id));
    const from = held.length
      ? held.reduce((a, c) => (Math.hypot(c.x - t.camp.x, c.z - t.camp.z) < Math.hypot(a.x - t.camp.x, a.z - t.camp.z) ? c : a))
      : { x: t.camp.x * 2, z: t.camp.z * 2 };
    const base = Math.atan2(from.z - t.camp.z, from.x - t.camp.x);
    kinds.forEach(([k, masked], i) => {
      const a = base + (i / kinds.length - 0.5) * 1.4;
      const r = 24 + (i % 3) * 3;
      const id = this.host.spawn(k, t.camp.x + Math.cos(a) * r, t.camp.z + Math.sin(a) * r, masked);
      if (id !== null) t.ids.add(id);
    });
    this.host.toast(t.wave === 0 ? `⚔ ${t.camp.name}: here they come!` : '⚔ A second wave!');
  }

  /** Seconds until the next march (when an undefended camp falls). */
  private timeLeft(): number {
    const day = this.host.day();
    const daysLeft = TERRITORY.marchDays - 1 - (day % TERRITORY.marchDays);
    return daysLeft * ROUTINE.daySeconds + this.host.untilDawn();
  }

  /** Share of this land the Yakshas still hold (map legend). */
  heldShare(): number {
    return this.zone === null ? 0 : heldShare(this.zone, this.host.cleared());
  }

  /** The camp under attack today, for the map. */
  threatened(): CampDef | null {
    return this.threat && this.threat.state !== 'held' ? this.threat.camp : null;
  }
}

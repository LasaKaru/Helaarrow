import * as THREE from 'three';
import { RepeatLog, repeatPay } from '../../shared/balance';
import { disposeTree } from '../render/dispose';
import { AFFIXES, FEATURED, RAID, addThresholds, featuredRaid, gongAt, raidHp, raidName, raidSchedule, raidWave, sigilsFor, type AffixId } from '../../shared/bossraid';
import { ZONES } from '../../shared/zones';
import { weekIndex } from '../../shared/challenges';
import { EnemyKind } from '../../shared/rules';
import type { ZoneId } from '../../shared/terrain';
import type { GameEvent } from '../../shared/protocol';
import type { Yaksha } from '../ai/Yaksha';

export interface RaidHost {
  readonly authority: boolean;
  /** Campaign or co-op play where raids are allowed. */
  allowed(): boolean;
  /** Players in the party (1 solo). */
  players(): number;
  zone(): ZoneId;
  playerPos(): THREE.Vector3;
  groundAt(x: number, z: number): number;
  freeSpot(x: number, z: number): [number, number];
  spawnWarden(x: number, z: number, zone: ZoneId): Yaksha;
  spawn(kind: EnemyKind, x: number, z: number, masked: boolean): Yaksha;
  enemy(id: number): Yaksha | null;
  despawn(e: Yaksha): void;
  send(e: GameEvent): void;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  reward(shards: number, item?: string): void;
  /** Extra items (featured raid sigils). */
  give(id: string, n: number): void;
  clock(): number;
  horn(): void;
}

const KEY = 'helarrow.bossRaids.v1';

interface Run {
  bossId: number;
  t: number;
  /** Next add threshold index. */
  wave: number;
  adds: Yaksha[];
  at: THREE.Vector3;
  /** This week's affixes when this is the featured raid (G18), else none. */
  affixes: AffixId[];
  thresholds: number[];
  enraged: boolean;
  /** Warded: the shield its adds give it is up. */
  warded: boolean;
}

/**
 * Co-op boss raids (F41). The authority runs the fight: strike the gong (a
 * teammate's strike asks the host), the Ascendant Warden appears scaled to
 * the party, calls adds at set health, and must fall before the timer.
 * Start and end go out as events, and every player rewards themselves.
 */
export class BossRaid {
  readonly group = new THREE.Group();
  private run: Run | null = null;
  /** Week of the last clear per zone (weekly bonus). */
  private cleared: Record<number, number> = {};
  private shownSchedule = false;

  constructor(private readonly host: RaidHost) {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
      for (const [k, v] of Object.entries(raw)) if (typeof v === 'number') this.cleared[Number(k)] = v;
    } catch {
      /* fresh */
    }
  }

  get active(): boolean {
    return this.run !== null;
  }

  private readonly repeats = new RepeatLog();

  load(zone: ZoneId): void {
    this.run = null;
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      disposeTree(o);
    }
    const [x, z] = gongAt(zone);
    const y = this.host.groundAt(x, z);
    const wood = new THREE.MeshToonMaterial({ color: 0x4a2e1e });
    const frame = new THREE.Group();
    frame.position.set(x, y, z);
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.6, 0.2), wood);
      post.position.set(s * 1.1, 1.3, 0);
      frame.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 0.24), wood);
    beam.position.y = 2.6;
    const gong = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.08, 24), new THREE.MeshToonMaterial({ color: 0xc8902a }));
    gong.rotation.x = Math.PI / 2;
    gong.position.y = 1.55;
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.1, 16), new THREE.MeshToonMaterial({ color: 0x8a5a1a }));
    boss.rotation.x = Math.PI / 2;
    boss.position.set(0, 1.55, 0.06);
    frame.add(beam, gong, boss);
    this.group.add(frame);
  }

  /** E at the gong: start a raid (or ask the host to). */
  interact(pressed: boolean, key: string): string | null {
    if (this.run || !this.host.allowed()) return null;
    const [x, z] = gongAt(this.host.zone());
    const p = this.host.playerPos();
    if (Math.hypot(p.x - x, p.z - z) > 2.6) return null;
    if (pressed) {
      if (this.host.authority) this.start();
      else this.host.send({ k: 'bossraid', s: 'ask' });
      return null;
    }
    const bonus = this.cleared[this.host.zone()] === weekIndex(this.host.clock()) ? '' : ` · first clear this week: +${RAID.weeklyBonus} ◆`;
    if (!this.shownSchedule) {
      this.shownSchedule = true;
      this.host.toast(`🔱 Raid rotation · ${this.scheduleText()}`);
    }
    const f = this.featured();
    if (f.zone === this.host.zone()) {
      const ax = f.affixes.map((id) => AFFIXES.find((a) => a.id === id)!).map((a) => `${a.icon} ${a.name}`).join(' + ');
      return `<b>[${key}]</b> Strike the gong: this week’s featured raid, ${raidName(this.host.zone())} · ${ax} · rewards ×${FEATURED.rewardMul} and an Ascendant’s Sigil${bonus}`;
    }
    return `<b>[${key}]</b> Strike the gong: raid ${raidName(this.host.zone())} (${this.host.players()} archer${this.host.players() === 1 ? '' : 's'})${bonus}`;
  }

  /** This week's featured raid. */
  featured(): ReturnType<typeof featuredRaid> {
    return featuredRaid(weekIndex(this.host.clock()));
  }

  /** The next three weeks of the rotation, for the gong. */
  scheduleText(): string {
    return raidSchedule(weekIndex(this.host.clock()), 3)
      .map((f, i) => `${i === 0 ? 'this week' : i === 1 ? 'next week' : 'then'}: ${raidName(f.zone)} in ${ZONES[f.zone].name} (${f.affixes.map((id) => AFFIXES.find((a) => a.id === id)!.name).join(' + ')})`)
      .join(' · ');
  }

  private affixesHere(): AffixId[] {
    const f = this.featured();
    return f.zone === this.host.zone() ? f.affixes : [];
  }

  /** Authority: begin the raid. */
  start(): void {
    if (this.run || !this.host.authority) return;
    const zone = this.host.zone();
    const [gx, gz] = gongAt(zone);
    const [x, z] = this.host.freeSpot(gx, gz + RAID.arena);
    const boss = this.host.spawnWarden(x, z, zone);
    boss.maxHp *= raidHp(this.host.players());
    boss.hp = boss.maxHp;
    const affixes = this.affixesHere();
    this.run = { bossId: boss.id, t: RAID.time, wave: 0, adds: [], at: new THREE.Vector3(x, this.host.groundAt(x, z), z), affixes, thresholds: addThresholds(affixes), enraged: false, warded: false };
    this.host.send({ k: 'bossraid', s: 'start', e: boss.id });
    this.announceStart();
  }

  private announceStart(): void {
    this.host.horn();
    const ax = this.run?.affixes ?? [];
    this.host.banner(`RAID · ${raidName(this.host.zone()).toUpperCase()}`, ax.length
      ? `Featured this week · ${ax.map((id) => { const a = AFFIXES.find((d) => d.id === id)!; return `${a.icon} ${a.name}: ${a.text}`; }).join(' · ')}`
      : `Fell it within ${RAID.time / 60} minutes — it calls its Yakshas at 75%, 50% and 25%`);
  }

  /** Network: another peer's raid event. */
  remote(e: Extract<GameEvent, { k: 'bossraid' }>): void {
    if (e.s === 'ask') {
      if (this.host.authority) this.start();
    } else if (e.s === 'start' && !this.host.authority && e.e !== undefined) {
      const affixes = this.affixesHere();
      this.run = { bossId: e.e, t: RAID.time, wave: 0, adds: [], at: this.host.playerPos().clone(), affixes, thresholds: addThresholds(affixes), enraged: false, warded: false };
      this.announceStart();
    } else if (e.s === 'end' && !this.host.authority && this.run) {
      this.finish(e.won === true);
    }
  }

  update(dt: number): void {
    const r = this.run;
    if (!r) return;
    r.t -= dt;
    if (!this.host.authority) return;
    const boss = this.host.enemy(r.bossId);
    if (!boss || !boss.alive) return this.end(true);
    if (r.t <= 0) return this.end(false);
    // Featured affixes (G18).
    const has = (id: AffixId): boolean => r.affixes.includes(id);
    if (has('regrowth')) boss.hp = Math.min(boss.maxHp, boss.hp + boss.maxHp * 0.004 * dt);
    if (has('enraged') && !r.enraged && boss.hp01 < 0.3) {
      r.enraged = true;
      boss.speedMul *= 1.35;
      this.host.toast(`💢 ${raidName(this.host.zone())} is enraged!`);
    }
    if (has('warded')) {
      // Raise or drop the ward only when its adds appear or all fall, so the Warden's own phase shields still work.
      const up = r.adds.some((a) => a.alive);
      if (up !== r.warded) {
        r.warded = up;
        boss.invuln = up;
        if (!up) this.host.toast('🛡 The ward breaks!');
      }
    }
    // Adds at each threshold.
    if (r.wave < r.thresholds.length && boss.hp01 <= r.thresholds[r.wave]) {
      const [g0, t, b] = raidWave(this.host.players(), Math.min(r.wave, RAID.adds.length - 1));
      const g = g0 + (has('thralls') ? 2 : 0);
      const ring = (n: number, kind: EnemyKind, masked: boolean): void => {
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const [sx, sz] = this.host.freeSpot(boss.pos.x + Math.cos(a) * 12, boss.pos.z + Math.sin(a) * 12);
          const add = this.host.spawn(kind, sx, sz, masked || has('masked'));
          if (has('swift')) add.speedMul *= 1.25;
          r.adds.push(add);
        }
      };
      ring(g, EnemyKind.Grunt, false);
      ring(t, EnemyKind.Thrower, false);
      ring(b, EnemyKind.Brute, true);
      r.wave++;
      this.host.toast(`${raidName(this.host.zone())} calls its Yakshas! (${Math.round(r.thresholds[r.wave - 1] * 100)}%)${has('warded') ? ' · it is warded while they live' : ''}`);
    }
  }

  private end(won: boolean): void {
    const r = this.run!;
    this.host.send({ k: 'bossraid', s: 'end', won });
    if (!won) {
      const boss = this.host.enemy(r.bossId);
      if (boss?.alive) this.host.despawn(boss);
    }
    for (const a of r.adds) if (a.alive) this.host.despawn(a);
    this.finish(won);
  }

  private finish(won: boolean): void {
    const featured = (this.run?.affixes.length ?? 0) > 0;
    this.run = null;
    const zone = this.host.zone();
    if (!won) {
      this.host.banner('THE RAID FAILS', `${raidName(zone)} sinks back into the ink. Strike the gong to try again`);
      return;
    }
    const week = weekIndex(this.host.clock());
    const first = this.cleared[zone] !== week;
    this.cleared[zone] = week;
    try {
      localStorage.setItem(KEY, JSON.stringify(this.cleared));
    } catch {
      /* private */
    }
    // The base pay decays with repeats the same day; the week's first clear keeps its bonus (G26).
    const before = this.repeats.clear(String(zone), Date.now());
    const shards = Math.round((repeatPay(RAID.reward.shards, before) + (first ? RAID.weeklyBonus : 0)) * (featured ? FEATURED.rewardMul : 1));
    this.host.reward(shards, RAID.reward.item);
    // Sigils come with the first featured clear of each day, so the Ascendant's Longbow takes a few days (G26).
    const sigils = featured && before === 0 ? sigilsFor(first) : 0;
    if (sigils) this.host.give(FEATURED.sigil, sigils);
    this.host.banner('RAID CLEARED', `${raidName(zone)} falls · +${shards} ◆${sigils ? ` · ${sigils}× 🔱 Ascendant’s Sigil` : ''}${first ? ' (first clear this week)' : ''}`);
  }

  bossName(): string | null {
    return this.run ? raidName(this.host.zone()).toUpperCase() : null;
  }

  objective(): string | null {
    const r = this.run;
    if (!r) return null;
    const m = Math.floor(Math.max(0, r.t) / 60), s = Math.floor(Math.max(0, r.t) % 60);
    const ax = r.affixes.map((id) => AFFIXES.find((a) => a.id === id)!.icon).join('');
    return `Raid · fell ${raidName(this.host.zone())}${ax ? ` ${ax}` : ''} · ${m}:${String(s).padStart(2, '0')}`;
  }
}

import * as THREE from 'three';
import { toon } from '../render/Materials';
import { EnemyKind } from '../../shared/rules';
import { DISASTER, DISASTERS, douse, downhill, inAvalanche, pickDisaster, spreadFire, type DisasterKind } from '../../shared/disasters';
import type { ZoneId } from '../../shared/terrain';
import type { WeatherKind } from '../../shared/weather';
import { disposeGeometries } from '../render/dispose';

export interface DisasterHost {
  /** Solo or host campaign, out in the world, nothing else going on. */
  active(): boolean;
  playerPos(): THREE.Vector3;
  playerYaw(): number;
  heightAt(x: number, z: number): number;
  /** Water, walls: where fire cannot catch. */
  blocked(x: number, z: number): boolean;
  hurt(dmg: number, from: THREE.Vector3): void;
  enemiesNear(p: THREE.Vector3, r: number): { id: number; pos: THREE.Vector3 }[];
  damageEnemy(id: number, dmg: number, dir: THREE.Vector3): void;
  spawn(kind: EnemyKind, x: number, z: number): number | null;
  alive(id: number): boolean;
  weather(kind: WeatherKind | null): void;
  wind(x: number, z: number): void;
  shake(amount: number): void;
  audio: { horn(): void; thud(): void };
  effects: { dust(p: THREE.Vector3, n: number, s: number): void };
  toast(text: string): void;
  banner(title: string, sub: string): void;
  reward(shards: number): void;
}

interface Fire { x: number; z: number; mesh: THREE.Group; phase: number }
interface Boulder { pos: THREE.Vector3; vel: THREE.Vector3; mesh: THREE.Mesh; life: number; hit: Set<number | 'p'> }

type Run =
  | { kind: 'wildfire'; t: number; fires: Fire[]; spreadT: number; burnT: number }
  | { kind: 'quake'; t: number; boulders: Boulder[]; boulderT: number; shakeT: number }
  | { kind: 'sandstorm'; t: number; wave: number; foes: Set<number>; dir: [number, number] }
  | { kind: 'avalanche'; t: number; at: THREE.Vector3; dir: [number, number]; travelled: number; caught: boolean; front: THREE.Group; buried: Set<number> };

/**
 * Natural disasters (G21). Every quarter hour or so of open-world play the
 * land picks one of its disasters: a wildfire you smother with Dream ink
 * (Crimson blasts spread it), a quake that rolls boulders down the slopes,
 * a sandstorm that hides raiders, or an avalanche you have to outrun.
 */
export class Disasters {
  readonly group = new THREE.Group();
  private zone: ZoneId | null = null;
  private run: Run | null = null;
  private next = DISASTER.first * 60;
  private readonly fireMat = new THREE.MeshBasicMaterial({ color: 0xf26a1e });
  private readonly flameMat = new THREE.MeshBasicMaterial({ color: 0xf2c22e });
  private readonly coneGeo = new THREE.ConeGeometry(0.7, 2.2, 7);
  private readonly rockGeo = new THREE.DodecahedronGeometry(1.2);

  constructor(private readonly host: DisasterHost) {}

  get active(): boolean {
    return this.run !== null;
  }

  load(zone: ZoneId): void {
    this.stop();
    this.zone = zone;
    this.next = DISASTER.first * 60;
  }

  objective(): string | null {
    const r = this.run;
    if (!r) return null;
    const d = DISASTERS[r.kind];
    const s = Math.max(0, Math.ceil(r.t));
    if (r.kind === 'wildfire') return `🔥 ${d.title} · ${r.fires.length} fire${r.fires.length === 1 ? '' : 's'} burning · ${s}s · Dream ink smothers them`;
    if (r.kind === 'sandstorm') return `🌪 ${d.title} · wave ${r.wave + 1}/${DISASTER.raiders.length} · ${r.foes.size} raiders`;
    if (r.kind === 'avalanche') return r.t > 0 && r.travelled === 0 ? `🏔 ${d.title} in ${s}s — get out of its path!` : `🏔 ${d.title} — keep clear!`;
    return `🌋 ${d.title} · ${s}s · stay off the slopes`;
  }

  /** Start one now (tests, and the scheduler). */
  start(kind: DisasterKind): void {
    if (this.run) this.stop();
    const p = this.host.playerPos();
    const d = DISASTERS[kind];
    this.host.banner(d.title.toUpperCase(), d.hook);
    this.host.audio.horn();
    if (kind === 'wildfire') {
      // A few fires catch 25–35 m ahead of you.
      const yaw = this.host.playerYaw();
      const cx = p.x + Math.sin(yaw) * 28, cz = p.z + Math.cos(yaw) * 28;
      const run: Extract<Run, { kind: 'wildfire' }> = { kind, t: d.time, fires: [], spreadT: DISASTER.spread, burnT: 0 };
      for (let i = 0; i < 4; i++) {
        const x = cx + (Math.random() - 0.5) * 8, z = cz + (Math.random() - 0.5) * 8;
        if (!this.host.blocked(x, z)) run.fires.push(this.makeFire(x, z));
      }
      if (!run.fires.length) run.fires.push(this.makeFire(cx, cz));
      this.run = run;
    } else if (kind === 'quake') {
      this.run = { kind, t: d.time, boulders: [], boulderT: 1, shakeT: 0 };
    } else if (kind === 'sandstorm') {
      const a = Math.random() * Math.PI * 2;
      const dir: [number, number] = [Math.cos(a), Math.sin(a)];
      this.host.weather('dust');
      this.host.wind(dir[0] * DISASTER.wind, dir[1] * DISASTER.wind);
      this.run = { kind, t: d.time, wave: 0, foes: new Set(), dir };
      this.raiders();
    } else {
      // The highest ground in a ring around you is where the snow breaks away.
      let best = p.clone(), bh = -Infinity;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const x = p.x + Math.cos(a) * 70, z = p.z + Math.sin(a) * 70;
        const h = this.host.heightAt(x, z);
        if (h > bh) {
          bh = h;
          best = new THREE.Vector3(x, h, z);
        }
      }
      const dx = p.x - best.x, dz = p.z - best.z, l = Math.hypot(dx, dz) || 1;
      const front = this.makeFront();
      front.position.copy(best);
      front.rotation.y = Math.atan2(dx / l, dz / l);
      this.group.add(front);
      this.run = { kind, t: DISASTER.warn, at: best, dir: [dx / l, dz / l], travelled: 0, caught: false, front, buried: new Set() };
    }
  }

  /** An arrow landed (fires: Dream smothers, Crimson spreads). */
  onImpact(pos: THREE.Vector3, ink: number): void {
    const r = this.run;
    if (!r || r.kind !== 'wildfire') return;
    if (ink === 3) {
      const keep = douse(r.fires.map((f) => [f.x, f.z] as [number, number]), pos.x, pos.z);
      const out = r.fires.filter((f) => !keep.some(([x, z]) => x === f.x && z === f.z));
      for (const f of out) this.group.remove(f.mesh);
      r.fires = r.fires.filter((f) => !out.includes(f));
      if (out.length) this.host.toast(`🌸 ${out.length} fire${out.length === 1 ? '' : 's'} smothered`);
      if (!r.fires.length) this.finish(true, 'The last flame dies out');
    } else if (ink === 1) {
      const near = r.fires.find((f) => Math.hypot(f.x - pos.x, f.z - pos.z) < 8);
      if (near && r.fires.length < DISASTER.maxFires) {
        const a = Math.random() * Math.PI * 2;
        r.fires.push(this.makeFire(pos.x + Math.cos(a) * 3, pos.z + Math.sin(a) * 3));
        this.host.toast('The blast spreads the fire!');
      }
    }
  }

  update(dt: number): void {
    if (this.zone === null) return;
    const r = this.run;
    if (!r) {
      if (!this.host.active()) return;
      this.next -= dt;
      if (this.next <= 0) {
        this.next = (DISASTER.every[0] + Math.random() * (DISASTER.every[1] - DISASTER.every[0])) * 60;
        const kind = pickDisaster(this.zone, Math.random());
        if (kind) this.start(kind);
      }
      return;
    }
    r.t -= dt;
    const p = this.host.playerPos();
    switch (r.kind) {
      case 'wildfire': {
        for (const f of r.fires) {
          f.phase += dt;
          f.mesh.scale.y = 1 + Math.sin(f.phase * 9) * 0.18;
        }
        r.spreadT -= dt;
        if (r.spreadT <= 0) {
          r.spreadT = DISASTER.spread;
          const next = spreadFire(r.fires.map((f) => [f.x, f.z] as [number, number]), Math.random, (x, z) => this.host.blocked(x, z));
          for (const [x, z] of next.slice(r.fires.length)) r.fires.push(this.makeFire(x, z));
        }
        // Standing in the flames burns.
        r.burnT -= dt;
        if (r.burnT <= 0 && r.fires.some((f) => Math.hypot(f.x - p.x, f.z - p.z) < 1.6)) {
          r.burnT = 1;
          this.host.hurt(DISASTER.burn, p.clone().add(new THREE.Vector3(0, 0, 1)));
        }
        if (!r.fires.length) return this.finish(true, 'The last flame dies out');
        if (r.t <= 0) return this.finish(false, 'The fire burns itself out across the hills');
        break;
      }
      case 'quake': {
        r.shakeT -= dt;
        if (r.shakeT <= 0) {
          r.shakeT = 0.6 + Math.random() * 1.2;
          this.host.shake(0.25 + Math.random() * 0.35);
        }
        r.boulderT -= dt;
        if (r.boulderT <= 0) {
          r.boulderT = DISASTER.boulderEvery;
          this.dropBoulder(p);
        }
        this.rollBoulders(r.boulders, dt, p);
        if (r.t <= 0) return this.finish(true, 'The ground settles');
        break;
      }
      case 'sandstorm': {
        for (const id of [...r.foes]) if (!this.host.alive(id)) r.foes.delete(id);
        if (r.foes.size === 0) {
          r.wave++;
          if (r.wave >= DISASTER.raiders.length) return this.finish(true, 'The dust settles over the fallen raiders');
          this.raiders();
        }
        if (r.t <= 0) return this.finish(false, 'The storm passes and the raiders slip away');
        break;
      }
      case 'avalanche': {
        if (r.t > 0) break; // the warning: it is still breaking away up there
        const step = DISASTER.snowSpeed * dt;
        r.travelled += step;
        r.at.x += r.dir[0] * step;
        r.at.z += r.dir[1] * step;
        r.at.y = this.host.heightAt(r.at.x, r.at.z);
        r.front.position.copy(r.at);
        if (Math.random() < dt * 8) this.host.effects.dust(r.at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 30, 2, 0)), 6, 1);
        this.host.shake(0.08);
        if (!r.caught && inAvalanche(p.x, p.z, r.at.x, r.at.z, r.dir)) {
          r.caught = true;
          this.host.hurt(DISASTER.snowHurt, r.at.clone());
          this.host.toast('Caught in the snow!');
        }
        for (const e of this.host.enemiesNear(r.at, DISASTER.snowWidth)) {
          if (r.buried.has(e.id) || !inAvalanche(e.pos.x, e.pos.z, r.at.x, r.at.z, r.dir)) continue;
          r.buried.add(e.id);
          this.host.damageEnemy(e.id, 9999, new THREE.Vector3(r.dir[0], 0, r.dir[1]));
        }
        if (r.travelled > 150) return this.finish(!r.caught, r.caught ? 'You dig yourself out of the snow' : `The avalanche roars past${r.buried.size ? ` and buries ${r.buried.size} Yaksha${r.buried.size === 1 ? '' : 's'}` : ''}`);
        break;
      }
    }
  }

  private raiders(): void {
    const r = this.run;
    if (!r || r.kind !== 'sandstorm') return;
    const p = this.host.playerPos();
    const [g, t] = DISASTER.raiders[r.wave];
    // Out of the dust, from upwind.
    for (let i = 0; i < g + t; i++) {
      const a = Math.atan2(-r.dir[1], -r.dir[0]) + (Math.random() - 0.5) * 1.2;
      const x = p.x + Math.cos(a) * 26, z = p.z + Math.sin(a) * 26;
      const id = this.host.spawn(i < g ? EnemyKind.Grunt : EnemyKind.Thrower, x, z);
      if (id !== null) r.foes.add(id);
    }
    if (r.wave > 0) this.host.toast('More raiders come out of the dust!');
  }

  private dropBoulder(p: THREE.Vector3): void {
    const r = this.run;
    if (!r || r.kind !== 'quake') return;
    // From the highest point in a ring above you.
    let best: THREE.Vector3 | null = null;
    for (let k = 0; k < 10; k++) {
      const a = Math.random() * Math.PI * 2, d = 25 + Math.random() * 20;
      const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      const h = this.host.heightAt(x, z);
      if (h > p.y + 2 && (!best || h > best.y)) best = new THREE.Vector3(x, h, z);
    }
    if (!best) {
      // Flat ground: the quake shakes rocks loose anyway, rolling at you.
      const a = Math.random() * Math.PI * 2;
      best = new THREE.Vector3(p.x + Math.cos(a) * 30, 0, p.z + Math.sin(a) * 30);
      best.y = this.host.heightAt(best.x, best.z);
    }
    const mesh = new THREE.Mesh(this.rockGeo, toon(0x6a6460));
    mesh.castShadow = true;
    mesh.position.copy(best).setY(best.y + 1.2);
    this.group.add(mesh);
    const toward = new THREE.Vector3(p.x - best.x, 0, p.z - best.z).normalize().multiplyScalar(6);
    r.boulders.push({ pos: mesh.position.clone(), vel: toward, mesh, life: 9, hit: new Set() });
  }

  private rollBoulders(list: Boulder[], dt: number, p: THREE.Vector3): void {
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      b.life -= dt;
      const dn = downhill(b.pos.x, b.pos.z, (x, z) => this.host.heightAt(x, z));
      if (dn) b.vel.add(new THREE.Vector3(dn[0], 0, dn[1]).multiplyScalar(9 * dt));
      b.vel.multiplyScalar(Math.exp(-0.25 * dt));
      b.pos.addScaledVector(b.vel, dt);
      b.pos.y = this.host.heightAt(b.pos.x, b.pos.z) + 1.2;
      b.mesh.position.copy(b.pos);
      b.mesh.rotation.x += b.vel.length() * dt;
      if (!b.hit.has('p') && b.pos.distanceTo(p) < 2) {
        b.hit.add('p');
        this.host.hurt(DISASTER.boulderHurt, b.pos.clone());
        this.host.audio.thud();
      }
      for (const e of this.host.enemiesNear(b.pos, 2.2)) {
        if (b.hit.has(e.id)) continue;
        b.hit.add(e.id);
        this.host.damageEnemy(e.id, DISASTER.boulderCrush, b.vel.clone().normalize());
      }
      if (b.life <= 0 || this.host.blocked(b.pos.x, b.pos.z)) {
        this.host.effects.dust(b.pos.clone(), 8, 0.8);
        this.group.remove(b.mesh);
        list.splice(i, 1);
      }
    }
  }

  private finish(won: boolean, text: string): void {
    const kind = this.run!.kind;
    this.stop();
    if (won) {
      this.host.reward(DISASTERS[kind].reward);
      this.host.banner(`${DISASTERS[kind].title.toUpperCase()} SURVIVED`, `${text} · +${DISASTERS[kind].reward} ◆`);
    } else this.host.toast(text);
  }

  /** End whatever is running and clear the scene. */
  stop(): void {
    const r = this.run;
    if (r?.kind === 'sandstorm') {
      this.host.weather(null);
      this.host.wind(0, 0);
    }
    this.run = null;
    disposeGeometries(this.group);
    this.group.clear();
  }

  private makeFire(x: number, z: number): Fire {
    const g = new THREE.Group();
    const y = this.host.heightAt(x, z);
    g.position.set(x, y, z);
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(this.coneGeo, i === 1 ? this.flameMat : this.fireMat);
      c.position.set((i - 1) * 0.5, 1.1 - (i === 1 ? 0.3 : 0), (i % 2) * 0.3);
      c.scale.setScalar(i === 1 ? 0.6 : 0.9 + Math.random() * 0.3);
      g.add(c);
    }
    this.group.add(g);
    return { x, z, mesh: g, phase: Math.random() * 6 };
  }

  /** The avalanche's front: a long bank of snow with tumbling snowballs. */
  private makeFront(): THREE.Group {
    const g = new THREE.Group();
    const snow = toon(0xf4f6fa);
    const bank = new THREE.Mesh(new THREE.BoxGeometry(DISASTER.snowWidth, 5, 8), snow);
    bank.position.y = 2.5;
    g.add(bank);
    for (let i = 0; i < 12; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(1.4 + Math.random(), 8, 6), snow);
      s.position.set((i / 11 - 0.5) * DISASTER.snowWidth, 5 + Math.random() * 2, (Math.random() - 0.5) * 6);
      g.add(s);
    }
    return g;
  }
}

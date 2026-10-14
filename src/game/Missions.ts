import * as THREE from 'three';
import type { Festivals } from './Festivals';
import { MISSIONS, type MissionDef, type NpcDef } from '../../shared/missions';
import { ITEMS } from '../../shared/items';
import { EnemyKind } from '../../shared/rules';
import { terrainHeight, type ZoneId } from '../../shared/terrain';
import { HeroModel } from '../characters/HeroModel';
import { floats } from '../vehicles/VehicleModels';
import { FESTIVAL_FAIL, FESTIVAL_SEASON, isFestival } from '../../shared/festivals';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import type { GameContext } from './context';
import type { Player } from '../player/Player';
import type { Inventory } from './Inventory';
import type { JournalEntry } from '../ui/JournalPanel';
import { dampAngle, TAU } from '../core/math';
import { EMOTES, POSE } from '../../shared/emotes';

export interface MissionHost {
  ctx: GameContext;
  player: Player;
  inventory: Inventory;
  toast(text: string): void;
  banner(title: string, sub: string): void;
  dialog(html: string | null): void;
  /** Ask the authority to spawn an enemy (hunts). */
  requestSpawn(kind: EnemyKind, x: number, z: number): void;
  /** A mission was completed (co-op partners get a feed line). */
  completed?(id: string): void;
  /** Festival events (Vesak, Perahera). */
  festival: Festivals;
  /** The current season (festivals keep to theirs). */
  season?(): number;
  /** Are Yakshas within `r` of a point (escorts cower)? */
  threatNear?(pos: THREE.Vector3, r: number): boolean;
}

type Status = 'available' | 'active' | 'done';

interface Runtime {
  def: MissionDef;
  status: Status;
  progress: number;
  timer: number;
  started: boolean;
  objects: THREE.Object3D[];
  relics: THREE.Mesh[];
  /** Escort missions: the townsperson walking with you, and whether the ambush has sprung. */
  escort?: { model: HeroModel; anim: AnimInput; pos: THREE.Vector3; yaw: number; ambushed: boolean; trail: THREE.Vector3[] };
}

interface Npc {
  def: NpcDef;
  model: HeroModel;
  marker: THREE.Group;
  anim: AnimInput;
  yaw: number;
  greeted: boolean;
}

const ringGeo = new THREE.TorusGeometry(4, 0.35, 8, 32);
const relicGeo = new THREE.OctahedronGeometry(0.45, 0);

/**
 * Side missions (README §13): NPC quest-givers, hunts, relic hunts, crow
 * races and timed vehicle deliveries, with beacons, rewards and journal
 * entries. Side missions are personal; sieges and bosses stay shared.
 */
export class Missions {
  private readonly group = new THREE.Group();
  private npcs: Npc[] = [];
  private readonly runs = new Map<string, Runtime>();
  activeId: string | null = null;
  private talkingTo: Npc | null = null;
  /** Givers who are out adventuring with you (allies following as companions). */
  readonly away = new Set<string>();

  /** NPC currently in conversation (story goals). */
  get talkingId(): string | null {
    return this.talkingTo?.def.id ?? null;
  }
  private readonly gold = new THREE.MeshBasicMaterial({ color: 0xf2c22e });
  private readonly beaconMat = new THREE.MeshBasicMaterial({ color: 0xf2c22e, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  private readonly ringMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
  private readonly ringNext = new THREE.MeshBasicMaterial({ color: 0xf2c22e });
  private readonly relicMat = new THREE.MeshToonMaterial({ color: 0x8f6bff, emissive: 0x3a1f8a });
  private time = 0;

  constructor(private readonly host: MissionHost) {
    host.ctx.scene.add(this.group);
  }

  load(zone: ZoneId): void {
    this.clear();
    const set = MISSIONS[zone];
    for (const m of set.missions) this.runs.set(m.id, { def: m, status: 'available', progress: 0, timer: 0, started: false, objects: [], relics: [] });
    for (const def of set.npcs) {
      const model = new HeroModel(def.look);
      model.freeze();
      model.addTo(this.group);
      const [x, z] = def.pos;
      model.root.position.set(x, terrainHeight(x, z), z);
      model.root.rotation.y = def.yaw;
      // Floating "!" marker.
      const marker = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.16), this.gold);
      stem.position.y = 0.4;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), this.gold);
      marker.add(stem, dot);
      marker.position.set(x, terrainHeight(x, z) + 2.4, z);
      this.group.add(marker);
      this.npcs.push({ def, model, marker, anim: defaultAnimInput(terrainHeight), yaw: def.yaw, greeted: false });
    }
  }

  /** True while an NPC dialogue is open (E belongs to the dialogue). */
  get busy(): boolean {
    return this.talkingTo !== null;
  }

  get active(): Runtime | null {
    return this.activeId ? this.runs.get(this.activeId) ?? null : null;
  }

  /** Lip movement for an NPC speaking (by id, full name or first name). */
  talk(who: string, seconds: number): boolean {
    const w = who.toLowerCase();
    const n = this.npcs.find((x) => x.def.id === w || x.def.name.toLowerCase() === w || x.def.name.toLowerCase().split(' ')[0] === w.split(' ')[0]);
    n?.model.talk(seconds);
    return !!n;
  }

  /** E-key interaction with NPCs; returns a HUD prompt or null. */
  interact(pressed: boolean, key: string): string | null {
    const p = this.host.player.pos;
    let near: Npc | null = null;
    let best = 3.2;
    for (const n of this.npcs) {
      if (this.away.has(n.def.id)) continue;
      const d = Math.hypot(n.def.pos[0] - p.x, n.def.pos[1] - p.z);
      if (d < best) {
        best = d;
        near = n;
      }
    }
    if (this.talkingTo && this.talkingTo !== near) {
      this.talkingTo = null;
      this.host.dialog(null);
    }
    if (!near) return null;
    const run = this.runs.get(near.def.mission)!;
    const due = isFestival(run.def.type) ? FESTIVAL_SEASON[run.def.type] : undefined;
    const outOfSeason = run.status === 'available' && due !== undefined && this.host.season !== undefined && this.host.season() !== due;
    if (this.talkingTo === near) {
      if (outOfSeason) {
        if (pressed) { this.talkingTo = null; this.host.dialog(null); }
        return null;
      }
      if (pressed && run.status === 'available') {
        this.start(run);
        this.talkingTo = null;
        this.host.dialog(null);
        return null;
      }
      if (pressed) {
        this.talkingTo = null;
        this.host.dialog(null);
        return null;
      }
      return run.status === 'available' ? `<b>[${key}]</b> Accept “${run.def.title}” · walk away to decline` : null;
    }
    if (pressed) {
      this.talkingTo = near;
      const text = run.status === 'done' ? run.def.done : run.status === 'active' ? `${run.def.objective}. You can do it!` : run.def.pitch;
      const reward = ITEMS[run.def.reward.item ?? ''];
      this.host.dialog(`<div class="dlg-name">${near.def.name}<span>${near.def.role}</span></div><p>${text}</p>` +
        (outOfSeason ? `<div class="dlg-reward">This festival comes in ${['spring', 'summer', 'autumn', 'winter'][due!]}. Come back then — or pin the season in Settings.</div>` : '') +
        (run.status === 'available' && !outOfSeason ? `<div class="dlg-reward">Reward: ${run.def.reward.shards} ◆${reward ? ` + ${reward.icon} ${reward.name}` : ''}</div>` : ''));
      return null;
    }
    return `<b>[${key}]</b> Talk to ${near.def.name}`;
  }

  private start(run: Runtime): void {
    if (this.active && this.active !== run) this.abandon(this.active, 'Previous mission abandoned');
    const d = run.def;
    run.status = 'active';
    run.progress = 0;
    run.started = d.type !== 'delivery' && d.type !== 'regatta';
    if (run.escort) this.dropEscort(run);
    run.timer = d.timeLimit ?? 0;
    this.activeId = d.id;
    this.host.banner(d.title.toUpperCase(), d.objective);
    this.host.ctx.audio.horn();
    switch (d.type) {
      case 'hunt': {
        const [x, z] = d.points[0];
        this.host.requestSpawn(EnemyKind.Brute, x, z);
        this.beacon(run, x, z);
        break;
      }
      case 'relics': {
        const [cx, cz] = d.points[0];
        for (let i = 0; i < (d.count ?? 5); i++) {
          // Pick a reachable spot: not inside a rock, tree, wall or building.
          let x = cx, z = cz;
          for (let tries = 0; tries < 30; tries++) {
            const a = (i / (d.count ?? 5)) * TAU + Math.random() * 0.6;
            const [r0, r1] = d.spread ?? [55, 90];
            const r = r0 + Math.random() * (r1 - r0);
            x = cx + Math.cos(a) * r;
            z = cz + Math.sin(a) * r;
            const probe = new THREE.Vector3(x, terrainHeight(x, z) + 1, z);
            const pushed = probe.clone();
            if (!this.host.ctx.world.colliders.pointInside(probe) && !this.host.ctx.world.colliders.resolve(pushed, 1.2, 2)) break;
          }
          const m = new THREE.Mesh(relicGeo, this.relicMat);
          m.position.set(x, (d.onTop ? this.host.ctx.world.groundAt(x, z, 999) : terrainHeight(x, z)) + 1.2, z);
          m.castShadow = true;
          this.group.add(m);
          run.relics.push(m);
          this.beacon(run, x, z, 0.25, 25);
        }
        break;
      }
      case 'race': {
        d.points.forEach(([x, z], i) => {
          const m = new THREE.Mesh(ringGeo, i === 0 ? this.ringNext : this.ringMat);
          const next = d.points[Math.min(i + 1, d.points.length - 1)];
          m.position.set(x, terrainHeight(x, z) + (d.heights?.[i] ?? 20), z);
          m.rotation.y = Math.atan2(next[0] - x, next[1] - z);
          this.group.add(m);
          run.objects.push(m);
        });
        this.host.toast('Press Q to become the crow');
        break;
      }
      case 'vesak':
      case 'perahera':
      case 'obon':
      case 'tanabata':
      case 'chuseok':
      case 'yeondeung':
        this.host.festival.start(d.type);
        break;
      case 'courier': {
        const [x, z] = d.points[1];
        this.beacon(run, x, z);
        this.host.toast('On foot — no vehicles or crow form');
        break;
      }
      case 'rooftop': {
        d.points.forEach(([x, z], i) => {
          const m = new THREE.Mesh(ringGeo, i === 0 ? this.ringNext : this.ringMat);
          const next = d.points[Math.min(i + 1, d.points.length - 1)];
          m.position.set(x, this.host.ctx.world.groundAt(x, z, 60) + (d.heights?.[i] ?? 1.8), z);
          m.rotation.y = Math.atan2(next[0] - x, next[1] - z);
          m.scale.setScalar(0.55);
          this.group.add(m);
          run.objects.push(m);
        });
        this.host.toast('Run, climb and zip through every ring — crow form voids the run');
        break;
      }
      case 'regatta': {
        // Rings floating on the water: only a boat counts, and the clock starts when you push off.
        d.points.forEach(([x, z], i) => {
          const m = new THREE.Mesh(ringGeo, i === 0 ? this.ringNext : this.ringMat);
          const next = d.points[Math.min(i + 1, d.points.length - 1)];
          m.position.set(x, (this.host.ctx.world.waterAt(x, z) ?? terrainHeight(x, z)) + (d.heights?.[i] ?? 1.6), z);
          m.rotation.y = Math.atan2(next[0] - x, next[1] - z);
          m.scale.setScalar(0.7);
          this.group.add(m);
          run.objects.push(m);
        });
        this.host.toast('Take a boat — the clock starts when you push off');
        break;
      }
      case 'escort': {
        const giver = this.npcs.find((n) => n.def.mission === d.id);
        const look = giver ? { ...giver.def.look, height: giver.def.look.height * 0.98 } : undefined;
        if (look) {
          const model = new HeroModel(look);
          model.freeze();
          model.rig.socketL.visible = false;
          model.addTo(this.group);
          const [sx, sz] = d.points[0];
          run.escort = { model, anim: defaultAnimInput(terrainHeight), pos: new THREE.Vector3(sx + 1.5, terrainHeight(sx, sz), sz + 1.5), yaw: 0, ambushed: false, trail: [] };
        }
        const [x, z] = d.points[1];
        this.beacon(run, x, z);
        break;
      }
      case 'delivery': {
        const [x, z] = d.points[1];
        this.beacon(run, x, z);
        const [sx, sz] = d.points[0];
        this.beacon(run, sx, sz, 0.25, 20);
        this.host.toast('Get into a vehicle to start the clock');
        break;
      }
    }
  }

  private beacon(run: Runtime, x: number, z: number, radius = 0.6, height = 70): void {
    const g = new THREE.Group();
    const col = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 10, 1, true), this.beaconMat);
    col.position.y = height / 2;
    g.add(col);
    g.position.set(x, terrainHeight(x, z), z);
    this.group.add(g);
    run.objects.push(g);
  }

  private cleanup(run: Runtime): void {
    if (isFestival(run.def.type) && this.host.festival.kind === run.def.type) this.host.festival.stop();
    for (const o of run.objects) this.group.remove(o);
    for (const r of run.relics) this.group.remove(r);
    run.objects = [];
    run.relics = [];
    this.dropEscort(run);
  }

  private abandon(run: Runtime, why: string): void {
    this.cleanup(run);
    run.status = 'available';
    if (this.activeId === run.def.id) this.activeId = null;
    this.host.toast(why);
  }

  private complete(run: Runtime): void {
    this.cleanup(run);
    run.status = 'done';
    this.activeId = null;
    const r = run.def.reward;
    this.host.inventory.addShards(r.shards);
    if (r.item) this.host.inventory.add(r.item, 1);
    const item = r.item ? ITEMS[r.item] : undefined;
    this.host.banner('MISSION COMPLETE', `${run.def.title} · +${r.shards} ◆${item ? ` · ${item.icon} ${item.name}` : ''}`);
    this.host.ctx.audio.victory();
    this.host.completed?.(run.def.id);
    this.host.ctx.effects.confettiBurst(this.host.player.pos.clone().setY(this.host.player.pos.y + 2), 60, [0xf2c22e, 0x8f6bff, 0xe0102f], 9);
  }

  onEnemyDeath(kind: EnemyKind, pos: THREE.Vector3): void {
    const run = this.active;
    if (!run || run.def.type !== 'hunt') return;
    const [x, z] = run.def.points[0];
    if (kind === EnemyKind.Brute && Math.hypot(pos.x - x, pos.z - z) < 60) this.complete(run);
  }

  update(dt: number): void {
    this.time += dt;
    const p = this.host.player;
    // NPCs: idle, turn toward the player when near, markers bob.
    for (const n of this.npcs) {
      if (this.away.has(n.def.id)) {
        n.model.root.visible = false;
        n.model.cape.mesh.visible = false;
        n.marker.visible = false;
        continue;
      }
      const run = this.runs.get(n.def.mission)!;
      n.marker.visible = run.status === 'available';
      n.marker.position.y = terrainHeight(n.def.pos[0], n.def.pos[1]) + 2.35 + Math.sin(this.time * 2.5) * 0.12;
      n.marker.rotation.y = this.time;
      const d = Math.hypot(p.pos.x - n.def.pos[0], p.pos.z - n.def.pos[1]);
      const target = d < 8 ? Math.atan2(p.pos.x - n.def.pos[0], p.pos.z - n.def.pos[1]) : n.def.yaw;
      n.yaw = dampAngle(n.yaw, target, 4, dt);
      n.model.root.rotation.y = n.yaw;
      if (d < 6 && !n.greeted) {
        n.greeted = true;
        n.anim.emote = n.def.id.charCodeAt(0) % 2 === 0 ? 1 : 0;
        n.anim.emoteT = 0;
        const voice = n.def.look.skirt !== n.def.look.legs || n.def.look.hairStyle === 'long' || n.def.look.hairStyle === 'ponytail' || n.def.look.hairStyle === 'twin' ? 'woman' : n.def.look.height < 0.97 ? 'elder' : 'man';
        this.host.ctx.bark('greet', new THREE.Vector3(n.def.pos[0], terrainHeight(n.def.pos[0], n.def.pos[1]) + 2.1, n.def.pos[1]), voice, `npc-${n.def.id}`, 1, 25);
      } else if (d > 14) n.greeted = false;
      // Idle poses: chatting while you talk to them, otherwise watching the road or arms crossed.
      const idle = this.talkingTo === n ? POSE.talk : n.def.id.charCodeAt(n.def.id.length - 1) % 3 === 0 ? POSE.lookout : n.def.id.length % 2 ? POSE.lean : -1;
      if (n.anim.emote >= 0 && !EMOTES[n.anim.emote]?.loop) {
        n.anim.emoteT += dt;
        if (n.anim.emoteT > 2.6) n.anim.emote = -1;
      } else if (n.anim.emote !== idle) {
        n.anim.emote = idle;
        n.anim.emoteT = 0;
      } else n.anim.emoteT += dt;
      // Villagers far away are not drawn or animated.
      const visible = d < 160 && !this.away.has(n.def.id);
      n.model.root.visible = visible;
      n.model.cape.mesh.visible = visible;
      if (!visible) continue;
      n.anim.dt = dt;
      n.anim.lookYaw = 0;
      n.model.update(n.anim, new THREE.Vector3(0, 0, 1), false);
    }
    const run = this.active;
    if (!run) return;
    const d = run.def;
    if (run.started && d.timeLimit) {
      run.timer -= dt;
      if (run.timer <= 0) {
        this.abandon(run, `Out of time — talk to the quest-giver to try “${d.title}” again`);
        this.host.ctx.audio.hurt();
        return;
      }
    }
    switch (d.type) {
      case 'vesak':
      case 'perahera':
      case 'obon':
      case 'tanabata':
      case 'chuseok':
      case 'yeondeung': {
        const st = this.host.festival.update(dt);
        if (st === 'done') this.complete(run);
        else if (st === 'failed') this.abandon(run, FESTIVAL_FAIL[d.type]);
        break;
      }
      case 'relics':
        for (let i = run.relics.length - 1; i >= 0; i--) {
          const m = run.relics[i];
          m.rotation.y += dt * 2;
          m.position.y += Math.sin(this.time * 3 + i) * 0.004;
          if (m.position.distanceTo(p.pos.clone().setY(p.pos.y + 1)) < 2.2) {
            this.group.remove(m);
            run.relics.splice(i, 1);
            // Remove the matching small beacon (closest one).
            let bi = -1, bd = Infinity;
            run.objects.forEach((o, k) => {
              const dd = Math.hypot(o.position.x - m.position.x, o.position.z - m.position.z);
              if (dd < bd) { bd = dd; bi = k; }
            });
            if (bi >= 0 && bd < 1) {
              this.group.remove(run.objects[bi]);
              run.objects.splice(bi, 1);
            }
            run.progress++;
            this.host.inventory.add('relic-shard', 1);
            this.host.ctx.audio.pickup();
            this.host.ctx.effects.shardBurst(m.position, 20, 4, 0x8f6bff);
            if (run.progress >= (d.count ?? 5)) this.complete(run);
          }
        }
        break;
      case 'race': {
        const ring = run.objects[run.progress] as THREE.Mesh | undefined;
        if (!ring) break;
        ring.rotation.z += dt;
        if (p.isCrow && ring.position.distanceTo(p.pos) < 5) {
          run.progress++;
          ring.visible = false;
          this.host.ctx.audio.pickup();
          this.host.ctx.effects.shardBurst(ring.position, 16, 5, 0xf2c22e);
          const next = run.objects[run.progress] as THREE.Mesh | undefined;
          if (next) next.material = this.ringNext;
          else this.complete(run);
        }
        break;
      }
      case 'courier': {
        if (p.isCrow || p.vehicle) {
          this.abandon(run, 'No shortcuts! Talk to the giver to run it again.');
          return;
        }
        const [x, z] = d.points[1];
        if (Math.hypot(p.pos.x - x, p.pos.z - z) < 4) this.complete(run);
        break;
      }
      case 'regatta': {
        const afloat = !!p.vehicle && floats(p.vehicle.spec.kind);
        if (!run.started && afloat) {
          run.started = true;
          this.host.toast('Pull! The clock is running');
        }
        const ring = run.objects[run.progress] as THREE.Mesh | undefined;
        if (!ring) break;
        ring.rotation.z += dt;
        if (afloat && Math.hypot(ring.position.x - p.pos.x, ring.position.z - p.pos.z) < 5) {
          run.progress++;
          ring.visible = false;
          this.host.ctx.audio.pickup();
          this.host.ctx.effects.shardBurst(ring.position, 16, 5, 0xf2c22e);
          const next = run.objects[run.progress] as THREE.Mesh | undefined;
          if (next) next.material = this.ringNext;
          else this.complete(run);
        }
        break;
      }
      case 'rooftop': {
        if (p.isCrow) {
          this.abandon(run, 'Crow form voids the run. Talk to the giver to try again.');
          return;
        }
        const ring = run.objects[run.progress] as THREE.Mesh | undefined;
        if (!ring) break;
        ring.rotation.z += dt;
        if (ring.position.distanceTo(p.pos.clone().setY(p.pos.y + 1)) < 3) {
          run.progress++;
          ring.visible = false;
          this.host.ctx.audio.pickup();
          this.host.ctx.effects.shardBurst(ring.position, 16, 5, 0xf2c22e);
          const next = run.objects[run.progress] as THREE.Mesh | undefined;
          if (next) next.material = this.ringNext;
          else this.complete(run);
        }
        break;
      }
      case 'escort': {
        const es = run.escort;
        if (!es) break;
        const [tx, tz] = d.points[1];
        const [sx, sz] = d.points[0];
        const total = Math.hypot(tx - sx, tz - sz) || 1;
        const left = Math.hypot(tx - es.pos.x, tz - es.pos.z);
        // Ambush halfway: Yakshas burst out of the alleys.
        if (!es.ambushed && left < total * 0.55) {
          es.ambushed = true;
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * TAU + 0.4;
            this.host.requestSpawn(i === 0 ? EnemyKind.Brute : EnemyKind.Grunt, es.pos.x + Math.sin(a) * 9, es.pos.z + Math.cos(a) * 9);
          }
          this.host.toast('Ambush! Keep them safe!');
          this.host.ctx.bark('panic', es.pos.clone().setY(es.pos.y + 2), 'woman', 'escort', 3, 4);
        }
        // Follow the player's footsteps (a walkable trail), but cower while Yakshas are close.
        const dp = Math.hypot(p.pos.x - es.pos.x, p.pos.z - es.pos.z);
        const last = es.trail[es.trail.length - 1];
        if (p.grounded && !p.climbing && (!last || Math.hypot(p.pos.x - last.x, p.pos.z - last.z) > 1.5)) es.trail.push(p.pos.clone());
        if (es.trail.length > 400) es.trail.shift();
        while (es.trail.length && Math.hypot(es.trail[0].x - es.pos.x, es.trail[0].z - es.pos.z) < 0.9) es.trail.shift();
        const threat = this.host.threatNear?.(es.pos, 7) ?? false;
        let speed = 0;
        const goal = es.trail[0];
        if (!threat && goal && dp > 2.2) {
          speed = Math.min(5.2, Math.max(1.5, dp * 0.8));
          es.yaw = dampAngle(es.yaw, Math.atan2(goal.x - es.pos.x, goal.z - es.pos.z), 8, dt);
          es.pos.x += Math.sin(es.yaw) * speed * dt;
          es.pos.z += Math.cos(es.yaw) * speed * dt;
          this.host.ctx.world.colliders.resolve(es.pos, 0.35, 1.7);
        } else if (dp <= 2.2) es.yaw = dampAngle(es.yaw, Math.atan2(p.pos.x - es.pos.x, p.pos.z - es.pos.z), 3, dt);
        es.pos.y = terrainHeight(es.pos.x, es.pos.z);
        const a = es.anim;
        a.dt = dt;
        a.speed = speed;
        a.sprint = speed > 4;
        a.emote = threat ? POSE.cower : -1;
        a.emoteT += dt;
        es.model.root.position.copy(es.pos);
        es.model.root.rotation.y = es.yaw;
        es.model.update(a, new THREE.Vector3(0, 0, 1), false);
        if (left < 5) this.complete(run);
        break;
      }
      case 'delivery': {
        if (!run.started && p.driving) {
          run.started = true;
          this.host.toast('The clock is running — drive!');
        }
        const [x, z] = d.points[1];
        if (run.started && p.driving && Math.hypot(p.pos.x - x, p.pos.z - z) < 9) this.complete(run);
        break;
      }
      default:
        break;
    }
  }

  /** HUD objective with progress / timer, or null when no mission is active. */
  objective(): { text: string; target: [number, number] | null } | null {
    const run = this.active;
    if (!run) return null;
    const d = run.def;
    const timer = d.timeLimit && run.started ? ` · ${Math.ceil(run.timer)}s` : '';
    switch (d.type) {
      case 'vesak':
      case 'perahera':
      case 'obon':
      case 'tanabata':
      case 'chuseok':
      case 'yeondeung':
        return this.host.festival.objective();
      case 'relics': {
        const nearest = run.relics[0];
        return { text: `${d.objective} (${run.progress}/${d.count ?? 5})`, target: nearest ? [nearest.position.x, nearest.position.z] : null };
      }
      case 'race': {
        const ring = run.objects[run.progress];
        return { text: `${d.objective} (${run.progress}/${d.points.length})${timer}`, target: ring ? [ring.position.x, ring.position.z] : null };
      }
      case 'delivery':
        return { text: `${run.started ? d.objective : 'Get into a vehicle'}${timer}`, target: run.started ? d.points[1] : d.points[0] };
      case 'courier':
        return { text: `${d.objective}${timer}`, target: d.points[1] };
      case 'rooftop': {
        const ring = run.objects[run.progress];
        return { text: `${d.objective} (${run.progress}/${d.points.length})${timer}`, target: ring ? [ring.position.x, ring.position.z] : null };
      }
      case 'escort':
        return { text: `${d.objective}${timer}`, target: d.points[1] };
      case 'regatta': {
        const ring = run.objects[run.progress];
        return { text: `${run.started ? d.objective : 'Take a boat'} (${run.progress}/${d.points.length})${timer}`, target: ring ? [ring.position.x, ring.position.z] : null };
      }
      default:
        return { text: d.objective, target: d.points[0] };
    }
  }

  private dropEscort(run: Runtime): void {
    if (!run.escort) return;
    run.escort.model.removeFrom(this.group);
    run.escort.model.dispose();
    run.escort = undefined;
  }

  /** Ids of finished missions (saving). */
  doneIds(): string[] {
    return [...this.runs.values()].filter((r) => r.status === 'done').map((r) => r.def.id);
  }

  /** Mark missions finished (loading a save). */
  restore(done: string[]): void {
    for (const id of done) {
      const r = this.runs.get(id);
      if (r) r.status = 'done';
    }
  }

  /** Map markers: mission givers with work on offer, and the active objective's points. */
  markers(): { kind: 'giver' | 'target' | 'relic'; x: number; z: number; label: string }[] {
    const out: { kind: 'giver' | 'target' | 'relic'; x: number; z: number; label: string }[] = [];
    for (const n of this.npcs) {
      const run = this.runs.get(n.def.mission);
      if (run?.status === 'available' && !this.away.has(n.def.id)) out.push({ kind: 'giver', x: n.def.pos[0], z: n.def.pos[1], label: n.def.name });
    }
    const run = this.active;
    if (run) {
      for (const r of run.relics) out.push({ kind: 'relic', x: r.position.x, z: r.position.z, label: run.def.title });
      const o = this.objective();
      if (o?.target && run.def.type !== 'relics') out.push({ kind: 'target', x: o.target[0], z: o.target[1], label: run.def.title });
    }
    return out;
  }

  journal(): JournalEntry[] {
    return [...this.runs.values()].map((r) => {
      const item = r.def.reward.item ? ITEMS[r.def.reward.item] : undefined;
      const giver = this.npcs.find((n) => n.def.mission === r.def.id)?.def.name ?? '';
      return {
        title: r.def.title,
        detail: r.status === 'done' ? r.def.done : r.status === 'active' ? r.def.objective : `${giver}: “${r.def.pitch}”`,
        state: r.status === 'done' ? 'done' : r.status === 'active' ? 'active' : 'open',
        kind: r.def.type,
        reward: `${r.def.reward.shards} ◆${item ? ` + ${item.name}` : ''}`,
      };
    });
  }

  clear(): void {
    for (const r of this.runs.values()) this.cleanup(r);
    this.runs.clear();
    for (const n of this.npcs) {
      n.model.removeFrom(this.group);
      n.model.dispose();
      this.group.remove(n.marker);
    }
    this.npcs = [];
    this.activeId = null;
    this.talkingTo = null;
    this.host.dialog(null);
  }
}

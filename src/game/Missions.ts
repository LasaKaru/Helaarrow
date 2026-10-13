import * as THREE from 'three';
import type { Festivals } from './Festivals';
import { MISSIONS, type MissionDef, type NpcDef } from '../../shared/missions';
import { ITEMS } from '../../shared/items';
import { EnemyKind } from '../../shared/rules';
import { terrainHeight, type ZoneId } from '../../shared/terrain';
import { HeroModel } from '../characters/HeroModel';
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
    if (this.talkingTo === near) {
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
        (run.status === 'available' ? `<div class="dlg-reward">Reward: ${run.def.reward.shards} ◆${reward ? ` + ${reward.icon} ${reward.name}` : ''}</div>` : ''));
      return null;
    }
    return `<b>[${key}]</b> Talk to ${near.def.name}`;
  }

  private start(run: Runtime): void {
    if (this.active && this.active !== run) this.abandon(this.active, 'Previous mission abandoned');
    const d = run.def;
    run.status = 'active';
    run.progress = 0;
    run.started = d.type !== 'delivery';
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
            const r = 55 + Math.random() * 35;
            x = cx + Math.cos(a) * r;
            z = cz + Math.sin(a) * r;
            const probe = new THREE.Vector3(x, terrainHeight(x, z) + 1, z);
            const pushed = probe.clone();
            if (!this.host.ctx.world.colliders.pointInside(probe) && !this.host.ctx.world.colliders.resolve(pushed, 1.2, 2)) break;
          }
          const m = new THREE.Mesh(relicGeo, this.relicMat);
          m.position.set(x, terrainHeight(x, z) + 1.2, z);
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
        this.host.festival.start(d.type);
        break;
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
    if ((run.def.type === 'vesak' || run.def.type === 'perahera') && this.host.festival.kind === run.def.type) this.host.festival.stop();
    for (const o of run.objects) this.group.remove(o);
    for (const r of run.relics) this.group.remove(r);
    run.objects = [];
    run.relics = [];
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
      case 'perahera': {
        const st = this.host.festival.update(dt);
        if (st === 'done') this.complete(run);
        else if (st === 'failed') this.abandon(run, 'The tusker fell back. Talk to the Nilame to try again.');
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
      default:
        return { text: d.objective, target: d.points[0] };
    }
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

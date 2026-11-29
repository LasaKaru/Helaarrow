import * as THREE from 'three';
import { disposeTree } from '../render/dispose';
import type { Festivals } from './Festivals';
import { MISSION_TYPE_NAMES, MISSIONS, type MissionDef, type NpcDef } from '../../shared/missions';
import { ITEMS } from '../../shared/items';
import { EnemyKind } from '../../shared/rules';
import { terrainHeight, type ZoneId } from '../../shared/terrain';
import { HeroModel } from '../characters/HeroModel';
import { MissionProps } from './MissionProps';
import { ZONES } from '../../shared/zones';
import { floats } from '../vehicles/VehicleModels';
import { FESTIVAL_FAIL, FESTIVAL_SEASON, isFestival } from '../../shared/festivals';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import type { GameContext } from './context';
import type { Player } from '../player/Player';
import type { Inventory } from './Inventory';
import type { JournalEntry } from '../ui/JournalPanel';
import { t } from '../i18n';
import { dampAngle, TAU } from '../core/math';
import { EMOTES, POSE } from '../../shared/emotes';
import type { PlayerLook } from '../../shared/protocol';

export interface MissionHost {
  ctx: GameContext;
  /** Assist (F49): timed missions run this many times longer. */
  timerScale?(): number;
  player: Player;
  inventory: Inventory;
  toast(text: string): void;
  banner(title: string, sub: string): void;
  dialog(html: string | null): void;
  /** Ask the authority to spawn an enemy (hunts). */
  requestSpawn(kind: EnemyKind, x: number, z: number): void;
  /** A mission was completed (co-op partners get a feed line). */
  completed?(id: string): void;
  /** First talk with a giver whose mission is open (J4): play its briefing and call `done` after; false when none plays. */
  briefing?(def: MissionDef, giver: NpcDef, done: () => void): boolean;
  /** A mission was accepted (J4). */
  accepted?(def: MissionDef): void;
  /** Festival events (Vesak, Perahera). */
  festival: Festivals;
  /** The current season (festivals keep to theirs). */
  season?(): number;
  /** A live event on real-world dates is running this festival (it plays whatever the season, L1). */
  eventFestival?(kind: string): boolean;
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
  /** Investigations: clue markers found so far, and the suspects once every clue is in. */
  case?: { clues: { mesh: THREE.Mesh; found: boolean }[]; suspects: { model: HeroModel; anim: AnimInput; pos: THREE.Vector3 }[] };
  /** Photo missions: which subjects are already on film. */
  shots?: boolean[];
}

interface Npc {
  def: NpcDef;
  model: HeroModel;
  marker: THREE.Group;
  anim: AnimInput;
  yaw: number;
  greeted: boolean;
}

const LOOK = new THREE.Vector3();
const ringGeo = new THREE.TorusGeometry(4, 0.35, 8, 32);
const relicGeo = new THREE.OctahedronGeometry(0.45, 0);
const clueGeo = new THREE.TorusKnotGeometry(0.28, 0.08, 40, 6);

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
  private readonly clueMat = new THREE.MeshBasicMaterial({ color: 0x8fd8ff });
  /** Investigations: seconds the open clue card stays up, and the suspect being questioned. */
  private clueOpen = 0;
  private accusing: number | null = null;
  private time = 0;

  constructor(private readonly host: MissionHost) {
    host.ctx.scene.add(this.group);
  }

  /** The props set about every giver (a haunted door, an armoured van, a smithy). */
  private props: MissionProps | null = null;

  load(zone: ZoneId): void {
    this.clear();
    const set = MISSIONS[zone];
    const w = this.host.ctx.world;
    // Never where you arrive in the land.
    // Never where you arrive in the land, nor on the city's square (its market, fountain and statues).
    const [sx, sz] = ZONES[zone].spawn;
    const city = w.city?.def;
    this.props = new MissionProps(w.colliders, (x, z) => w.waterAt(x, z) !== null, [[sx, sz, 30], ...(city ? [[city.x, city.z, 20] as [number, number, number]] : [])]);
    this.group.add(this.props.group);
    const givers = set.npcs.map((n) => n.pos as [number, number]);
    set.npcs.forEach((def, i) => this.props!.place(def.pos[0], def.pos[1], zone * 31 + i * 7, givers.filter((_, j) => j !== i)));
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

  /** NPCs a cutscene has a stand-in for (hidden while it plays, J1). */
  private readonly staged = new Set<string>();

  /** An NPC of this land by id, full name or first name: what a cutscene needs to cast them. */
  npcInfo(who: string): { id: string; name: string; look: PlayerLook; pos: [number, number]; yaw: number } | null {
    const n = this.findNpc(who);
    return n ? { id: n.def.id, name: n.def.name, look: n.def.look, pos: [n.def.pos[0], n.def.pos[1]], yaw: n.def.yaw } : null;
  }

  /** Hide an NPC while a cutscene's stand-in plays them. */
  stage(id: string, on: boolean): void {
    if (on) this.staged.add(id);
    else this.staged.delete(id);
  }

  private findNpc(who: string): Npc | undefined {
    const w = who.toLowerCase();
    return this.npcs.find((x) => x.def.id === w || x.def.name.toLowerCase() === w)
      ?? this.npcs.find((x) => x.def.name.toLowerCase().split(' ')[0] === w.split(' ')[0]);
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
    const cs = this.active?.case;
    if (cs && cs.suspects.length) {
      const d = this.active!.def;
      const i = cs.suspects.findIndex((s) => Math.hypot(s.pos.x - p.x, s.pos.z - p.z) < 3);
      if (i < 0) {
        if (this.accusing !== null) {
          this.accusing = null;
          this.host.dialog(null);
        }
      } else {
        const sus = d.suspects![i];
        if (this.accusing === i) {
          if (!pressed) return `<b>[${key}]</b> Accuse ${sus.name} · walk away to keep thinking`;
          const run = this.active!;
          this.host.dialog(null);
          if (i === d.culprit) {
            this.host.toast(`${sus.name} confesses!`);
            this.complete(run);
          } else {
            const who = d.suspects![d.culprit ?? 0].name;
            this.abandon(run, `Wrong, ${sus.name} was telling the truth, and ${who} slipped away. Talk to the giver to reopen the case.`);
            this.host.ctx.audio.hurt();
          }
          return null;
        }
        if (pressed) {
          this.accusing = i;
          this.host.dialog(`<div class="dlg-name">${sus.name}<span>Suspect</span></div><p>${sus.alibi}</p>`);
          return null;
        }
        return `<b>[${key}]</b> Question ${sus.name}`;
      }
    }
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
    const outOfSeason = run.status === 'available' && due !== undefined && this.host.season !== undefined && this.host.season() !== due && !this.host.eventFestival?.(run.def.type);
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
      // The first time a mission is offered, its giver acts out the briefing before the accept prompt (J4).
      if (run.status === 'available' && !outOfSeason && !this.briefed.has(run.def.id)) {
        this.briefed.add(run.def.id);
        const giver = near;
        if (this.host.briefing?.(run.def, giver.def, () => this.openTalk(giver, run, false, due))) return null;
      }
      this.openTalk(near, run, outOfSeason, due);
      return null;
    }
    return `<b>[${key}]</b> Talk to ${near.def.name}`;
  }

  /** Missions whose briefing has played this session. */
  private readonly briefed = new Set<string>();

  /** Open the dialogue with a giver: their line, the reward, and (when open) the accept prompt. */
  private openTalk(near: Npc, run: Runtime, outOfSeason: boolean, due: number | undefined): void {
    this.talkingTo = near;
    const text = run.status === 'done' ? run.def.done : run.status === 'active' ? `${t(run.def.objective)}. ${t('You can do it!')}` : run.def.pitch;
    const reward = ITEMS[run.def.reward.item ?? ''];
    this.host.dialog(`<div class="dlg-name">${near.def.name}<span>${near.def.role}</span></div><p>${text}</p>` +
      (outOfSeason ? `<div class="dlg-reward">This festival comes in ${['spring', 'summer', 'autumn', 'winter'][due!]}. Come back then, or pin the season in Settings.</div>` : '') +
      (run.status === 'available' && !outOfSeason ? `<div class="dlg-reward">Reward: ${run.def.reward.shards} ◆${reward ? ` + ${reward.icon} ${reward.name}` : ''}</div>` : ''));
  }

  private start(run: Runtime): void {
    if (this.active && this.active !== run) this.abandon(this.active, 'Previous mission abandoned');
    const d = run.def;
    run.status = 'active';
    run.progress = 0;
    run.started = d.type !== 'delivery' && d.type !== 'regatta' && d.type !== 'skyrace';
    if (run.escort) this.dropEscort(run);
    run.timer = (d.timeLimit ?? 0) * (this.host.timerScale?.() ?? 1);
    this.activeId = d.id;
    this.host.banner(t(d.title).toUpperCase(), t(d.objective));
    this.host.ctx.audio.horn();
    this.host.accepted?.(d);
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
      case 'defend':
        this.host.festival.start(d.type, d.points[0]);
        break;
      case 'caravan':
        this.host.festival.startCaravan(d.points, d.beasts ?? 'horse');
        break;
      case 'courier': {
        const [x, z] = d.points[1];
        this.beacon(run, x, z);
        this.host.toast('On foot, no vehicles or crow form');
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
        this.host.toast('Run, climb and zip through every ring, crow form voids the run');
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
        this.host.toast('Take a boat, the clock starts when you push off');
        break;
      }
      case 'skyrace': {
        // Big rings high in the sky: only the Dandu Monara counts, and the clock starts when it leaves the ground.
        d.points.forEach(([x, z], i) => {
          const m = new THREE.Mesh(ringGeo, i === 0 ? this.ringNext : this.ringMat);
          const next = d.points[Math.min(i + 1, d.points.length - 1)];
          m.position.set(x, terrainHeight(x, z) + (d.heights?.[i] ?? 24), z);
          m.rotation.y = Math.atan2(next[0] - x, next[1] - z);
          m.scale.setScalar(1.6);
          this.group.add(m);
          run.objects.push(m);
        });
        this.host.toast('Take the Dandu Monara, the clock starts when it leaves the ground');
        break;
      }
      case 'photo': {
        run.shots = (d.shots ?? []).map(() => false);
        for (const s of d.shots ?? []) if (s.at && Math.hypot(s.at[0], s.at[1]) < 500) this.beacon(run, s.at[0], s.at[1], 0.3, 30);
        this.host.toast('Press P for photo mode, frame each subject and capture it');
        break;
      }
      case 'investigate': {
        const clues = (d.clues ?? []).map(({ at }) => {
          const [x, z] = this.freeSpot(at[0], at[1]);
          const m = new THREE.Mesh(clueGeo, this.clueMat);
          m.position.set(x, this.host.ctx.world.groundAt(x, z, terrainHeight(x, z) + 2) + 1.1, z);
          this.group.add(m);
          run.objects.push(m);
          this.beacon(run, x, z, 0.25, 18);
          return { mesh: m, found: false };
        });
        run.case = { clues, suspects: [] };
        this.host.toast('Find the clues, walk up to each glowing mark to examine it');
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

  /**
   * A photo was taken (F16): tick off every subject that is well framed —
   * near the middle of the picture, close enough, not hidden behind a
   * building — and in the right light or weather.
   */
  onPhoto(camera: THREE.Camera, cond: { night: boolean; snow: boolean; animals(species: string): THREE.Vector3[] }): void {
    const run = this.active;
    if (!run || run.def.type !== 'photo' || !run.shots) return;
    const d = run.def;
    const w = this.host.ctx.world;
    const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const framed = (p: THREE.Vector3, range: number): boolean => {
      const dist = p.distanceTo(eye);
      if (dist > range) return false;
      const ndc = p.clone().project(camera);
      if (ndc.z > 1 || Math.abs(ndc.x) > 0.65 || Math.abs(ndc.y) > 0.65) return false;
      // Line of sight: walk the ray and stop short of the subject itself.
      const steps = Math.min(120, Math.ceil(dist / 1.5));
      for (let k = 1; k < steps - 3; k++) {
        const q = eye.clone().lerp(p, k / steps);
        if (q.y < terrainHeight(q.x, q.z) - 0.5 || w.colliders.pointInside(q)) return false;
      }
      return true;
    };
    let got = 0;
    d.shots!.forEach((s, i) => {
      if (run.shots![i]) return;
      if (s.when === 'night' && !cond.night) return;
      if (s.when === 'snow' && !cond.snow) return;
      const range = s.range ?? (s.animal ? 45 : 160);
      const pts = s.animal ? cond.animals(s.animal) : s.at ? [new THREE.Vector3(s.at[0], terrainHeight(s.at[0], s.at[1]) + (s.h ?? 3), s.at[1])] : [];
      if (pts.some((p) => framed(p, range))) {
        run.shots![i] = true;
        got++;
        this.host.toast(`📷 ${s.name}, a fine picture!`);
      }
    });
    if (!got) {
      const next = d.shots!.find((_, i) => !run.shots![i]);
      if (next) this.host.toast(next.when === 'night' && !cond.night ? `${next.name} needs to be shot at night` : next.when === 'snow' && !cond.snow ? `${next.name} needs snow` : `Not quite, get ${next.name} near the middle of the frame`);
    }
    if (run.shots.every(Boolean)) this.complete(run);
  }

  /** Nearest point to (x, z) not inside a building (clues and suspects must be reachable). */
  private freeSpot(x: number, z: number): [number, number] {
    const w = this.host.ctx.world;
    const free = (px: number, pz: number): boolean => !w.colliders.pointInside(new THREE.Vector3(px, terrainHeight(px, pz) + 1, pz));
    if (free(x, z)) return [x, z];
    for (let r = 1.5; r < 14; r += 1.5) for (let a = 0; a < 12; a++) {
      const px = x + Math.cos((a / 12) * Math.PI * 2) * r, pz = z + Math.sin((a / 12) * Math.PI * 2) * r;
      if (free(px, pz)) return [px, pz];
    }
    return [x, z];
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
    for (const o of [...run.objects, ...run.relics]) {
      this.group.remove(o);
      disposeTree(o);
    }
    run.objects = [];
    run.relics = [];
    for (const s of run.case?.suspects ?? []) {
      s.model.removeFrom(this.group);
      s.model.dispose();
    }
    run.case = undefined;
    this.accusing = null;
    this.dropEscort(run);
  }

  /** Settings › Troubleshooting › Restart current mission (H4): drop it so its giver offers it fresh. */
  resetActive(): string | null {
    const run = this.active;
    if (!run) return null;
    this.abandon(run, `${t(run.def.title)}: mission reset, talk to the giver to start it again`);
    return run.def.title;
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
    // Caravans pay for what arrived.
    const cargo = run.def.type === 'caravan' ? this.host.festival.cargo : 1;
    const shards = Math.round(r.shards * cargo);
    this.host.inventory.addShards(shards);
    if (r.item) this.host.inventory.add(r.item, 1);
    const item = r.item ? ITEMS[r.item] : undefined;
    this.host.banner('MISSION COMPLETE', `${t(run.def.title)}${cargo < 1 ? ` · ${Math.round(cargo * 100)}% of the cargo` : ''} · +${shards} ◆${item ? ` · ${item.icon} ${item.name}` : ''}`);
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
      if (this.away.has(n.def.id) || this.staged.has(n.def.id)) {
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
      // Villagers watch the player come up to them (P1).
      n.anim.lookAt = d < 9 ? LOOK.set(p.pos.x, p.pos.y + 1.5, p.pos.z) : null;
      n.model.update(n.anim, new THREE.Vector3(0, 0, 1), false);
    }
    const run = this.active;
    if (!run) return;
    const d = run.def;
    if (run.started && d.timeLimit) {
      run.timer -= dt;
      if (run.timer <= 0) {
        this.abandon(run, `Out of time, talk to the quest-giver to try “${d.title}” again`);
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
      case 'yeondeung':
      case 'defend':
      case 'caravan': {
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
      case 'investigate': {
        const cs = run.case;
        if (!cs) break;
        if (this.clueOpen > 0) {
          this.clueOpen -= dt;
          if (this.clueOpen <= 0) this.host.dialog(null);
        }
        cs.clues.forEach((c, i) => {
          c.mesh.rotation.y += dt * 1.5;
          if (c.found || c.mesh.position.distanceTo(p.pos.clone().setY(p.pos.y + 1)) > 2.6) return;
          c.found = true;
          c.mesh.visible = false;
          this.host.ctx.audio.pickup();
          this.host.ctx.effects.shardBurst(c.mesh.position, 12, 3, 0x8fd8ff);
          this.host.dialog(`<div class="dlg-name">Clue ${cs.clues.filter((x) => x.found).length} of ${cs.clues.length}<span>${d.title}</span></div><p>${d.clues![i].text}</p>`);
          this.clueOpen = 7;
        });
        if (cs.suspects.length === 0 && cs.clues.every((c) => c.found)) {
          for (const s of d.suspects ?? []) {
            const [x, z] = this.freeSpot(s.at[0], s.at[1]);
            const model = new HeroModel(s.look);
            model.freeze();
            model.rig.socketL.visible = false;
            model.addTo(this.group);
            const pos = new THREE.Vector3(x, terrainHeight(x, z), z);
            model.root.position.copy(pos);
            // A pale-blue mark over each suspect's head, like the clues.
            const mark = new THREE.Mesh(clueGeo, this.clueMat);
            mark.position.y = 2.5;
            mark.scale.setScalar(0.7);
            model.root.add(mark);
            cs.suspects.push({ model, anim: defaultAnimInput(terrainHeight), pos });
          }
          this.host.banner('ALL CLUES FOUND', 'Question the suspects, then accuse the one who did it');
        }
        for (const s of cs.suspects) {
          const dx = p.pos.x - s.pos.x, dz = p.pos.z - s.pos.z;
          const yaw = Math.atan2(dx, dz);
          s.model.root.rotation.y = yaw;
          s.anim.dt = dt;
          s.anim.speed = 0;
          s.model.update(s.anim, new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), false);
        }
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
      case 'skyrace': {
        const flying = p.vehicle?.spec.kind === 'monara' && p.vehicle.airborne;
        if (!run.started && flying) {
          run.started = true;
          this.host.toast('Fly! The clock is running');
        }
        const ring = run.objects[run.progress] as THREE.Mesh | undefined;
        if (!ring) break;
        ring.rotation.z += dt * 0.6;
        if (flying && ring.position.distanceTo(p.pos) < 8) {
          run.progress++;
          ring.visible = false;
          this.host.ctx.audio.pickup();
          this.host.ctx.effects.shardBurst(ring.position, 20, 6, 0xf2c22e);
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
          this.host.toast('The clock is running, drive!');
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
      case 'defend':
      case 'caravan':
        return this.host.festival.objective();
      case 'relics': {
        const nearest = run.relics[0];
        return { text: `${t(d.objective)} (${run.progress}/${d.count ?? 5})`, target: nearest ? [nearest.position.x, nearest.position.z] : null };
      }
      case 'race': {
        const ring = run.objects[run.progress];
        return { text: `${t(d.objective)} (${run.progress}/${d.points.length})${timer}`, target: ring ? [ring.position.x, ring.position.z] : null };
      }
      case 'delivery':
        return { text: `${run.started ? t(d.objective) : 'Get into a vehicle'}${timer}`, target: run.started ? d.points[1] : d.points[0] };
      case 'courier':
        return { text: `${t(d.objective)}${timer}`, target: d.points[1] };
      case 'rooftop': {
        const ring = run.objects[run.progress];
        return { text: `${t(d.objective)} (${run.progress}/${d.points.length})${timer}`, target: ring ? [ring.position.x, ring.position.z] : null };
      }
      case 'escort':
        return { text: `${t(d.objective)}${timer}`, target: d.points[1] };
      case 'photo': {
        const i = run.shots?.findIndex((x) => !x) ?? -1;
        const s = i >= 0 ? d.shots![i] : null;
        const when = s?.when === 'night' ? ' (at night)' : s?.when === 'snow' ? ' (in snow)' : '';
        return { text: `${t(d.objective)} · ${run.shots?.filter(Boolean).length ?? 0}/${d.shots?.length ?? 0}${s ? ` · next: ${t(s.name)}${when}` : ''}`, target: s?.at && Math.hypot(s.at[0], s.at[1]) < 500 ? s.at : null };
      }
      case 'investigate': {
        const cs = run.case;
        if (!cs) return { text: t(d.objective), target: null };
        if (!cs.suspects.length) {
          const next = cs.clues.find((c) => !c.found);
          return { text: `${t(d.objective)} · clues ${cs.clues.filter((c) => c.found).length}/${cs.clues.length}`, target: next ? [next.mesh.position.x, next.mesh.position.z] : null };
        }
        const pp = this.host.player.pos;
        const near = [...cs.suspects].sort((a, b) => a.pos.distanceTo(pp) - b.pos.distanceTo(pp))[0];
        return { text: `Question the suspects and accuse the culprit (${cs.suspects.length} suspects)`, target: [near.pos.x, near.pos.z] };
      }
      case 'regatta': {
        const ring = run.objects[run.progress];
        return { text: `${run.started ? t(d.objective) : 'Take a boat'} (${run.progress}/${d.points.length})${timer}`, target: ring ? [ring.position.x, ring.position.z] : null };
      }
      case 'skyrace': {
        const ring = run.objects[run.progress];
        return { text: `${run.started ? t(d.objective) : 'Take the Dandu Monara into the air'} (${run.progress}/${d.points.length})${timer}`, target: ring ? [ring.position.x, ring.position.z] : null };
      }
      default:
        return { text: t(d.objective), target: d.points[0] };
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
        title: t(r.def.title),
        detail: r.status === 'done' ? t(r.def.done) : r.status === 'active' ? t(r.def.objective) : `${giver}: “${t(r.def.pitch)}”`,
        state: r.status === 'done' ? 'done' : r.status === 'active' ? 'active' : 'open',
        kind: t(MISSION_TYPE_NAMES[r.def.type] ?? r.def.type),
        reward: `${r.def.reward.shards} ◆${item ? ` + ${t(item.name)}` : ''}`,
      };
    });
  }

  clear(): void {
    for (const r of this.runs.values()) this.cleanup(r);
    this.runs.clear();
    if (this.props) {
      this.props.clear();
      this.props.group.removeFromParent();
      this.props = null;
    }
    for (const n of this.npcs) {
      n.model.removeFrom(this.group);
      n.model.dispose();
      this.group.remove(n.marker);
      disposeTree(n.marker);
    }
    this.npcs = [];
    this.activeId = null;
    this.talkingTo = null;
    this.host.dialog(null);
  }
}

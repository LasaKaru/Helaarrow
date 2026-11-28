import * as THREE from 'three';
import { HeroModel } from '../characters/HeroModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { civilianLook } from '../../shared/civilians';
import { POSE } from '../../shared/emotes';
import { dampAngle } from '../core/math';
import { FRIEND, NEW_PROGRESS, canGift, cityRegulars, fill, nextBeat, parseProgress, regularSpot, type Progress, type Regular, type SpotKind } from '../../shared/regulars';
import type { CityInfo } from '../world/City';
import { t } from '../i18n';

const LOOK = new THREE.Vector3();
const KEY = 'helarrow.regulars.v1';

export interface RegularsHost {
  groundAt(x: number, z: number): number;
  playerPos(): THREE.Vector3;
  resolve(pos: THREE.Vector3): void;
  dialog(html: string | null): void;
  toast(text: string): void;
  /** The last chapter's gift: shards, and the city's good opinion. */
  reward(shards: number): void;
  dayPhase(): number | null;
  day(): number;
  /** Friendship (X7): whether the player has a gift to give, taking it, and the land thinking better of you. */
  has(item: string): boolean;
  take(item: string): void;
  befriend(): void;
}

interface Person {
  reg: Regular;
  model: HeroModel;
  anim: AnimInput;
  pos: THREE.Vector3;
  yaw: number;
  speed: number;
  /** Their own stall, bench, plaza corner and door. */
  spots: Record<Exclude<SpotKind, 'home'>, { x: number; z: number; yaw: number }>;
  want: SpotKind;
  /** Street-graph nodes still to walk, then the spot itself. */
  path: number[];
  inside: boolean;
  bubble: THREE.Sprite;
}

const WALK = 1.25;

/** A speech-bubble marker drawn once and shared. */
function bubbleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#efede6';
  g.strokeStyle = '#111';
  g.lineWidth = 5;
  g.beginPath();
  g.ellipse(32, 28, 24, 19, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(22, 43);
  g.lineTo(16, 58);
  g.lineTo(32, 46);
  g.fill();
  g.stroke();
  g.fillStyle = '#e0102f';
  for (const x of [20, 32, 44]) { g.beginPath(); g.arc(x, 28, 4, 0, Math.PI * 2); g.fill(); }
  return new THREE.CanvasTexture(c);
}

/**
 * Named regulars (G9): three people per secret city who keep a daily
 * routine along the streets and tell a story a chapter at a time. A speech
 * bubble floats over anyone with a new chapter for you.
 */
export class Regulars {
  readonly group = new THREE.Group();
  private people: Person[] = [];
  private city: CityInfo | null = null;
  private adj: number[][] = [];
  private progress: Record<string, Progress> = {};
  private talking: Person | null = null;
  private readonly bubbleMat: THREE.SpriteMaterial;

  constructor(private readonly host: RegularsHost) {
    try {
      this.progress = parseProgress(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
    } catch {
      this.progress = {};
    }
    this.bubbleMat = new THREE.SpriteMaterial({ map: bubbleTexture(), depthTest: true, transparent: true, alphaTest: 0.5 });
  }

  /** Everyone's name, role, where they are and how their story stands (tests, journal). */
  list(): { id: string; name: string; title: string; x: number; z: number; inside: boolean; heard: number; of: number; beat: string }[] {
    const day = this.host.day();
    return this.people.map((p) => ({
      id: p.reg.id, name: p.reg.name, title: p.reg.def.title, x: p.pos.x, z: p.pos.z, inside: p.inside,
      heard: this.prog(p.reg.id).heard, of: p.reg.def.chapters.length, beat: nextBeat(p.reg.def, this.prog(p.reg.id), day).kind,
    }));
  }

  private prog(id: string): Progress {
    return (this.progress[id] ??= { ...NEW_PROGRESS });
  }

  private save(): void {
    try { localStorage.setItem(KEY, JSON.stringify(this.progress)); } catch { /* private window */ }
  }

  /** `lost`: regulars (by index) your story choices cost this city (D4) — they are not there. */
  load(city: CityInfo, seed: number, lost: readonly number[] = []): void {
    this.clear();
    if (city.nodes.length < 2) return;
    this.city = city;
    this.adj = Array.from({ length: city.nodes.length }, () => [] as number[]);
    for (const [a, b] of city.edges) {
      if (a === b || !this.adj[a] || !this.adj[b]) continue;
      this.adj[a].push(b);
      this.adj[b].push(a);
    }
    const regs = cityRegulars(city.def.key, city.def.style, seed);
    const pick = (kind: string, k: number): { x: number; z: number; yaw: number } => {
      const list = city.spots.filter((s) => s.kind === kind);
      const fall = city.spots.length ? city.spots : [{ x: city.def.x, z: city.def.z, yaw: 0, kind: 'plaza' as const }];
      const s = (list.length ? list : fall)[(seed + k * 7) % (list.length || fall.length)];
      // Beside a stall (clear of its roof and its queue) and in front of a door.
      const fwd = kind === 'stall' ? 1 : kind === 'door' ? 1.6 : 0, side = kind === 'stall' ? 2.6 : 0;
      return { x: s.x + Math.sin(s.yaw) * fwd + Math.cos(s.yaw) * side, z: s.z + Math.cos(s.yaw) * fwd - Math.sin(s.yaw) * side, yaw: s.yaw };
    };
    regs.forEach((reg, k) => {
      if (lost.includes(k)) return;
      const civ = civilianLook(city.def.style, seed * 3 + 4000 + k * 101);
      // The street musician wears the musician model.
      const look = reg.def.role === 'musician' ? { ...civ.look, model: 'musician' as const } : civ.look;
      const model = new HeroModel(look);
      model.rig.cullable = true;
      model.freeze();
      model.rig.socketL.visible = false;
      model.addTo(this.group);
      const spots = { stall: pick('stall', k), bench: pick('bench', k + 1), plaza: pick('plaza', k + 2), door: pick('door', k + 3) };
      const want = regularSpot(reg.def, this.host.dayPhase());
      const at = want === 'home' ? spots.door : spots[want];
      const bubble = new THREE.Sprite(this.bubbleMat);
      bubble.scale.set(0.7, 0.7, 0.7);
      this.group.add(bubble);
      this.people.push({
        reg, model, anim: defaultAnimInput(this.host.groundAt), pos: new THREE.Vector3(at.x, this.host.groundAt(at.x, at.z), at.z), yaw: at.yaw, speed: 0,
        spots, want, path: [], inside: want === 'home', bubble,
      });
    });
  }

  clear(): void {
    for (const p of this.people) {
      p.model.removeFrom(this.group);
      p.model.dispose();
      this.group.remove(p.bubble);
    }
    this.people = [];
    this.city = null;
    if (this.talking) this.host.dialog(null);
    this.talking = null;
  }

  /** A Yaksha banished anywhere in this land: counts toward whatever the regulars asked. */
  onKill(): void {
    for (const p of this.people) {
      const pr = this.prog(p.reg.id);
      if (pr.heard > 0 && pr.heard < p.reg.def.chapters.length && p.reg.def.chapters[pr.heard - 1].need?.kills) pr.kills++;
    }
    this.save();
  }

  /** Townsfolk freed from a raid's cages. */
  onRescue(n: number): void {
    for (const p of this.people) {
      const pr = this.prog(p.reg.id);
      if (pr.heard > 0 && pr.heard < p.reg.def.chapters.length && p.reg.def.chapters[pr.heard - 1].need?.rescues) pr.rescues += n;
    }
    this.save();
  }

  interact(pressed: boolean, key: string): string | null {
    const me = this.host.playerPos();
    let near: Person | null = null, nd = 2.8;
    for (const p of this.people) {
      const d = Math.hypot(p.pos.x - me.x, p.pos.z - me.z);
      if (!p.inside && d < nd) { nd = d; near = p; }
    }
    if (this.talking && this.talking !== near) {
      this.talking = null;
      this.host.dialog(null);
    }
    if (!near) return null;
    const reg = near.reg, def = reg.def, city = this.city?.def.name ?? '';
    if (this.talking === near) {
      // While you talk you can give a cup of tea, one a day (X7).
      const pg = this.prog(reg.id);
      const gift = canGift(pg, this.host.day(), this.host.has(FRIEND.item));
      if (pressed && gift) {
        this.host.take(FRIEND.item);
        pg.gifts++;
        pg.giftDay = this.host.day();
        this.host.befriend();
        this.host.toast(`${def.icon} ${reg.name} · ${t('Thank you, I won’t forget this')}`);
        if (pg.gifts >= FRIEND.max) {
          this.host.reward(FRIEND.reward);
          this.host.toast(`💛 ${reg.name} · ${t('A true friend')} · +${FRIEND.reward} ◆`);
        }
        this.save();
        return null;
      }
      if (pressed) {
        this.talking = null;
        this.host.dialog(null);
        return null;
      }
      return gift ? `<b>[${key}]</b> Give a cup of tea · walk away to leave` : `<b>[${key}]</b> Goodbye · walk away to leave`;
    }
    const pr = this.prog(reg.id);
    const beat = nextBeat(def, pr, this.host.day());
    if (!pressed) return `<b>[${key}]</b> Talk to ${reg.name}, ${def.title}${beat.kind === 'chapter' ? ' 💬' : ''}`;
    this.talking = near;
    let body: string, foot: string;
    if (beat.kind === 'chapter') {
      body = fill(t(def.chapters[beat.index].text), reg.name, t(city));
      pr.heard = beat.index + 1;
      pr.day = this.host.day();
      pr.kills = 0;
      pr.rescues = 0;
      const need = def.chapters[beat.index].need;
      if (pr.heard >= def.chapters.length) {
        foot = `🎁 ${fill(t(def.gift.text), reg.name, t(city))} · +${def.gift.shards} ◆`;
        this.host.reward(def.gift.shards);
        this.host.toast(`${def.icon} ${reg.name}’s story is complete`);
      } else foot = need?.kills ? `Banish ${need.kills} Yakshas, then come back` : need?.rescues ? `Rescue ${need.rescues} townsfolk from a raid, then come back` : 'Come back tomorrow for more';
      this.save();
    } else if (beat.kind === 'need') {
      body = `Still out there, are they? Go on, I’ll be here.`;
      foot = beat.text;
    } else if (beat.kind === 'tomorrow') {
      body = `Come back tomorrow, I’ll have more to tell you.`;
      foot = `Chapter ${pr.heard} of ${def.chapters.length}`;
    } else {
      body = `Ah, it’s you! {city} hasn’t forgotten what you did.`.replace('{city}', city);
      foot = 'Their story is complete';
    }
    this.host.dialog(`<div class="dlg-name">${reg.name}<span>${def.icon} ${def.title}</span></div><p>${body}</p><div class="dlg-reward">${foot}</div>`);
    return null;
  }

  update(dt: number, camera: THREE.Vector3, player: THREE.Vector3 = camera): void {
    const city = this.city;
    if (!city) return;
    const me = this.host.playerPos();
    const phase = this.host.dayPhase();
    const day = this.host.day();
    for (const p of this.people) {
      const want = regularSpot(p.reg.def, phase);
      if (want !== p.want) {
        p.want = want;
        p.path = this.route(p.pos.x, p.pos.z, want === 'home' ? p.spots.door : p.spots[want]);
        p.inside = false;
      }
      const goal = want === 'home' ? p.spots.door : p.spots[want];
      const talking = this.talking === p;
      let tx = goal.x, tz = goal.z;
      if (p.path.length) {
        const n = city.nodes[p.path[0]];
        tx = n[0];
        tz = n[1];
      }
      const dx = tx - p.pos.x, dz = tz - p.pos.z, d = Math.hypot(dx, dz);
      const moving = !talking && !p.inside && d > 0.4;
      if (!talking && !p.inside && d <= 0.4) {
        if (p.path.length) p.path.shift();
        else if (want === 'home') p.inside = true;
      }
      if (moving) p.yaw = dampAngle(p.yaw, Math.atan2(dx, dz), 8, dt);
      else if (talking) p.yaw = dampAngle(p.yaw, Math.atan2(me.x - p.pos.x, me.z - p.pos.z), 6, dt);
      else p.yaw = dampAngle(p.yaw, goal.yaw, 3, dt);
      p.speed += ((moving ? WALK : 0) - p.speed) * Math.min(1, dt * 5);
      p.pos.x += Math.sin(p.yaw) * p.speed * dt;
      p.pos.z += Math.cos(p.yaw) * p.speed * dt;
      this.host.resolve(p.pos);
      p.pos.y = this.host.groundAt(p.pos.x, p.pos.z);
      const show = !p.inside && p.pos.distanceTo(camera) < 90;
      p.model.setVisible(show);
      const fresh = nextBeat(p.reg.def, this.prog(p.reg.id), day).kind === 'chapter';
      p.bubble.visible = show && fresh && !talking;
      p.bubble.position.set(p.pos.x, p.pos.y + 2.35 + Math.sin(performance.now() / 400) * 0.05, p.pos.z);
      if (!show) continue;
      const a = p.anim;
      a.dt = dt;
      a.speed = p.speed;
      a.moveX = 0;
      a.moveZ = 1;
      a.grounded = true;
      a.lookYaw = 0;
      // They glance at the player passing close (P1).
      a.lookAt = p.pos.distanceToSquared(player) < 49 ? LOOK.set(player.x, player.y + 1.5, player.z) : null;
      const pose = talking ? POSE.talk : moving ? -1 : want === 'bench' ? POSE.lean : p.reg.def.role === 'musician' ? POSE.cheer : want === 'stall' ? POSE.talk : POSE.lookout;
      if (a.emote !== pose) { a.emote = pose; a.emoteT = 0; } else a.emoteT += dt;
      p.model.root.position.copy(p.pos);
      p.model.root.rotation.y = p.yaw;
      p.model.update(a, new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw)), false);
    }
  }

  /** Shortest street route (by hops) from near a point to the node nearest a goal. */
  private route(x: number, z: number, goal: { x: number; z: number }): number[] {
    const nodes = this.city!.nodes;
    const nearest = (px: number, pz: number): number => nodes.reduce((b, n, i) => (Math.hypot(n[0] - px, n[1] - pz) < Math.hypot(nodes[b][0] - px, nodes[b][1] - pz) ? i : b), 0);
    const from = nearest(x, z), to = nearest(goal.x, goal.z);
    const prev = new Array<number>(nodes.length).fill(-2);
    prev[from] = -1;
    const q = [from];
    while (q.length) {
      const a = q.shift()!;
      if (a === to) break;
      for (const b of this.adj[a]) if (prev[b] === -2) { prev[b] = a; q.push(b); }
    }
    if (prev[to] === -2) return [];
    const path: number[] = [];
    for (let n = to; n !== -1; n = prev[n]) path.unshift(n);
    return path;
  }
}

import * as THREE from 'three';
import { toon } from '../render/Materials';
import {
  BREED, GEAR, NEW_HUSBANDRY, TRAITS, canTrain, coatFrom, houndBite, houndName, houndNose, houndPace, isGearId, mountStats, nextGear,
  offspring, parseHusbandry, trainCost, trainTarget, wildStats, type GearId, type Hound, type HusbandryState, type Species, type Stats,
} from '../../shared/breeding';
import { KEEP, workPos } from '../../shared/stronghold';
import { COATS, TAME, mountName, type StableMount, type WildKind } from '../../shared/taming';
import { ITEMS } from '../../shared/items';
import type { ZoneId } from '../../shared/zones';
import { t } from '../i18n';

const KEY = 'helarrow.husbandry.v1';

type Pen = 'stables' | 'kennel';
type Action = 'heel' | 'train' | 'gear' | 'breed';

export interface HusbandryHost {
  zone(): ZoneId;
  playerPos(): THREE.Vector3;
  canAct(): boolean;
  groundAt(x: number, z: number): number;
  /** The keep's stables or kennel stands and is not wrecked. */
  working(pen: Pen): boolean;
  day(): number;
  shards(): number;
  spend(n: number): boolean;
  count(id: string): number;
  remove(id: string, n: number): void;
  toast(text: string): void;
  banner(title: string, sub: string): void;
  sound(kind: 'build' | 'coin' | 'click'): void;
  /** Your stable (tamed and bred mounts), the one you last whistled, saving it, and retuning the one that is out. */
  stable(): StableMount[];
  current(): StableMount | null;
  saveStable(): void;
  retune(): void;
  /** Make the dog your companion (your hunting dog follows you as it). */
  useDog(): void;
}

interface Post {
  pen: Pen;
  action: Action;
  x: number;
  z: number;
  mesh: THREE.Group;
}

/**
 * Horses and hunting dogs (Phase 10, X10). Posts in front of your keep's
 * stables and kennel: train an animal once a day, fit the gear you bought,
 * breed two of a kind (the young arrive a couple of days later), and at the
 * kennel choose which hound follows you. Hounds and gear are saved here;
 * mounts' traits live with the stable in Taming.
 */
export class Husbandry {
  readonly group = new THREE.Group();
  private data: HusbandryState = parseHusbandry(null);
  private posts: Post[] = [];
  private waiting = new Set<Species>();

  constructor(private readonly host: HusbandryHost) {
    try {
      this.data = parseHusbandry(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      this.data = { ...NEW_HUSBANDRY, hounds: [], owned: [], expecting: [] };
    }
  }

  private save(): void {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* private window */ }
  }

  /** Hounds, gear and births (tests). */
  get state(): Readonly<HusbandryState> {
    return this.data;
  }

  /** Your hunting dog, if you have one: its name and what its traits do. */
  hound(): { name: string; sense: number; speed: number; bite: number } | null {
    const h = this.data.hounds[this.data.chosen];
    if (!h) return null;
    return { name: h.name, sense: houndNose(h.stats, h.gear), speed: houndPace(h.stats, h.gear).speed, bite: houndBite(h.stats, h.gear) };
  }

  /** How far your hunting dog can be sent (m), or null for plain Bandit. */
  houndRange(): number | null {
    const h = this.data.hounds[this.data.chosen];
    return h ? houndPace(h.stats, h.gear).range : null;
  }

  load(zone: ZoneId): void {
    for (const p of this.posts) p.mesh.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    this.group.clear();
    this.posts = [];
    if (zone !== KEEP.zone) return;
    const layout: [Pen, Action[]][] = [['stables', ['train', 'gear', 'breed']], ['kennel', ['heel', 'train', 'gear', 'breed']]];
    for (const [pen, actions] of layout) {
      const w = workPos(pen);
      const c = Math.cos(w.yaw), s = Math.sin(w.yaw);
      const span = pen === 'kennel' ? 1.6 : 1.8, front = pen === 'kennel' ? 2.5 : 2.7;
      actions.forEach((action, i) => {
        const lx = (i - (actions.length - 1) / 2) * span;
        const x = w.x + lx * c + front * s, z = w.z - lx * s + front * c;
        const mesh = this.buildPost(action);
        mesh.position.set(x, this.host.groundAt(x, z), z);
        mesh.rotation.y = w.yaw;
        this.group.add(mesh);
        this.posts.push({ pen, action, x, z, mesh });
      });
    }
    this.refresh();
  }

  private refresh(): void {
    for (const p of this.posts) p.mesh.visible = this.host.working(p.pen);
  }

  update(): void {
    if (!this.posts.length) return;
    this.refresh();
    // Births happen when you come home to see them.
    const p = this.host.playerPos();
    if (Math.hypot(p.x - KEEP.x, p.z - KEEP.z) > KEEP.near) return;
    const day = this.host.day();
    for (const preg of this.data.expecting.slice()) {
      if (preg.due > day) continue;
      if (!this.host.working(preg.species === 'hound' ? 'kennel' : 'stables')) continue;
      if (!this.birth(preg.species, preg.stats, preg.coat, preg.color, day)) {
        if (!this.waiting.has(preg.species)) this.host.toast(t('No room for the newborn — it waits until there is'));
        this.waiting.add(preg.species);
        continue;
      }
      this.waiting.delete(preg.species);
      this.data.expecting = this.data.expecting.filter((x) => x !== preg);
      this.save();
    }
  }

  private birth(species: Species, stats: Stats, coat: string, color: number, day: number): boolean {
    if (species === 'hound') {
      if (this.data.hounds.length >= BREED.kennel) return false;
      const name = houndName(day * 7 + this.data.hounds.length, this.data.hounds.map((h) => h.name));
      this.data.hounds.push({ name, stats, gear: null });
      this.host.banner(t('A pup is born!'), `${name} · ${this.traitLine('hound', stats)}`);
    } else {
      const stable = this.host.stable();
      if (stable.length >= TAME.foals) return false;
      // Each mount's coat colour must differ a little: it is part of the mount's id.
      let c = color;
      for (let k = 1; stable.some((m) => m.color === c) && k < 64; k++) c = (color & 0xfcfcfc) | ((k & 3) << 16) | ((k >> 2 & 3) << 8) | (k >> 4 & 3);
      const name = mountName(species, day * 13 + stable.length, stable.map((m) => m.name));
      stable.push({ kind: species, color: c, coat, name, from: KEEP.zone, stats });
      this.host.saveStable();
      this.host.banner(t('A foal is born!'), `${name} · ${coat} · ${this.traitLine(species, stats)}`);
    }
    this.host.sound('build');
    return true;
  }

  private traitLine(species: Species, s: Stats): string {
    return TRAITS[species].map((n, k) => `${t(n)} ${s[k]}`).join(' · ');
  }

  interact(pressed: boolean, key: string): string | null {
    if (!this.posts.length || !this.host.canAct()) return null;
    const p = this.host.playerPos();
    let post: Post | null = null;
    let best: number = BREED.reach;
    for (const q of this.posts) {
      if (!q.mesh.visible) continue;
      const d = Math.hypot(p.x - q.x, p.z - q.z);
      if (d < best) {
        best = d;
        post = q;
      }
    }
    if (!post) return null;
    return post.pen === 'stables' ? this.atStables(post.action, pressed, key) : this.atKennel(post.action, pressed, key);
  }

  // --- The stables ---------------------------------------------------------------------------
  private atStables(action: Action, pressed: boolean, key: string): string | null {
    const m = this.host.current();
    if (action === 'breed') return this.breedMount(m, pressed, key);
    if (!m) return `🐎 ${t('Whistle for a mount to work with it here')}`;
    const stats = mountStats(m);
    if (action === 'train') {
      const r = this.train(m.name, m.kind, stats, m.trained, pressed, key);
      if (r.done) {
        m.stats = stats;
        m.trained = this.host.day();
        this.host.saveStable();
        this.host.retune();
      }
      return r.prompt;
    }
    const worn = isGearId(m.gear) ? m.gear : null;
    const r = this.fit('mount', m.name, worn, pressed, key);
    if (r.done !== undefined) {
      if (r.done) m.gear = r.done;
      else delete m.gear;
      this.host.saveStable();
      this.host.retune();
    }
    return r.prompt;
  }

  private breedMount(m: StableMount | null, pressed: boolean, key: string): string | null {
    const due = this.data.expecting.find((x) => x.species !== 'hound');
    if (due) return `🐴 ${t('A foal is on the way')} · ${t('due in')} ${Math.max(0, due.due - this.host.day())} ${t('days')}`;
    const stable = this.host.stable();
    if (!m) return `🐎 ${t('Whistle for a mount to work with it here')}`;
    const mate = stable.find((x) => x !== m && x.kind === m.kind);
    if (!mate) return `🐴 ${t('You need two of a kind to breed')}`;
    if (stable.length >= TAME.foals) return `🐴 ${t('Your stable is full')} (${TAME.foals})`;
    const seed = this.host.day() * 977 + stable.length * 31 + m.color;
    const pick = coatFrom(seed);
    const rare = COATS[m.kind as WildKind][COATS[m.kind as WildKind].length - 1];
    const [coat, color] = pick === 2 ? [rare[0], rare[1]] : pick === 0 ? [m.coat, m.color] : [mate.coat, mate.color];
    return this.breed(m.kind, `${m.name} × ${mate.name}`, offspring(mountStats(m), mountStats(mate), seed), coat, color, pressed, key, '🐴');
  }

  // --- The kennel ----------------------------------------------------------------------------
  private atKennel(action: Action, pressed: boolean, key: string): string | null {
    const d = this.data;
    if (action === 'heel') {
      if (!d.hounds.length) {
        if (d.pup) return `🐕 ${t('The kennel is empty')}`;
        if (pressed) {
          const stats = wildStats(this.host.day() * 17 + 5);
          const name = houndName(this.host.day() + 3, []);
          d.hounds.push({ name, stats, gear: null });
          d.pup = true;
          d.chosen = 0;
          this.host.useDog();
          this.host.banner(t('The kennel’s first pup is yours'), `${name} · ${this.traitLine('hound', stats)}`);
          this.host.sound('build');
          this.save();
          return null;
        }
        return `<b>[${key}]</b> 🐕 ${t('Take a pup from the kennel')}`;
      }
      const cur = d.hounds[d.chosen];
      const next = d.hounds.length > 1 ? (d.chosen + 1) % d.hounds.length : d.chosen;
      if (pressed) {
        d.chosen = next;
        this.host.useDog();
        const h = d.hounds[next];
        this.host.toast(`🐕 ${h.name} ${t('is your hunting dog')} · ${this.traitLine('hound', h.stats)}`);
        this.host.sound('click');
        this.save();
        return null;
      }
      return `<b>[${key}]</b> 🐕 ${t('Call to heel as your hunting dog')}: ${d.hounds[next].name} (${next + 1}/${d.hounds.length}) · ${cur.name}: ${this.traitLine('hound', cur.stats)}`;
    }
    if (action === 'breed') {
      const due = d.expecting.find((x) => x.species === 'hound');
      if (due) return `🐶 ${t('A pup is on the way')} · ${t('due in')} ${Math.max(0, due.due - this.host.day())} ${t('days')}`;
      const h = d.hounds[d.chosen];
      const mate = d.hounds.find((x) => x !== h);
      if (!h || !mate) return `🐶 ${t('You need two of a kind to breed')}`;
      if (d.hounds.length >= BREED.kennel) return `🐶 ${t('Your kennel is full')} (${BREED.kennel})`;
      const seed = this.host.day() * 613 + d.hounds.length * 17;
      return this.breed('hound', `${h.name} × ${mate.name}`, offspring(h.stats, mate.stats, seed), '', 0, pressed, key, '🐶');
    }
    const h = d.hounds[d.chosen];
    if (!h) return `🐕 ${t('The kennel is empty')}`;
    if (action === 'train') {
      const r = this.train(h.name, 'hound', h.stats, h.trained, pressed, key);
      if (r.done) {
        h.trained = this.host.day();
        this.save();
      }
      return r.prompt;
    }
    const r = this.fit('hound', h.name, h.gear, pressed, key);
    if (r.done !== undefined) {
      h.gear = r.done;
      this.save();
    }
    return r.prompt;
  }

  // --- Shared steps --------------------------------------------------------------------------
  /** Train the weakest trait by one (mutates `stats`); `done` when it happened. */
  private train(name: string, species: Species, stats: Stats, last: number | undefined, pressed: boolean, key: string): { prompt: string | null; done: boolean } {
    const k = trainTarget(stats);
    if (k < 0) return { prompt: `🏅 ${name} · ${t('Fully trained')} · ${this.traitLine(species, stats)}`, done: false };
    if (!canTrain(last, this.host.day())) return { prompt: `🏅 ${name} · ${t('Trained today — come back tomorrow')}`, done: false };
    const cost = trainCost(stats[k]);
    const label = `🏅 ${t('Train')} ${name}: ${t(TRAITS[species][k])} ${stats[k]} → ${stats[k] + 1} · ${cost} ◆`;
    if (this.host.shards() < cost) return { prompt: `${label} · ${t('still need')} ${cost - this.host.shards()} ◆`, done: false };
    if (!pressed) return { prompt: `<b>[${key}]</b> ${label}`, done: false };
    if (!this.host.spend(cost)) return { prompt: null, done: false };
    stats[k]++;
    this.host.toast(`🏅 ${name}: ${t(TRAITS[species][k])} ${stats[k]}`);
    this.host.sound('coin');
    return { prompt: null, done: true };
  }

  /** Offer the next piece of gear (buying it the first time); `done` is what it now wears, null for none, undefined if nothing changed. */
  private fit(kind: 'mount' | 'hound', name: string, worn: GearId | null, pressed: boolean, key: string): { prompt: string | null; done?: GearId | null } {
    const next = nextGear(kind, worn);
    if (!next) {
      if (!worn) return { prompt: null };
      if (pressed) return { prompt: null, done: null };
      return { prompt: `<b>[${key}]</b> ${t('Take off the gear')}: ${t(GEAR[worn].name)} (${name})` };
    }
    const g = GEAR[next];
    const owned = this.data.owned.includes(next);
    const label = `${g.icon} ${t('Fit')} ${t(g.name)} → ${name} · ${t(g.text)}`;
    if (!owned) {
      const cost = [`${g.cost.shards} ◆`, ...Object.entries(g.cost.mats).map(([id, n]) => `${n}× ${ITEMS[id]?.icon ?? ''} ${t(ITEMS[id]?.name ?? id)}`)].join(' · ');
      const short = Math.max(0, g.cost.shards - this.host.shards());
      const mats = Object.entries(g.cost.mats).filter(([id, n]) => this.host.count(id) < n).map(([id, n]) => `${n - this.host.count(id)} ${t(ITEMS[id]?.name ?? id)}`);
      if (short || mats.length) return { prompt: `${label} · ${cost} · ${t('still need')} ${[short ? `${short} ◆` : '', ...mats].filter(Boolean).join(', ')}` };
      if (!pressed) return { prompt: `<b>[${key}]</b> ${label} · ${cost}` };
      if (!this.host.spend(g.cost.shards)) return { prompt: null };
      for (const [id, n] of Object.entries(g.cost.mats)) this.host.remove(id, n);
      this.data.owned.push(next);
      this.save();
    } else if (!pressed) return { prompt: `<b>[${key}]</b> ${label}` };
    this.host.toast(`${g.icon} ${name}: ${t(g.name)}`);
    this.host.sound('click');
    return { prompt: null, done: next };
  }

  private breed(species: Species, pair: string, stats: Stats, coat: string, color: number, pressed: boolean, key: string, icon: string): string | null {
    const label = `${icon} ${t('Breed')} ${pair} · ${BREED.fee} ◆ · ${BREED.days} ${t('days')}`;
    if (this.host.shards() < BREED.fee) return `${label} · ${t('still need')} ${BREED.fee - this.host.shards()} ◆`;
    if (!pressed) return `<b>[${key}]</b> ${label}`;
    if (!this.host.spend(BREED.fee)) return null;
    this.data.expecting.push({ species, due: this.host.day() + BREED.days, stats, coat, color });
    this.host.toast(`${icon} ${t(species === 'hound' ? 'A pup is on the way' : 'A foal is on the way')} · ${t('due in')} ${BREED.days} ${t('days')}`);
    this.host.sound('coin');
    this.save();
    return null;
  }

  private buildPost(action: Action): THREE.Group {
    const g = new THREE.Group();
    const wood = toon(0x6a4a2e);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.3, 6), wood);
    post.position.y = 0.65;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.36, 0.05), toon({ heel: 0x4a7a3a, train: 0xc8a030, gear: 0x8a5a2a, breed: 0xb5121b }[action]));
    sign.position.y = 1.25;
    g.add(post, sign);
    if (action === 'gear') {
      // A saddle or collar hung on the rack.
      const peg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.3), toon(0x5a3420));
      peg.position.set(0, 0.85, 0.12);
      g.add(peg);
    } else if (action === 'breed') {
      const hay = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 0.45), toon(0xd8c070));
      hay.position.set(0.45, 0.18, 0.2);
      g.add(hay);
    }
    return g;
  }
}

export type { Hound };

import * as THREE from 'three';
import { HeroModel } from '../characters/HeroModel';
import { terrainHeight, type ZoneId } from '../../shared/terrain';
import { TALES, castVisible, parseTales, taleById, type TaleDef, type TaleOption, type TaleProgress, type TaleStep } from '../../shared/tales';

export interface TalesHost {
  zone(): ZoneId;
  playerPos(): THREE.Vector3;
  /** Tales run in the campaign, offline (they change nothing a partner would see). */
  allowed(): boolean;
  dialog(html: string | null): void;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  reward(shards: number, item?: string): void;
  /** Yakshas for an ambush; returns their ids. */
  spawn(x: number, z: number, count: number, brute: boolean): number[];
  alive(id: number): boolean;
  /** The two-way ending, through the story choice panel. */
  choose(c: { chapter: string; title: string; prompt: string; options: [TaleOption, TaleOption] }, pick: (o: TaleOption) => void): void;
  /** Translate a line. */
  t(text: string): string;
}

const KEY = 'helarrow.tales.v1';
const TALK = 2.8;

interface Figure {
  tale: TaleDef;
  idx: number;
  model: HeroModel;
  marker: THREE.Object3D;
}

/**
 * Tales (D5): hand-written side stories in the secret cities. A giver
 * stands in the street with a gold mark over them; talk to them to take it
 * on, then follow it step by step — talk, go, find, fight — to a choice at
 * the end. Progress is kept per tale.
 */
export class Tales {
  readonly group = new THREE.Group();
  private progress: Record<string, TaleProgress> = {};
  private figures: Figure[] = [];
  private pickup: THREE.Mesh | null = null;
  private ambush: { tale: string; ids: number[] } | null = null;
  private talking = false;
  private asking = false;
  /** The lines of a step that just began, shown for a while. */
  private lineT = 0;
  private zone: ZoneId | null = null;
  private readonly gold = new THREE.MeshBasicMaterial({ color: 0xf2c22e });
  private readonly blue = new THREE.MeshBasicMaterial({ color: 0x1e3bd6, transparent: true, opacity: 0.85 });

  constructor(private readonly host: TalesHost) {
    try {
      this.progress = parseTales(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      this.progress = {};
    }
  }

  /** Build this zone's tale-tellers (call on every zone load). */
  load(zone: ZoneId): void {
    this.zone = zone;
    this.ambush = null;
    this.pendingAsk = null;
    this.asking = false;
    this.rebuild();
  }

  private rebuild(): void {
    for (const f of this.figures) {
      f.model.removeFrom(this.group);
      f.model.dispose();
      this.group.remove(f.marker);
    }
    this.figures = [];
    if (this.pickup) this.group.remove(this.pickup);
    this.pickup = null;
    if (this.zone === null) return;
    for (const tale of TALES.filter((x) => x.zone === this.zone)) {
      const p = this.progress[tale.id];
      const told = !!p && p.step >= tale.steps.length;
      tale.cast.forEach((c, idx) => {
        if (!castVisible(c, p?.step ?? 0, told) || (!p && idx > 0 && c.from !== undefined)) return;
        const model = new HeroModel(c.look);
        model.freeze();
        model.rig.socketL.visible = false;
        model.addTo(this.group);
        const [x, z] = c.at;
        model.root.position.set(x, terrainHeight(x, z), z);
        model.root.rotation.y = c.yaw;
        const marker = new THREE.Group();
        const stem = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.16), this.gold);
        stem.position.y = 0.4;
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), this.gold);
        marker.add(stem, dot);
        marker.position.set(x, terrainHeight(x, z) + 2.4 * (c.look.height ?? 1), z);
        this.group.add(marker);
        this.figures.push({ tale, idx, model, marker });
      });
      // Something to pick up.
      const step = p && !told ? tale.steps[p.step] : null;
      if (step?.goal.kind === 'find') {
        const [x, z] = step.goal.at;
        this.pickup = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), this.blue);
        this.pickup.position.set(x, terrainHeight(x, z) + 0.7, z);
        this.group.add(this.pickup);
      }
    }
    this.refreshMarks();
  }

  /** Gold marks over whoever has something for you: givers of untold tales, and whoever the current step wants. */
  private refreshMarks(): void {
    for (const f of this.figures) {
      const p = this.progress[f.tale.id];
      const step = p && p.step < f.tale.steps.length ? f.tale.steps[p.step] : null;
      f.marker.visible = (!p && f.idx === 0) || (step?.goal.kind === 'talk' && step.goal.who === f.idx);
    }
  }

  private get(tale: TaleDef): TaleProgress | null {
    return this.progress[tale.id] ?? null;
  }

  private name(tale: TaleDef, who: number): string {
    return who < 0 ? '' : tale.cast[who].name;
  }

  /** The dialog box for a step's lines. */
  private say(tale: TaleDef, step: TaleStep, extra = ''): void {
    const who = this.name(tale, step.speaker);
    const head = who ? `<div class="dlg-name">${who}<span>${this.host.t(tale.title)}</span></div>` : `<div class="dlg-name">${this.host.t(tale.title)}</div>`;
    this.host.dialog(`${head}${step.lines.map((l) => `<p>${who ? '' : '<i>'}${this.host.t(l)}${who ? '' : '</i>'}</p>`).join('')}${extra}`);
  }

  /** The interact key near a teller or a find: returns the prompt to show (or null). */
  interact(pressed: boolean, key: string): string | null {
    if (!this.host.allowed() || this.asking) return this.close();
    const pp = this.host.playerPos();
    // Something to pick up.
    for (const tale of TALES.filter((x) => x.zone === this.zone)) {
      const p = this.get(tale);
      const step = p && p.step < tale.steps.length ? tale.steps[p.step] : null;
      if (step?.goal.kind === 'find' && Math.hypot(pp.x - step.goal.at[0], pp.z - step.goal.at[1]) < 2.2) {
        if (pressed) {
          this.host.toast(`${this.host.t('Found')}: ${this.host.t(step.goal.item)}`);
          this.advance(tale);
          return null;
        }
        return `<b>[${key}]</b> ${this.host.t('Pick up')} ${this.host.t(step.goal.item)}`;
      }
    }
    let near: Figure | null = null, best = TALK;
    for (const f of this.figures) {
      const d = Math.hypot(pp.x - f.model.root.position.x, pp.z - f.model.root.position.z);
      if (d < best) {
        best = d;
        near = f;
      }
    }
    if (!near) return this.lineT > 0 ? null : this.close();
    const tale = near.tale, p = this.get(tale), c = tale.cast[near.idx];
    // An untold tale: hear the giver out, then take it on.
    if (!p) {
      if (near.idx !== 0) return null;
      if (this.talking) {
        if (!pressed) return `<b>[${key}]</b> ${this.host.t('Take it on')} · ${this.host.t('walk away to leave it')}`;
        this.talking = false;
        this.host.dialog(null);
        this.progress[tale.id] = { step: 0, count: 0 };
        this.host.banner(`${this.host.t('TALE')} · ${this.host.t(tale.title).toUpperCase()}`, this.host.t(tale.steps[0].objective));
        this.save();
        this.rebuild();
        return null;
      }
      if (pressed) {
        this.talking = true;
        this.say(tale, tale.steps[0]);
        return null;
      }
      return `<b>[${key}]</b> ${this.host.t('Talk to')} ${c.name} · ${this.host.t('a tale to tell')}`;
    }
    const step = p.step < tale.steps.length ? tale.steps[p.step] : null;
    if (step?.goal.kind === 'talk' && step.goal.who === near.idx) {
      if (pressed) {
        this.advance(tale);
        return null;
      }
      return `<b>[${key}]</b> ${this.host.t('Talk to')} ${c.name}`;
    }
    if (pressed) {
      this.talking = true;
      const body = step ? `<p>${this.host.t(step.objective)}</p>` : `<p><i>${this.host.t('The tale is told.')}</i></p>`;
      this.host.dialog(`<div class="dlg-name">${c.name}<span>${this.host.t(c.role)}</span></div>${body}`);
      return null;
    }
    return this.talking ? null : `<b>[${key}]</b> ${this.host.t('Talk to')} ${c.name}`;
  }

  private close(): null {
    if (this.talking) {
      this.talking = false;
      this.host.dialog(null);
    }
    return null;
  }

  /** The current step is done: on to the next, saying its lines. */
  private advance(tale: TaleDef): void {
    const p = this.get(tale);
    if (!p) return;
    p.step++;
    p.count = 0;
    this.ambush = null;
    const step = tale.steps[p.step];
    if (step) {
      this.say(tale, step);
      this.talking = false;
      this.lineT = 6 + step.lines.length * 2.5;
      if (step.goal.kind === 'choice') this.ask(tale, step);
    }
    this.save();
    this.rebuild();
  }

  /** The tale waiting to ask its ending, and how long it lets the last lines sit first (game time). */
  private pendingAsk: { tale: TaleDef; step: TaleStep; t: number } | null = null;

  private ask(tale: TaleDef, step: TaleStep): void {
    if (step.goal.kind !== 'choice' || this.asking) return;
    this.asking = true;
    this.pendingAsk = { tale, step, t: Math.min(9, 2.5 + step.lines.length * 1.8) };
  }

  private choose(tale: TaleDef, step: TaleStep): void {
    const g = step.goal;
    if (g.kind !== 'choice') return;
    this.host.choose({ chapter: tale.id, title: g.title, prompt: g.prompt, options: g.options }, (o) => {
      this.asking = false;
      const p = this.get(tale);
      if (!p) return;
      p.ending = o.key;
      p.step = tale.steps.length;
      this.host.dialog(null);
      this.lineT = 0;
      this.host.banner(`${this.host.t(tale.title).toUpperCase()} · ${this.host.t('TOLD')}`, this.host.t(o.line));
      this.host.reward(o.reward.shards, o.reward.item);
      this.save();
      this.rebuild();
    });
  }

  update(dt: number): void {
    if (this.pendingAsk && this.host.allowed()) {
      this.pendingAsk.t -= dt;
      if (this.pendingAsk.t <= 0) {
        const { tale, step } = this.pendingAsk;
        this.pendingAsk = null;
        this.choose(tale, step);
      }
    }
    if (this.lineT > 0) {
      this.lineT -= dt;
      if (this.lineT <= 0 && !this.talking && !this.asking) this.host.dialog(null);
    }
    if (!this.host.allowed() || this.zone === null) return;
    const pp = this.host.playerPos();
    for (const tale of TALES.filter((x) => x.zone === this.zone)) {
      const p = this.get(tale);
      if (!p || p.step >= tale.steps.length) continue;
      const step = tale.steps[p.step];
      const g = step.goal;
      if (g.kind === 'reach' && Math.hypot(pp.x - g.at[0], pp.z - g.at[1]) < g.radius) this.advance(tale);
      else if (g.kind === 'ambush') {
        if (!this.ambush && Math.hypot(pp.x - g.at[0], pp.z - g.at[1]) < 32) {
          this.ambush = { tale: tale.id, ids: this.host.spawn(g.at[0], g.at[1], g.count, !!g.brute) };
          this.host.toast(this.host.t('They are here!'));
        } else if (this.ambush?.tale === tale.id) {
          const left = this.ambush.ids.filter((id) => this.host.alive(id)).length;
          p.count = this.ambush.ids.length - left;
          if (left === 0) this.advance(tale);
        }
      } else if (g.kind === 'choice' && !this.asking) this.ask(tale, step);
    }
    // Let the gold marks bob.
    const k = Math.sin(performance.now() / 300) * 0.08;
    for (const f of this.figures) {
      f.marker.userData.y ??= f.marker.position.y;
      f.marker.position.y = f.marker.userData.y + k;
    }
    if (this.pickup) this.pickup.rotation.y += dt * 2;
  }

  /** The HUD line for the tale under way in this zone. */
  objective(): string | null {
    for (const tale of TALES.filter((x) => x.zone === this.zone)) {
      const p = this.get(tale);
      if (!p || p.step >= tale.steps.length) continue;
      const step = tale.steps[p.step];
      const n = step.goal.kind === 'ambush' ? ` · ${p.count}/${step.goal.count}` : '';
      return `${this.host.t(tale.title)}: ${this.host.t(step.objective)}${n}`;
    }
    return null;
  }

  /** Where the tale under way wants you (for the map waypoint), in this zone. */
  target(): [number, number] | null {
    for (const tale of TALES.filter((x) => x.zone === this.zone)) {
      const p = this.get(tale);
      if (!p || p.step >= tale.steps.length) continue;
      const g = tale.steps[p.step].goal;
      if (g.kind === 'talk') return tale.cast[g.who].at;
      if (g.kind === 'reach' || g.kind === 'find' || g.kind === 'ambush') return g.at;
    }
    return null;
  }

  /** Map and compass marks: givers of tales not yet taken, and where the tale under way wants you. */
  markers(): { kind: 'giver' | 'target'; x: number; z: number; label: string }[] {
    const out: { kind: 'giver' | 'target'; x: number; z: number; label: string }[] = [];
    if (!this.host.allowed()) return out;
    for (const tale of TALES.filter((x) => x.zone === this.zone)) {
      if (!this.get(tale)) out.push({ kind: 'giver', x: tale.cast[0].at[0], z: tale.cast[0].at[1], label: `${tale.cast[0].name} · ${this.host.t(tale.title)}` });
    }
    const at = this.target();
    if (at) out.push({ kind: 'target', x: at[0], z: at[1], label: this.objective() ?? '' });
    return out;
  }

  /** Tales told and their endings (journal, tests). */
  told(): { id: string; title: string; ending: string | undefined }[] {
    return TALES.filter((x) => (this.progress[x.id]?.step ?? 0) >= x.steps.length).map((x) => ({ id: x.id, title: x.title, ending: this.progress[x.id].ending }));
  }

  /** A tale's progress (tests). */
  state(id: string): TaleProgress | null {
    return taleById(id) ? this.progress[id] ?? null : null;
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.progress));
    } catch {
      /* private mode */
    }
  }
}

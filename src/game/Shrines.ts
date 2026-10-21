import * as THREE from 'three';
import { disposeTree } from '../render/dispose';
import type { ZoneId } from '../../shared/terrain';
import { INK_COLORS, shrineCount, shrineSpot, shrineTablet, shrinesIn, type ShrineDef } from '../../shared/shrines';
import { groundRange } from '../world/zones/plinth';

export interface ShrineHost {
  playerPos(): THREE.Vector3;
  toast(text: string): void;
  banner(title: string, sub: string): void;
  dialog(html: string | null): void;
  reward(shards: number, item: string): void;
  effects: { shardBurst(p: THREE.Vector3, n: number, s: number, c: number): void; confettiBurst(p: THREE.Vector3, n: number, c: number[], s?: number): void; ember(p: THREE.Vector3): void };
  audio: { chime(note: number): void; thud(): void; victory(): void };
}

interface Live {
  def: ShrineDef;
  top: number;
  parts: { pos: THREE.Vector3; glow: THREE.Mesh; swing: number; litUntil: number; lit: boolean }[];
  progress: number;
  /** Bells: the melody being played back, [time, note] pairs still to sound. */
  playing: [number, number][];
}

const KEY = 'helarrow.shrines.v1';

/**
 * Puzzle shrines (F17). Bells: hear the melody at the tablet, then strike
 * the bells in that order with arrows. Braziers: light every one with
 * Crimson before the first goes out. Ink pillars: feed each pillar the ink
 * of its colour. Solved shrines stay lit and pay out once.
 */
export class Shrines {
  readonly group = new THREE.Group();
  private live: Live[] = [];
  private solved = new Set<string>();
  private reading: ShrineDef | null = null;
  private t = 0;

  constructor(private readonly host: ShrineHost) {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
      if (Array.isArray(raw)) for (const id of raw) if (typeof id === 'string') this.solved.add(id);
    } catch {
      /* fresh */
    }
  }

  isSolved(id: string): boolean {
    return this.solved.has(id);
  }

  load(zone: ZoneId): void {
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      disposeTree(o);
    }
    this.live = shrinesIn(zone).map((def) => {
      const { hi } = groundRange(def.at[0], def.at[1] - 3, 11, 11, 0);
      const top = hi + 0.4;
      const parts = Array.from({ length: shrineCount(def) }, (_, i) => {
        const [x, z] = shrineSpot(def, i);
        const y = def.kind === 'bells' ? top + 2.05 : def.kind === 'braziers' ? top + 1.9 : top + 3.2;
        const geo = def.kind === 'bells' ? new THREE.CylinderGeometry(0.55, 0.75, 1.3, 16) : def.kind === 'braziers' ? new THREE.ConeGeometry(0.45, 1.2, 8) : new THREE.OctahedronGeometry(0.4, 0);
        const color = def.kind === 'bells' ? 0xb8862e : def.kind === 'braziers' ? 0xf28a2a : INK_COLORS[def.inks![i]];
        const glow = new THREE.Mesh(geo, def.kind === 'bells' ? new THREE.MeshToonMaterial({ color, emissive: 0x000000 }) : new THREE.MeshBasicMaterial({ color }));
        glow.position.set(x, y, z);
        glow.visible = def.kind === 'bells';
        this.group.add(glow);
        return { pos: new THREE.Vector3(x, y, z), glow, swing: 0, litUntil: 0, lit: false };
      });
      const l: Live = { def, top, parts, progress: 0, playing: [] };
      if (this.solved.has(def.id)) this.showSolved(l);
      return l;
    });
  }

  private showSolved(l: Live): void {
    for (const p of l.parts) {
      p.lit = true;
      p.glow.visible = true;
      const m = p.glow.material as THREE.MeshToonMaterial;
      if (l.def.kind === 'bells') m.emissive.setHex(0x5a3a0a);
    }
  }

  /** Read a tablet (bells: also hear the melody). */
  interact(pressed: boolean, key: string): string | null {
    const p = this.host.playerPos();
    const near = this.live.find((l) => {
      const [tx, tz] = shrineTablet(l.def);
      return Math.hypot(tx - p.x, tz - p.z) < 2.8;
    }) ?? null;
    if (this.reading && (!near || near.def !== this.reading)) {
      this.reading = null;
      this.host.dialog(null);
    }
    if (!near) return null;
    const done = this.solved.has(near.def.id);
    if (pressed) {
      if (this.reading) {
        this.reading = null;
        this.host.dialog(null);
        return null;
      }
      this.reading = near.def;
      this.host.dialog(`<div class="dlg-name">${near.def.name}<span>${done ? 'Solved' : 'Puzzle shrine'}</span></div><p>${near.def.hint}</p>`);
      if (near.def.kind === 'bells' && !done) {
        near.progress = 0;
        near.playing = near.def.melody!.map((n, i) => [this.t + 0.8 + i * 0.75, n]);
      }
      return null;
    }
    return `<b>[${key}]</b> ${done ? 'Read' : near.def.kind === 'bells' ? 'Touch the stone and listen' : 'Read the tablet'}`;
  }

  /** A local arrow struck something, with this ink. */
  onImpact(pos: THREE.Vector3, ink: number): void {
    for (const l of this.live) {
      if (this.solved.has(l.def.id) || pos.distanceTo(l.parts[0].pos) > 30) continue;
      const i = l.parts.findIndex((p) => p.pos.distanceTo(pos) < 1.4);
      if (i < 0) continue;
      const part = l.parts[i];
      if (l.def.kind === 'bells') {
        part.swing = 1;
        this.host.audio.chime(i);
        if (l.playing.length) return;
        if (l.def.melody![l.progress] === i) {
          l.progress++;
          if (l.progress >= l.def.melody!.length) this.solve(l);
        } else {
          l.progress = l.def.melody![0] === i ? 1 : 0;
          this.host.toast('The bells fall silent. Touch the stone to hear the song again');
        }
      } else if (l.def.kind === 'braziers') {
        if (ink !== 1) {
          this.host.toast('Only Crimson fire will kindle the lamps');
          continue;
        }
        part.lit = true;
        part.litUntil = this.t + (l.def.burn ?? 12);
        part.glow.visible = true;
        this.host.effects.shardBurst(part.pos, 10, 2, 0xf28a2a);
        if (l.parts.every((p) => p.lit)) this.solve(l);
      } else {
        const want = l.def.inks![i];
        part.lit = ink === want;
        part.glow.visible = part.lit;
        if (part.lit) {
          this.host.audio.chime(i + 2);
          this.host.effects.shardBurst(part.pos, 10, 2, INK_COLORS[want]);
        } else this.host.audio.thud();
        if (l.parts.every((p) => p.lit)) this.solve(l);
      }
    }
  }

  private solve(l: Live): void {
    this.solved.add(l.def.id);
    try { localStorage.setItem(KEY, JSON.stringify([...this.solved])); } catch { /* private */ }
    this.showSolved(l);
    this.host.reward(l.def.reward.shards, l.def.reward.item);
    this.host.audio.victory();
    this.host.banner('SHRINE SOLVED', l.def.name);
    this.host.effects.confettiBurst(new THREE.Vector3(l.def.at[0], l.top + 4, l.def.at[1]), 50, [0xf2c22e, 0x8fd8ff, 0xc8321e], 8);
  }

  update(dt: number): void {
    this.t += dt;
    for (const l of this.live) {
      for (const p of l.parts) {
        if (p.swing > 0) {
          p.swing = Math.max(0, p.swing - dt * 1.5);
          p.glow.rotation.z = Math.sin(this.t * 14) * 0.25 * p.swing;
          (p.glow.material as THREE.MeshToonMaterial).emissive?.setHex(p.swing > 0.3 ? 0x8a6a1a : this.solved.has(l.def.id) ? 0x5a3a0a : 0x000000);
        }
        if (l.def.kind === 'braziers' && p.lit && !this.solved.has(l.def.id) && this.t > p.litUntil) {
          p.lit = false;
          p.glow.visible = false;
        }
        if (l.def.kind === 'braziers' && p.lit && Math.random() < dt * 3) this.host.effects.ember(p.pos.clone().setY(p.pos.y + 0.6));
      }
      while (l.playing.length && l.playing[0][0] <= this.t) {
        const [, n] = l.playing.shift()!;
        l.parts[n].swing = 1;
        this.host.audio.chime(n);
      }
    }
  }
}


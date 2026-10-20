import * as THREE from 'three';
import { terrainHeight, type ZoneId } from '../../shared/terrain';
import { faceScore, rangesIn, type ArcheryRange, type ArcheryTarget } from '../../shared/archery';
import type { BoardId } from '../../shared/challenges';

export interface ArcheryHost {
  playerPos(): THREE.Vector3;
  /** Riding a horse right now? */
  onHorse(): boolean;
  isCrow(): boolean;
  toast(text: string): void;
  banner(title: string, sub: string): void;
  dialog(html: string | null): void;
  pay(shards: number): void;
  submit(board: BoardId, score: number): void;
  effects: { shardBurst(p: THREE.Vector3, n: number, s: number, c: number): void; confettiBurst(p: THREE.Vector3, n: number, c: number[], s?: number): void };
  audio: { pickup(): void; thud(): void };
  /** Yabusame races (F44): the start gate only opens at the signal. */
  gateOpen?(): boolean;
  /** A round ended with this score (0 when void). */
  onFinish?(range: ArcheryRange, score: number): void;
  /** A round began, and a hit scored (onlookers, G5). */
  onStart?(range: ArcheryRange): void;
  onHit?(): void;
}

interface Round {
  range: ArcheryRange;
  t: number;
  score: number;
  /** Best score so far per target (yabusame scores each board once). */
  hits: number[];
  shots: number;
  lit: number;
  litT: number;
  started: boolean;
}

const KEY = 'helarrow.archery.v1';
const GATE_X = 62;

/**
 * Archery contests (F12): yabusame (mounted, three boards along a track),
 * gungdo (ten arrows at a board 145 m away) and Dunu Shilpa (hit the target
 * whose red cloth is raised). Personal bests are kept locally and sent to
 * the weekly leaderboards.
 */
export class Archery {
  readonly group = new THREE.Group();
  private ranges: ArcheryRange[] = [];
  private round: Round | null = null;
  private flags: THREE.Mesh[] = [];
  private best: Record<string, number> = {};
  private talking: ArcheryRange | null = null;
  private readonly flagMat = new THREE.MeshBasicMaterial({ color: 0xe0102f, side: THREE.DoubleSide });

  constructor(private readonly host: ArcheryHost) {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
      for (const [k, v] of Object.entries(raw)) if (typeof v === 'number' && Number.isFinite(v)) this.best[k] = v;
    } catch {
      this.best = {};
    }
  }

  get active(): boolean {
    return this.round !== null;
  }

  bestFor(id: string): number {
    return this.best[id] ?? 0;
  }

  load(zone: ZoneId): void {
    this.stop();
    for (const f of this.flags) this.group.remove(f);
    this.flags = [];
    this.ranges = rangesIn(zone);
    for (const r of this.ranges) if (r.kind === 'popup') {
      for (const t of r.targets) {
        const f = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.5), this.flagMat);
        const g = terrainHeight(t.x, t.z);
        f.position.set(t.x + Math.cos(t.yaw) * 0.9, g + t.h + t.hh + 0.6, t.z - Math.sin(t.yaw) * 0.9);
        f.rotation.y = t.yaw;
        f.visible = false;
        this.group.add(f);
        this.flags.push(f);
      }
    }
  }

  /** Talk to a judge: rules, your best, and (on foot) start a round. */
  interact(pressed: boolean, key: string): string | null {
    if (this.round) return null;
    const p = this.host.playerPos();
    const near = this.ranges.find((r) => Math.hypot(r.judge[0] - p.x, r.judge[1] - p.z) < 3.5) ?? null;
    if (this.talking && this.talking !== near) {
      this.talking = null;
      this.host.dialog(null);
    }
    if (!near) return null;
    const best = this.bestFor(near.id);
    if (this.talking === near) {
      if (pressed) {
        this.talking = null;
        this.host.dialog(null);
        if (near.kind === 'yabusame') this.host.toast('Mount the white horse and ride through the red gate to begin');
        else this.start(near);
        return null;
      }
      return near.kind === 'yabusame' ? `<b>[${key}]</b> Got it · walk away to leave` : `<b>[${key}]</b> Begin the round · walk away to leave`;
    }
    if (pressed) {
      this.talking = near;
      this.host.dialog(`<div class="dlg-name">${near.title}<span>Archery contest</span></div><p>${near.rules}</p><div class="dlg-reward">Your best: ${best} · Weekly leaderboard</div>`);
      return null;
    }
    return `<b>[${key}]</b> ${near.title} — your best ${best}`;
  }

  private start(range: ArcheryRange): void {
    this.round = { range, t: range.time, score: 0, hits: range.targets.map(() => 0), shots: 0, lit: -1, litT: 0, started: true };
    if (range.kind === 'popup') this.raise();
    this.host.banner(range.title.toUpperCase(), range.kind === 'gungdo' ? `${range.arrows} arrows` : `${range.time} seconds`);
    this.host.onStart?.(range);
  }

  private raise(): void {
    const r = this.round!;
    if (r.lit >= 0) this.flags[r.lit].visible = false;
    let next = r.lit;
    while (next === r.lit) next = Math.floor(Math.random() * r.range.targets.length);
    r.lit = next;
    r.litT = 0;
    this.flags[next].visible = true;
  }

  /** Where an arrow struck, if on a target's face: [target index, score]. */
  private faceHit(pos: THREE.Vector3): [number, number] | null {
    const r = this.round!;
    let best: [number, number] | null = null;
    r.range.targets.forEach((t: ArcheryTarget, i) => {
      const cy = terrainHeight(t.x, t.z) + t.h;
      const dx = (pos.x - t.x) * Math.cos(t.yaw) - (pos.z - t.z) * Math.sin(t.yaw);
      const dn = (pos.x - t.x) * Math.sin(t.yaw) + (pos.z - t.z) * Math.cos(t.yaw);
      if (Math.abs(dn) > 0.6) return;
      const s = faceScore(t, dx, pos.y - cy);
      if (s > 0 && (!best || s > best[1])) best = [i, s];
    });
    return best;
  }

  /** A local arrow struck something. */
  onImpact(pos: THREE.Vector3): void {
    const r = this.round;
    if (!r) return;
    const hit = this.faceHit(pos);
    if (r.range.kind === 'gungdo') {
      const [lx, lz] = r.range.line!;
      const p = this.host.playerPos();
      if (Math.hypot(p.x - lx, p.z - lz) > 7) return;
      r.shots++;
      if (hit) {
        const pts = hit[1] >= 8 ? 2 : 1;
        r.score += pts;
        this.host.toast(pts === 2 ? 'Centre! +2' : 'A hit! +1');
        this.cheer(pos);
      }
      if (r.shots >= (r.range.arrows ?? 10)) this.finish();
      return;
    }
    if (!hit) return;
    const [i, s] = hit;
    if (r.range.kind === 'yabusame') {
      if (s > r.hits[i]) {
        r.score += s - r.hits[i];
        r.hits[i] = s;
        this.host.toast(`Board ${i + 1}: ${s}`);
        this.cheer(pos);
      }
      return;
    }
    // Dunu Shilpa: only the raised target counts, quicker scores more.
    if (i !== r.lit) return;
    const pts = s + Math.max(0, Math.round((3 - r.litT) * 3));
    r.score += pts;
    this.host.toast(`+${pts}`);
    this.cheer(pos);
    this.raise();
  }

  private cheer(pos: THREE.Vector3): void {
    this.host.audio.pickup();
    this.host.effects.shardBurst(pos, 14, 3, 0xf2c22e);
    this.host.onHit?.();
  }

  update(dt: number): void {
    const r = this.round;
    const p = this.host.playerPos();
    if (!r) {
      // Yabusame begins as a rider passes the start gate.
      const y = this.ranges.find((x) => x.kind === 'yabusame');
      if (y && this.host.onHorse() && Math.abs(p.x - GATE_X) < 1.5 && p.z > 234 && p.z < 244 && (this.host.gateOpen?.() ?? true)) this.start(y);
      return;
    }
    r.t -= dt;
    if (this.host.isCrow()) {
      this.fail('No crows on the range — the round is void');
      return;
    }
    if (r.range.kind === 'yabusame') {
      if (!this.host.onHorse()) {
        this.fail('You left the saddle — the round is void');
        return;
      }
      if (p.x > 205 || r.hits.every((h) => h > 0) && p.x > r.range.targets[r.range.targets.length - 1].x + 4) {
        r.score += Math.max(0, Math.floor(r.t));
        this.finish();
        return;
      }
    } else if (r.range.kind === 'popup') {
      r.litT += dt;
      if (r.litT > 3) this.raise();
    }
    if (r.t <= 0) this.finish();
  }

  private finish(): void {
    const r = this.round!;
    const score = Math.round(r.score);
    const prev = this.bestFor(r.range.id);
    const record = score > prev;
    if (record) {
      this.best[r.range.id] = score;
      try { localStorage.setItem(KEY, JSON.stringify(this.best)); } catch { /* private window */ }
    }
    const shards = Math.round(score * r.range.pay * (prev === 0 ? 1 : record ? 0.6 : 0.25));
    if (shards > 0) this.host.pay(shards);
    this.host.onFinish?.(r.range, score);
    this.host.banner(record ? 'NEW BEST!' : `${score} POINTS`, `${r.range.title} · ${score} points${record && prev ? ` (was ${prev})` : ''} · +${shards} ◆`);
    if (score > 0) {
      this.host.submit(r.range.board, score);
      this.host.effects.confettiBurst(this.host.playerPos().clone().setY(this.host.playerPos().y + 3), 30, [0xe0102f, 0xf2c22e, 0xf4f0e6], 6);
    }
    this.stop();
  }

  private fail(why: string): void {
    if (this.round) this.host.onFinish?.(this.round.range, 0);
    this.host.toast(why);
    this.host.audio.thud();
    this.stop();
  }

  stop(): void {
    if (this.round?.lit !== undefined && this.round.lit >= 0) this.flags[this.round.lit].visible = false;
    this.round = null;
  }

  objective(): string | null {
    const r = this.round;
    if (!r) return null;
    const t = `${Math.ceil(Math.max(0, r.t))}s`;
    if (r.range.kind === 'gungdo') return `Gungdo · arrow ${Math.min(r.shots + 1, r.range.arrows ?? 10)}/${r.range.arrows} · ${r.score} points · ${t}`;
    if (r.range.kind === 'yabusame') return `Yabusame · boards ${r.hits.filter((h) => h > 0).length}/3 · ${r.score} points · ${t}`;
    return `Dunu Shilpa · hit the target with the red cloth · ${r.score} points · ${t}`;
  }
}

import * as THREE from 'three';
import { MARGIN, NILE, ZoneId, terrainHeight } from '../../shared/terrain';
import { ZONES } from '../../shared/zones';
import { KEEP } from '../../shared/stronghold';
import { ENDING_CODA, ENDING_NARRATION } from '../../shared/narration';
import { clamp, smoothstep } from '../core/math';
import { t } from '../i18n';
import type { CinematicOverlay } from '../ui/Cinematic';
import type { EndCredits } from '../ui/EndCredits';
import type { Attract } from './Attract';
import type { Player } from '../player/Player';

export const ENDING_SEEN_KEY = 'helarrow.endingSeen.v1';

export interface EndingHost {
  readonly player: Player;
  readonly attract: Attract;
  readonly overlay: CinematicOverlay;
  readonly credits: EndCredits;
  zoneId(): ZoneId;
  loadZone(id: ZoneId): void;
  /** The world's height here (buildings and mounds included). */
  ground(x: number, z: number): number;
  clearEnemies(): void;
  /** Stand the hero at a spot (the last shot), and show or hide them. */
  placeHero(x: number, z: number, yaw: number): void;
  showHero(on: boolean): void;
  flash(a: number): void;
  /** A burst of coloured ink (fireworks, the colours coming home). */
  burst(at: THREE.Vector3, colors: number[], n: number, power: number): void;
  /** Firework sound, 0..1 near. */
  boom(near: number): void;
  /** The Scribe speaks a line; returns the take's length (0 when there is none). */
  narrate(text: string): number;
  prefetch(lines: readonly string[]): void;
  hush(): void;
  /** The ending theme on (or back to the game's own score). */
  theme(on: boolean): void;
  /** New Game+ is open (shown on the last card). */
  ngPlusOpen(): boolean;
  /** The ending the save's choices earned (D4), e.g. "The Gentle Scribe · Ending 2 of 5", or null. */
  earned(): string | null;
  /** Paint the world in the plain Bone ink for the ending (true), or give the player's ink back (false). */
  plainInk(on: boolean): void;
  done(): void;
}

interface CamKey {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
}

interface Shot {
  zone: ZoneId;
  dur: number;
  line: string;
  enter?(h: EndingHost): void;
  cam(k: number, t: number, h: EndingHost): CamKey;
  update?(t: number, dt: number, h: EndingHost): void;
}

const ease = (k: number): number => k * k * (3 - 2 * k);
const lerp = (a: number, b: number, k: number): number => a + (b - a) * ease(k);
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** A point at ground level + dy, in the land that is loaded. */
const g = (x: number, z: number, dy: number): THREE.Vector3 => V(x, terrainHeight(x, z) + dy, z);

/** Every colour of the inks, for the colours coming home. */
const INKS = [0xe0102f, 0x1e3bd6, 0xf2c22e, 0x5fae6a, 0x8f6bff, 0xf28a2a, 0x2ec4c4, 0xf4f0e6];
const [PAGE_X, PAGE_Z] = MARGIN.field;
const pickInk = (): number => INKS[Math.floor(Math.random() * INKS.length)];
/** Where the archer rests at the end: 10 m from the Meadows' first banner site, toward the spawn. */
const HERO_SPOT: [number, number] = (() => {
  const zd = ZONES[ZoneId.Meadows], [sx, sz] = zd.sites[0];
  const d = Math.hypot(zd.spawn[0] - sx, zd.spawn[1] - sz) || 1;
  return [sx + ((zd.spawn[0] - sx) / d) * 10, sz + ((zd.spawn[1] - sz) / d) * 10];
})();

/** Every so often (s), with a little randomness: true on the frame it fires. */
function every(timer: { t: number }, dt: number, period: number): boolean {
  timer.t -= dt;
  if (timer.t > 0) return false;
  timer.t = period * (0.6 + Math.random() * 0.8);
  return true;
}
const fx = { t: 0 };

const SHOTS: Shot[] = [
  {
    // The Margin: the blank page tears, and every colour comes flooding back.
    zone: ZoneId.Margin, dur: 7, line: ENDING_NARRATION[0],
    enter: (h) => {
      fx.t = 0.3;
      h.flash(1);
    },
    update: (t, dt, h) => {
      if (every(fx, dt, 0.35)) {
        const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 40;
        h.burst(g(PAGE_X + Math.cos(a) * r, PAGE_Z + Math.sin(a) * r, 4 + Math.random() * 10 + t * 2), INKS, 70, 16);
      }
    },
    cam: (k) => ({ pos: g(PAGE_X - lerp(24, 70, k), PAGE_Z - lerp(24, 70, k), lerp(5, 42, k)), target: g(PAGE_X, PAGE_Z, lerp(3, 8, k)), fov: 50 }),
  },
  {
    // Sigiriya at dawn.
    zone: ZoneId.Lanka, dur: 7, line: ENDING_NARRATION[1],
    cam: (k) => {
      const top = terrainHeight(0, 205);
      return { pos: V(lerp(-150, -95, k), top + lerp(48, 36, k), 205 - lerp(330, 235, k)), target: V(0, top + 27, 205), fov: 50 };
    },
  },
  {
    // Yamato's castle.
    zone: ZoneId.Yamato, dur: 6.5, line: ENDING_NARRATION[2],
    cam: (k) => {
      const y = terrainHeight(150, 120);
      return { pos: V(150 - lerp(84, 56, k), y + lerp(11, 7, k), 120 - lerp(72, 46, k)), target: V(150, y + 14, 120), fov: 46 };
    },
  },
  {
    // Angkor's faces.
    zone: ZoneId.Angkor, dur: 6.5, line: ENDING_NARRATION[3],
    cam: (k) => {
      const y = terrainHeight(40, 140);
      return { pos: V(40 - lerp(22, 12, k), y + lerp(7, 10, k), 140 - lerp(86, 62, k)), target: V(40, y + 16, 140), fov: 48 };
    },
  },
  {
    // Mont-Saint-Michel on its tide.
    zone: ZoneId.France, dur: 6.5, line: ENDING_NARRATION[4],
    cam: (k) => ({ pos: V(-110 - lerp(0, 12, k), 9 + k, 24 + lerp(0, 8, k)), target: V(-205, 16, 80), fov: 42 }),
  },
  {
    // The pyramids over the Nile.
    zone: ZoneId.Nile, dur: 6.5, line: ENDING_NARRATION[5],
    cam: (k) => {
      // The pyramid is part of the ground, so its desert floor is measured beside it, not under it.
      const [px, pz, hw, ph] = NILE.pyramids[0];
      const a = 2.5 + ease(k) * 0.35, r = lerp(92, 66, k);
      const base = terrainHeight(px + Math.sin(a) * (hw + 10), pz + Math.cos(a) * (hw + 10));
      return { pos: V(px + Math.sin(a) * r, base + lerp(16, 9, k), pz + Math.cos(a) * r), target: V(px, base + ph * 0.42, pz), fov: 50 };
    },
  },
  {
    // Hạ Long Bay at dawn, the boats coming home.
    zone: ZoneId.Ayutthaya, dur: 6.5, line: ENDING_NARRATION[6],
    cam: (k) => ({ pos: V(182 + lerp(0, 10, k), 7 + k * 1.5, -44 + lerp(0, 5, k)), target: V(310, 18, 30), fov: 48 }),
  },
  {
    // The feast at the keep: fireworks over the Bone Meadows.
    zone: ZoneId.Meadows, dur: 8, line: ENDING_NARRATION[7],
    enter: () => {
      fx.t = 0.4;
    },
    update: (_t, dt, h) => {
      if (every(fx, dt, 0.55)) {
        const p = g(KEEP.x + (Math.random() - 0.5) * 40, KEEP.z + (Math.random() - 0.5) * 40, 20 + Math.random() * 12);
        h.burst(p, [pickInk(), pickInk(), 0xf4f0e6], 90, 22);
        if (Math.random() < 0.6) h.boom(0.5);
      }
    },
    cam: (k) => {
      const a = 0.8 + ease(k) * 0.6, r = lerp(74, 52, k);
      return { pos: g(KEEP.x + Math.sin(a) * r, KEEP.z + Math.cos(a) * r, lerp(26, 16, k)), target: g(KEEP.x, KEEP.z, lerp(10, 14, k)), fov: 50 };
    },
  },
  {
    // The archer at rest, the bow lowered, the fireworks far off.
    zone: ZoneId.Meadows, dur: 9, line: ENDING_NARRATION[8],
    enter: (h) => {
      // Where the title's own hero stands: by the first banner site, clear of the carts at the spawn.
      const [x, z] = HERO_SPOT;
      h.placeHero(x, z, Math.atan2(KEEP.x - x, KEEP.z - z));
      h.showHero(true);
      const a = h.attract;
      a.mode = 'puppet';
      a.input.releaseAll();
      a.rig.yaw = h.player.yaw;
      a.rig.pitch = 0.04;
      fx.t = 1;
    },
    update: (_t, dt, h) => {
      if (every(fx, dt, 1.4)) {
        h.burst(g(KEEP.x + (Math.random() - 0.5) * 40, KEEP.z + (Math.random() - 0.5) * 40, 26 + Math.random() * 10), [pickInk(), 0xf4f0e6], 70, 20);
        h.boom(0.25);
      }
    },
    cam: (k, _t, h) => {
      const P = h.player.pos, yaw = h.player.yaw;
      const a = yaw + Math.PI + 0.9 - ease(k) * 0.7, r = lerp(5.8, 3.6, k);
      return { pos: V(P.x + Math.sin(a) * r, P.y + lerp(1.8, 1.45, k), P.z + Math.cos(a) * r), target: V(P.x + Math.sin(yaw) * 6, P.y + lerp(1.4, 3.5, k), P.z + Math.cos(yaw) * 6), fov: 46 };
    },
  },
];

type Phase = 'tour' | 'end' | 'credits' | 'coda' | 'over';

/** Seconds a key or button must be held to skip a part of the ending. */
const HOLD = 1;

/**
 * The ending (END): when the Erasure falls, a last tour of the world in
 * colour with the Scribe telling what became of each land, the feast at the
 * keep, the archer at rest, then THE END, the credits on the paper of the
 * scroll, and one last line that opens New Game+. Hold any key to skip a part.
 */
export class Ending {
  private phase: Phase = 'tour';
  private index = -1;
  private t = 0;
  private holdUntil = 0;
  private narrated = -1;
  private readonly home: ZoneId;
  private held = 0;
  private holding = 0;
  private finished = false;
  private phaseT = 0;
  private codaSaid = false;
  private readonly down = (e: Event): void => {
    if (e instanceof KeyboardEvent && (e.repeat || e.code === 'F12')) return;
    this.holding++;
  };
  private readonly up = (): void => {
    this.holding = Math.max(0, this.holding - 1);
    if (this.holding === 0) this.held = 0;
  };

  constructor(private readonly host: EndingHost, private readonly camera: THREE.PerspectiveCamera) {
    this.home = host.zoneId();
  }

  start(): void {
    const h = this.host;
    h.overlay.show(true);
    h.overlay.fadeTone('white');
    h.overlay.fade(1);
    h.attract.stop();
    h.clearEnemies();
    h.showHero(false);
    h.theme(true);
    // The title's bot may have the world in Crimson or Azure: the lands come home in their own colours.
    h.plainInk(true);
    h.prefetch([...ENDING_NARRATION, ENDING_CODA]);
    window.addEventListener('keydown', this.down);
    window.addEventListener('keyup', this.up);
    window.addEventListener('pointerdown', this.down);
    window.addEventListener('pointerup', this.up);
    this.enter(0);
  }

  get running(): boolean {
    return !this.finished;
  }

  /** The part of the ending playing now (for tests). */
  get part(): Phase {
    return this.phase;
  }

  /** Skip to the next part (the tour → THE END, the credits → the last line). */
  skip(): void {
    const h = this.host;
    if (this.phase === 'tour') {
      h.hush();
      this.toEnd();
    } else if (this.phase === 'end') {
      h.hush();
      this.toCredits();
    } else if (this.phase === 'credits') this.toCoda();
    else if (this.phase === 'coda') this.finish();
  }

  /** Stop at once (the game is starting something else). */
  abort(): void {
    if (this.finished) return;
    this.finished = true;
    this.cleanup();
    this.host.theme(false);
    this.host.plainInk(false);
    this.host.overlay.fade(0);
  }

  private enter(i: number): void {
    this.index = i;
    this.t = 0;
    this.holdUntil = 0;
    const shot = SHOTS[i];
    if (shot.zone !== this.host.zoneId()) this.host.loadZone(shot.zone);
    this.host.clearEnemies();
    if (i < SHOTS.length - 1) this.host.showHero(false);
    shot.enter?.(this.host);
    this.host.overlay.setCaption('');
  }

  private toEnd(): void {
    const h = this.host;
    this.phase = 'end';
    this.phaseT = 0;
    this.holdUntil = 6;
    h.overlay.setCaption('');
    h.overlay.fade(1);
    h.credits.showEnd(true);
    // THE END card carries the line itself, so no caption.
    const secs = h.narrate(ENDING_NARRATION[9]);
    if (secs > 0) this.holdUntil = Math.max(this.holdUntil, secs + 2.4);
  }

  private toCredits(): void {
    const h = this.host;
    this.phase = 'credits';
    this.phaseT = 0;
    h.overlay.setCaption('');
    h.credits.showEnd(false);
    h.credits.roll();
  }

  private toCoda(): void {
    const h = this.host;
    this.phase = 'coda';
    this.phaseT = 0;
    this.holdUntil = 7;
    h.credits.stop();
    h.credits.showCoda(h.ngPlusOpen(), h.earned());
  }

  update(dt: number): void {
    if (this.finished) return;
    const h = this.host, o = h.overlay;
    // Hold to skip: a held key or button fills the bar.
    if (this.holding > 0) this.held += dt;
    o.skipHold(this.phaseT > 1 || this.t > 1.5 || this.held > 0, t('Hold any key to skip'), this.held / HOLD);
    if (this.held >= HOLD) {
      this.held = 0;
      this.holding = 0;
      this.skip();
      if (this.finished) return;
    }
    this.phaseT += dt;
    switch (this.phase) {
      case 'tour': return this.updateTour(dt);
      case 'end':
        o.fade(1);
        if (this.phaseT >= this.holdUntil) this.toCredits();
        return;
      case 'credits':
        o.fade(1);
        if (h.credits.update(dt)) this.toCoda();
        return;
      case 'coda':
        o.fade(1);
        if (!this.codaSaid && this.phaseT > 1.2) {
          this.codaSaid = true;
          const secs = h.narrate(ENDING_CODA);
          if (secs > 0) this.holdUntil = Math.max(this.holdUntil, 1.2 + secs + 3);
        }
        if (this.phaseT >= this.holdUntil) this.finish();
        return;
      default:
    }
  }

  private updateTour(dt: number): void {
    const h = this.host, o = h.overlay;
    this.t += dt;
    if (this.t >= this.dur()) {
      if (this.index + 1 >= SHOTS.length) {
        this.toEnd();
        return;
      }
      this.enter(this.index + 1);
    }
    const cur = SHOTS[this.index];
    cur.update?.(this.t, dt, h);
    const dur = this.dur();
    // Paper-white between lands, as the intro does; the last two shots share the Meadows and cut softly.
    const sameAsPrev = this.index > 0 && SHOTS[this.index - 1].zone === cur.zone;
    const sameAsNext = this.index + 1 < SHOTS.length && SHOTS[this.index + 1].zone === cur.zone;
    let fade = sameAsPrev ? 0.6 * (1 - smoothstep(0, 0.6, this.t)) : 1 - smoothstep(0, 1, this.t);
    if (!sameAsNext) fade = Math.max(fade, smoothstep(dur - 0.7, dur, this.t));
    o.fade(this.index === 0 ? Math.max(fade, 1 - smoothstep(0.3, 2.2, this.t)) : fade);
    const show = this.t > 0.6 && this.t < dur - 0.5;
    o.setCaption(show ? t(cur.line) : '');
    if (show && this.narrated !== this.index) {
      this.narrated = this.index;
      const secs = h.narrate(cur.line);
      if (secs > 0) this.holdUntil = Math.max(this.holdUntil, this.t + secs + 0.8);
    }
    this.placeCamera();
  }

  private dur(): number {
    return Math.max(SHOTS[this.index].dur, this.holdUntil);
  }

  private placeCamera(): void {
    const shot = SHOTS[this.index];
    const k = clamp(this.t / this.dur(), 0, 1);
    const key = shot.cam(k, this.t, this.host);
    this.camera.position.copy(key.pos);
    this.camera.position.y = Math.max(key.pos.y, this.host.ground(key.pos.x, key.pos.z) + 0.6);
    this.camera.lookAt(key.target);
    if (Math.abs(this.camera.fov - key.fov) > 0.01) {
      this.camera.fov = key.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    this.phase = 'over';
    this.cleanup();
    this.host.theme(false);
    this.host.plainInk(false);
    if (this.host.zoneId() !== this.home) this.host.loadZone(this.home);
    this.host.clearEnemies();
    this.host.showHero(true);
    this.host.overlay.fade(1);
    try {
      localStorage.setItem(ENDING_SEEN_KEY, '1');
    } catch {
      // Storage unavailable: nothing to remember.
    }
    this.host.done();
  }

  private cleanup(): void {
    const h = this.host;
    h.hush();
    window.removeEventListener('keydown', this.down);
    window.removeEventListener('keyup', this.up);
    window.removeEventListener('pointerdown', this.down);
    window.removeEventListener('pointerup', this.up);
    h.credits.stop();
    h.credits.showEnd(false);
    h.credits.hideCoda();
    h.overlay.show(false);
    h.attract.input.releaseAll();
  }
}

/** The ending numbers its shots by the narration (for tests). */
export const ENDING_SHOTS = SHOTS.length;

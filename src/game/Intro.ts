import * as THREE from 'three';
import { ZoneId, terrainHeight } from '../../shared/terrain';
import { EnemyKind } from '../../shared/rules';
import { clamp, smoothstep } from '../core/math';
import { t } from '../i18n';
import { INTRO_NARRATION, TAGLINE } from '../../shared/narration';
import type { CinematicOverlay } from '../ui/Cinematic';
import type { Attract } from './Attract';
import type { Player } from '../player/Player';

export const INTRO_SEEN_KEY = 'helarrow.introSeen.v1';

export interface IntroHost {
  readonly player: Player;
  readonly attract: Attract;
  readonly overlay: CinematicOverlay;
  zoneId(): ZoneId;
  loadZone(id: ZoneId): void;
  spawn(kind: EnemyKind, x: number, z: number): void;
  clearEnemies(): void;
  flash(a: number): void;
  slamSound(): void;
  /** Music intensity 0..1 while the intro plays. */
  music(level: number): void;
  /** The Scribe speaks a caption (V1); returns the take's length, 0 when there is none. */
  narrate?(text: string): number;
  /** Fetch the narration ahead of time. */
  prefetch?(lines: readonly string[]): void;
  /** Silence the narration (skipped or over). */
  hush?(): void;
  done(): void;
}

interface CamKey {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
}

interface Shot {
  zone: ZoneId | 'home';
  dur: number;
  caption?: string;
  enter?(h: IntroHost): void;
  /** k: 0..1 through the shot, t: seconds into the shot. */
  cam(k: number, t: number, h: IntroHost): CamKey;
  update?(t: number, h: IntroHost): void;
}

/** Point at ground level + dy (uses the zone that is currently loaded). */
const g = (x: number, z: number, dy: number): THREE.Vector3 => new THREE.Vector3(x, terrainHeight(x, z) + dy, z);
const ease = (k: number): number => k * k * (3 - 2 * k);
const mix = (a: THREE.Vector3, b: THREE.Vector3, k: number): THREE.Vector3 => a.clone().lerp(b, ease(k));

/** A slow glide toward a landmark (J7): `ang` picks the side, the camera sinks as it closes in. */
const landmark = (x: number, z: number, ang: number, r0: number, r1: number, h0: number, h1: number, lookUp = 14) =>
  (k: number): CamKey => {
    const a = ang + ease(k) * 0.3, r = r0 + (r1 - r0) * ease(k);
    return { pos: g(x + Math.sin(a) * r, z + Math.cos(a) * r, h0 + (h1 - h0) * ease(k)), target: g(x, z, lookUp), fov: 46 };
  };

const SLAM_AT = 4.6;
/** Seconds of the "HelaO2 presents" card before the first shot (H1). */
const STUDIO_CARD = 3.4;

const SHOTS: Shot[] = [
  {
    zone: ZoneId.Meadows, dur: 6,
    caption: INTRO_NARRATION[0],
    cam: (k) => ({ pos: mix(g(4, -40, 1.1), g(4, -46, 11), k), target: mix(g(-30, 300, 18), g(-40, 470, 40), k), fov: 48 }),
  },
  {
    zone: ZoneId.Meadows, dur: 6,
    caption: INTRO_NARRATION[1],
    enter: (h) => {
      h.clearEnemies();
      const spots: [EnemyKind, number, number][] = [[EnemyKind.Brute, 34, 26], [EnemyKind.Grunt, 27, 20], [EnemyKind.Grunt, 41, 19], [EnemyKind.Thrower, 30, 33], [EnemyKind.Grunt, 39, 31]];
      for (const [kind, x, z] of spots) h.spawn(kind, x, z);
    },
    cam: (k) => ({ pos: mix(g(18, 4, 0.9), g(24, 6, 1.3), k), target: g(34, 26, 2.6), fov: 44 }),
  },
  {
    zone: ZoneId.Lanka, dur: 6.5,
    caption: INTRO_NARRATION[2],
    cam: (k) => ({ pos: mix(new THREE.Vector3(-160, 38, -70), new THREE.Vector3(-115, 46, -15), k), target: new THREE.Vector3(0, 62, 205), fov: 46 }),
  },
  {
    zone: ZoneId.Lanka, dur: 6,
    caption: INTRO_NARRATION[3],
    cam: (k) => ({ pos: mix(new THREE.Vector3(-36, 9, -146), new THREE.Vector3(-46, 11, -170), k), target: new THREE.Vector3(-100, -5, -143), fov: 50 }),
  },
  {
    zone: ZoneId.Wonders, dur: 6.5,
    caption: INTRO_NARRATION[4],
    cam: (k) => {
      const a = 0.55 + ease(k) * 0.55;
      const pos = g(Math.sin(a) * 88, 150 + Math.cos(a) * 88, 24);
      return { pos, target: g(0, 150, 9), fov: 48 };
    },
  },
  {
    zone: ZoneId.Wonders, dur: 4.5,
    cam: (k) => ({ pos: mix(g(-150, -122, 6), g(-150, -100, 8), k), target: g(-150, -20, 20), fov: 46 }),
  },
  // The newer lands (J7): the East, the jungle temples, Ravana's kingdom.
  {
    zone: ZoneId.Yamato, dur: 5,
    caption: INTRO_NARRATION[5],
    cam: landmark(-128, 52, 2.4, 95, 62, 34, 18, 10),
  },
  {
    zone: ZoneId.Angkor, dur: 5,
    caption: INTRO_NARRATION[6],
    cam: landmark(40, 140, 3.6, 120, 80, 40, 22, 18),
  },
  {
    zone: ZoneId.Lankapura, dur: 5.5,
    caption: INTRO_NARRATION[7],
    cam: landmark(10, 150, 0.4, 80, 52, 26, 14, 10),
  },
  {
    // A choreographed fight: the demo heroine takes on a pack on the spot, the camera circling her.
    zone: 'home', dur: 7,
    caption: INTRO_NARRATION[8],
    enter: (h) => {
      h.clearEnemies();
      const P = h.player.pos, yaw = h.player.yaw;
      const pack: [EnemyKind, number, number][] = [[EnemyKind.Grunt, -0.35, 13], [EnemyKind.Grunt, 0.3, 15], [EnemyKind.Brute, 0, 19], [EnemyKind.Thrower, 0.6, 21], [EnemyKind.Grunt, -0.7, 9]];
      for (const [kind, da, r] of pack) h.spawn(kind, P.x + Math.sin(yaw + da) * r, P.z + Math.cos(yaw + da) * r);
      h.attract.brawl();
    },
    cam: (k, _t, h) => {
      const P = h.player.pos;
      const a = h.player.yaw + 2.2 + ease(k) * 1.6;
      const r = 6.2 - ease(k) * 1.4;
      return { pos: new THREE.Vector3(P.x + Math.sin(a) * r, P.y + 1.9 - k * 0.5, P.z + Math.cos(a) * r), target: new THREE.Vector3(P.x, P.y + 1.2, P.z), fov: 48 };
    },
  },
  {
    zone: 'home', dur: 8.5,
    caption: INTRO_NARRATION[9],
    enter: (h) => {
      h.clearEnemies();
      const a = h.attract;
      a.mode = 'puppet';
      a.input.releaseAll();
      a.rig.yaw = h.player.yaw + 0.35;
      a.rig.pitch = 0.06;
    },
    update: (t, h) => {
      const inp = h.attract.input;
      inp.hold('aim', t > 1.4 && t < SLAM_AT + 0.6);
      inp.hold('draw', t > 1.6 && t < SLAM_AT);
    },
    cam: (k, t, h) => {
      const P = h.player.pos;
      const yaw = h.player.yaw;
      const a = yaw + 0.55 - ease(k) * 0.35;
      const r = 5.2 - ease(Math.min(1, t / SLAM_AT)) * 2.6;
      const pos = new THREE.Vector3(P.x + Math.sin(a) * r, P.y + 1.15 + k * 0.4, P.z + Math.cos(a) * r);
      return { pos, target: new THREE.Vector3(P.x, P.y + 1.35, P.z), fov: 44 };
    },
  },
];

/**
 * In-engine cinematic intro (README §5.1): story captions over shots of
 * all three zones, white paper fades between locations, and a title slam
 * as the heroine looses her first arrow. Any key skips it.
 */
export class Intro {
  private index = -1;
  private t = 0;
  private home: ZoneId;
  private skipping = false;
  private skipT = 0;
  private finished = false;
  private elapsed = 0;
  private slammed = false;
  private studio = STUDIO_CARD;
  /** The shot whose caption has been narrated, and how long the shot must now last for the voice to finish. */
  private narrated = -1;
  private holdUntil = 0;
  private taglineSaid = false;
  private readonly onKey = (e: Event): void => {
    if (e instanceof KeyboardEvent && (e.repeat || e.code === 'F12')) return;
    this.skip();
  };

  constructor(private readonly host: IntroHost, private readonly camera: THREE.PerspectiveCamera) {
    this.home = host.zoneId();
  }

  start(): void {
    this.host.overlay.show(true);
    this.host.overlay.fade(1);
    this.host.attract.stop();
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('pointerdown', this.onKey);
    this.host.overlay.studio(true);
    this.host.prefetch?.([...INTRO_NARRATION, TAGLINE]);
    // The first location loads behind the studio card.
    this.enter(0);
  }

  get running(): boolean {
    return !this.finished;
  }

  skip(): void {
    if (this.skipping || this.finished || this.elapsed < 0.4) return;
    this.skipping = true;
    this.skipT = 0;
  }

  /** Stop immediately without restoring the home zone (the game is starting). */
  abort(): void {
    if (this.finished) return;
    this.finished = true;
    this.cleanup();
    this.host.overlay.fade(0);
  }

  private shotZone(i: number): ZoneId {
    const z = SHOTS[i].zone;
    return z === 'home' ? this.home : z;
  }

  private enter(i: number): void {
    this.index = i;
    this.t = 0;
    this.holdUntil = 0;
    const shot = SHOTS[i];
    const zone = this.shotZone(i);
    if (zone !== this.host.zoneId()) this.host.loadZone(zone);
    if (shot.zone === 'home') {
      const p = this.host.player;
      this.host.attract.rig.yaw = p.yaw;
    }
    shot.enter?.(this.host);
    this.host.overlay.setCaption('');
  }

  update(dt: number): void {
    if (this.finished) return;
    this.elapsed += dt;
    const o = this.host.overlay;
    o.showSkip(this.elapsed > 1.5 && !this.skipping);

    if (this.skipping) {
      this.skipT += dt;
      o.fade(clamp(this.skipT / 0.35, 0, 1));
      if (this.skipT >= 0.4) this.finish();
      else this.placeCamera(dt);
      return;
    }

    if (this.studio > 0) {
      this.studio -= dt;
      o.fade(1);
      if (this.studio <= 0) o.studio(false);
      this.host.music(0.15);
      this.placeCamera(dt);
      return;
    }

    this.t += dt;
    if (this.t >= this.dur()) {
      if (this.index + 1 >= SHOTS.length) {
        this.finish();
        return;
      }
      this.enter(this.index + 1);
    }
    const cur = SHOTS[this.index];
    cur.update?.(this.t, this.host);
    const dur = this.dur();

    // Fades: in from white when a location starts, out to white before a location change.
    const zoneChangeNext = this.index + 1 < SHOTS.length && this.shotZone(this.index + 1) !== this.shotZone(this.index);
    const isLast = this.index === SHOTS.length - 1;
    const prevSame = this.index > 0 && this.shotZone(this.index - 1) === this.shotZone(this.index);
    let fade = prevSame ? 0 : 1 - smoothstep(0, 0.9, this.t);
    if (zoneChangeNext || isLast) fade = Math.max(fade, smoothstep(dur - 0.6, dur, this.t));
    o.fade(fade);

    const showCaption = cur.caption && this.t > 0.5 && this.t < dur - 0.5 && !(isLast && this.slammed);
    o.setCaption(showCaption ? t(cur.caption!) : '');
    // The Scribe reads each caption as it appears.
    if (cur.caption && showCaption && this.narrated !== this.index) {
      this.narrated = this.index;
      this.holdFor(this.host.narrate?.(cur.caption) ?? 0);
    }

    if (isLast && !this.slammed && this.t >= SLAM_AT) {
      this.slammed = true;
      o.setCaption('');
      o.slam();
      this.host.flash(0.9);
      this.host.slamSound();
    }
    // …and the tagline, once the slam has rung out.
    if (isLast && this.slammed && !this.taglineSaid && this.t >= SLAM_AT + 0.9) {
      this.taglineSaid = true;
      this.holdFor(this.host.narrate?.(TAGLINE) ?? 0);
    }
    this.host.music(isLast ? 0.9 : 0.25 + this.index * 0.08);
    this.placeCamera(dt);
  }

  /** This shot's length: as authored, or longer while the narration finishes (the camera holds its last pose). */
  private dur(): number {
    return Math.max(SHOTS[this.index].dur, this.holdUntil);
  }

  /** The narration just started runs `seconds`: keep the shot going until it ends, with a breath after. */
  private holdFor(seconds: number): void {
    if (seconds > 0) this.holdUntil = Math.max(this.holdUntil, this.t + seconds + 0.6);
  }

  private placeCamera(_dt: number): void {
    const shot = SHOTS[this.index];
    const k = clamp(this.t / shot.dur, 0, 1);
    const key = shot.cam(k, this.t, this.host);
    this.camera.position.copy(key.pos);
    this.camera.position.y = Math.max(key.pos.y, terrainHeight(key.pos.x, key.pos.z) + 0.4);
    this.camera.lookAt(key.target);
    if (Math.abs(this.camera.fov - key.fov) > 0.01) {
      this.camera.fov = key.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    this.cleanup();
    if (this.host.zoneId() !== this.home) this.host.loadZone(this.home);
    this.host.clearEnemies();
    this.host.music(0);
    this.host.overlay.fade(1);
    try {
      localStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
      // Storage unavailable: the intro will simply play again next time.
    }
    this.host.done();
  }

  private cleanup(): void {
    this.host.hush?.();
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('pointerdown', this.onKey);
    this.host.overlay.show(false);
    this.host.attract.input.releaseAll();
  }
}

/** The intro has been seen (the video intro marks it too). */
export function markIntroSeen(): void {
  try {
    localStorage.setItem(INTRO_SEEN_KEY, '1');
  } catch {
    // Storage unavailable: the intro will simply play again next time.
  }
}

export function introSeen(): boolean {
  try {
    return localStorage.getItem(INTRO_SEEN_KEY) === '1';
  } catch {
    return true;
  }
}

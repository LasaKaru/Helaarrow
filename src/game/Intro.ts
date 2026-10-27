import * as THREE from 'three';
import { ZoneId, terrainHeight } from '../../shared/terrain';
import { EnemyKind } from '../../shared/rules';
import { clamp, smoothstep } from '../core/math';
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

const SLAM_AT = 4.6;
/** Seconds of the "HelaO2 presents" card before the first shot (H1). */
const STUDIO_CARD = 3.4;

const SHOTS: Shot[] = [
  {
    zone: ZoneId.Meadows, dur: 6,
    caption: 'Long ago, the scribes of Hela drew the world in ink.',
    cam: (k) => ({ pos: mix(g(4, -40, 1.1), g(4, -46, 11), k), target: mix(g(-30, 300, 18), g(-40, 470, 40), k), fov: 48 }),
  },
  {
    zone: ZoneId.Meadows, dur: 6,
    caption: 'Then the Yakshas woke — and the colour bled out of the land.',
    enter: (h) => {
      h.clearEnemies();
      const spots: [EnemyKind, number, number][] = [[EnemyKind.Brute, 34, 26], [EnemyKind.Grunt, 27, 20], [EnemyKind.Grunt, 41, 19], [EnemyKind.Thrower, 30, 33], [EnemyKind.Grunt, 39, 31]];
      for (const [kind, x, z] of spots) h.spawn(kind, x, z);
    },
    cam: (k) => ({ pos: mix(g(18, 4, 0.9), g(24, 6, 1.3), k), target: g(34, 26, 2.6), fov: 44 }),
  },
  {
    zone: ZoneId.Lanka, dur: 6.5,
    caption: 'From the Lion Rock of Sigiriya…',
    cam: (k) => ({ pos: mix(new THREE.Vector3(-160, 38, -70), new THREE.Vector3(-115, 46, -15), k), target: new THREE.Vector3(0, 62, 205), fov: 46 }),
  },
  {
    zone: ZoneId.Lanka, dur: 6,
    caption: '…to the Nine Arches of Ella, every banner fell red.',
    cam: (k) => ({ pos: mix(new THREE.Vector3(-36, 9, -146), new THREE.Vector3(-46, 11, -170), k), target: new THREE.Vector3(-100, -5, -143), fov: 50 }),
  },
  {
    zone: ZoneId.Wonders, dur: 6.5,
    caption: 'Even the wonders of the far world fell silent.',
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
  {
    zone: 'home', dur: 8.5,
    caption: 'But one archer still carries the Blue Banner.',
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
    const shot = SHOTS[this.index];
    if (this.t >= shot.dur) {
      if (this.index + 1 >= SHOTS.length) {
        this.finish();
        return;
      }
      this.enter(this.index + 1);
    }
    const cur = SHOTS[this.index];
    cur.update?.(this.t, this.host);

    // Fades: in from white when a location starts, out to white before a location change.
    const zoneChangeNext = this.index + 1 < SHOTS.length && this.shotZone(this.index + 1) !== this.shotZone(this.index);
    const isLast = this.index === SHOTS.length - 1;
    const prevSame = this.index > 0 && this.shotZone(this.index - 1) === this.shotZone(this.index);
    let fade = prevSame ? 0 : 1 - smoothstep(0, 0.9, this.t);
    if (zoneChangeNext || isLast) fade = Math.max(fade, smoothstep(cur.dur - 0.6, cur.dur, this.t));
    o.fade(fade);

    const showCaption = cur.caption && this.t > 0.5 && this.t < cur.dur - 0.5;
    o.setCaption(showCaption ? cur.caption! : '');

    if (isLast && !this.slammed && this.t >= SLAM_AT) {
      this.slammed = true;
      o.setCaption('');
      o.slam();
      this.host.flash(0.9);
      this.host.slamSound();
    }
    this.host.music(isLast ? 0.9 : 0.25 + this.index * 0.08);
    this.placeCamera(dt);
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
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('pointerdown', this.onKey);
    this.host.overlay.show(false);
    this.host.attract.input.releaseAll();
  }
}

export function introSeen(): boolean {
  try {
    return localStorage.getItem(INTRO_SEEN_KEY) === '1';
  } catch {
    return true;
  }
}

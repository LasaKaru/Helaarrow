import * as THREE from 'three';
import { t } from '../i18n';
import type { CutShot, Cutscene, ScenePoint } from '../../shared/story';
import { terrainHeight } from '../../shared/terrain';
import { frameShot, linePace, spotStance, type Cue, type Stance } from '../../shared/cinema';
import { clamp, smoothstep } from '../core/math';
import type { CinematicOverlay } from '../ui/Cinematic';
import { CutsceneCast, type CastHost } from './CutsceneCast';

const ease = (k: number): number => k * k * (3 - 2 * k);
/** Seconds a key (or button) must be held to skip a cutscene. */
const SKIP_HOLD = 0.75;

/** Hooks into the rest of the game while a scene plays. */
export interface CutsceneHooks {
  cast: CastHost;
  /** A gamepad button (or touch) is being held: counts toward skipping. */
  skipHeld?(): boolean;
  cue?(cue: Cue): void;
  /** World time scale (slow motion); 1 when the scene ends. */
  timeScale?(s: number): void;
  music?(mood: Cutscene['music'] | null): void;
  /** True if the camera cannot be at this point (walls, roofs). */
  blocked?(x: number, y: number, z: number): boolean;
}

/**
 * Plays a cutscene in-engine (README §5.6, J1): letterboxed shots either on
 * fixed camera paths or framed on a staged cast (close-ups, over-the-shoulder
 * dialogue, two-shots, reveals, orbits, aerials), subtitled and voiced lines
 * with the speaker's mouth moving, paper-white / hard / ink-wipe / black
 * cuts, title cards, sound cues, slow motion and a handheld camera. Hold any
 * key or button to skip.
 */
export class CutscenePlayer {
  private scene: Cutscene | null = null;
  private onDone: (() => void) | null = null;
  private index = 0;
  private t = 0;
  private elapsed = 0;
  private skipT = -1;
  private holding = false;
  private hold = 0;
  private started = -1;
  private readonly anchor = new THREE.Vector3();
  private readonly _a = new THREE.Vector3();
  private readonly _b = new THREE.Vector3();
  private readonly _c = new THREE.Vector3();
  private cast: CutsceneCast | null = null;
  private hooks: CutsceneHooks | null = null;
  /** The line being spoken (for '@speaker' framings). */
  private speaking: string | null = null;
  private readonly onDown = (e: Event): void => {
    if ((e as KeyboardEvent).repeat) return;
    this.holding = true;
  };
  private readonly onUp = (): void => {
    this.holding = false;
  };

  /** Last line started (shot index × 100 + line), so each line is voiced once. */
  private lineId = -1;
  /**
   * A new line begins: voice it and move the speaker's mouth. Return the
   * length of a recorded take, and the shot slows to let it finish (V1).
   */
  onLine: ((speaker: string, text: string) => number | void) | null = null;
  /** Shot time per real second: below 1 while a voiced line needs longer than its slot. */
  private pace = 1;
  /** A cutscene starts (fetch its voice takes). */
  onPlay: ((scene: Cutscene) => void) | null = null;
  /** The cutscene ended or was skipped (silence the voice). */
  onStop: (() => void) | null = null;

  constructor(private readonly overlay: CinematicOverlay, private readonly camera: THREE.PerspectiveCamera, private readonly playerPos: () => THREE.Vector3) {}

  /** Connect the stage (call once the world exists). */
  attach(hooks: CutsceneHooks): void {
    this.hooks = hooks;
    this.cast = new CutsceneCast(hooks.cast);
  }

  /** What the current shot looks at: the depth of field keeps it sharp (I9). */
  readonly focusPoint = new THREE.Vector3();

  get active(): boolean {
    return this.scene !== null;
  }

  play(scene: Cutscene, onDone: () => void): void {
    if (this.scene) this.cleanup();
    this.scene = scene;
    this.onDone = onDone;
    this.index = 0;
    this.t = 0;
    this.elapsed = 0;
    this.skipT = -1;
    this.hold = 0;
    this.holding = false;
    this.lineId = -1;
    this.pace = 1;
    this.started = -1;
    this.speaking = null;
    this.anchor.copy(this.playerPos());
    this.onPlay?.(scene);
    if (scene.cast?.length && this.cast) this.cast.stage(scene.cast, !!scene.anchored);
    this.hooks?.music?.(scene.music ?? null);
    this.overlay.show(true);
    this.overlay.fadeTone('white');
    this.overlay.fade(1);
    window.addEventListener('keydown', this.onDown);
    window.addEventListener('keyup', this.onUp);
    window.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('blur', this.onUp);
  }

  /** Move a cast member's mouth for a spoken line; false when the speaker is not on stage. */
  lip(speaker: string, seconds: number): boolean {
    return !!this.scene && !!this.cast?.talk(speaker, seconds);
  }

  /** Advance; places the camera while active. */
  update(dt: number): void {
    const sc = this.scene;
    if (!sc) return;
    this.elapsed += dt;
    // Hold to skip: a tap only shows the hint.
    const held = this.holding || !!this.hooks?.skipHeld?.();
    this.hold = held && this.elapsed > 0.5 ? this.hold + dt : Math.max(0, this.hold - dt * 2);
    if (this.skipT < 0 && this.hold >= SKIP_HOLD) this.skipT = 0;
    this.overlay.skipHold(this.elapsed > 1.2 && this.skipT < 0, t('Hold to skip'), this.hold / SKIP_HOLD);
    if (this.skipT >= 0) {
      this.skipT += dt;
      this.overlay.fade(clamp(this.skipT / 0.3, 0, 1));
      this.cast?.update(dt);
      if (this.skipT >= 0.35) this.finish();
      else this.place();
      return;
    }
    this.t += dt * this.pace;
    let shot = sc.shots[this.index];
    if (this.t >= shot.dur) {
      if (this.index + 1 >= sc.shots.length) {
        this.finish();
        return;
      }
      this.index++;
      this.t = 0;
      this.pace = 1;
      shot = sc.shots[this.index];
    }
    if (this.started !== this.index) this.begin(shot);
    this.transition(shot, sc.shots.length);
    this.lines(shot);
    this.cast?.update(dt);
    this.place();
  }

  /** A shot starts: directions, sounds, cards, slow motion. */
  private begin(shot: CutShot): void {
    this.started = this.index;
    if (shot.act && this.cast) this.cast.direct(shot.act);
    if (shot.cue) this.hooks?.cue?.(shot.cue);
    this.overlay.card(shot.card ? { title: t(shot.card.title), sub: shot.card.sub ? t(shot.card.sub) : undefined } : null);
    this.hooks?.timeScale?.(shot.slowmo ?? 1);
    this.overlay.fadeTone(shot.cut === 'black' ? 'black' : 'white');
  }

  /** How the shot cuts in (and the scene fades out at the very end). */
  private transition(shot: CutShot, count: number): void {
    const first = this.index === 0;
    const last = this.index === count - 1;
    const cut = shot.cut ?? 'white';
    let fade = 0;
    if (first) fade = 1 - smoothstep(0, cut === 'black' ? 1 : 0.7, this.t);
    else if (cut === 'white') fade = 1 - smoothstep(0, 0.3, this.t);
    else if (cut === 'black') fade = 1 - smoothstep(0, 0.6, this.t);
    if (last) fade = Math.max(fade, smoothstep(shot.dur - 0.5, shot.dur, this.t));
    this.overlay.fade(fade);
    this.overlay.wipe(cut === 'ink' && !first ? 1 + clamp(this.t / 0.5, 0, 1) : 0);
  }

  private lines(shot: CutShot): void {
    const lines = shot.lines ?? [];
    if (!lines.length) {
      this.overlay.setLine('', '', 0);
      return;
    }
    const per = shot.dur / lines.length;
    const li = Math.min(lines.length - 1, Math.floor(this.t / per));
    const lt = this.t - li * per;
    const l = lines[li];
    this.speaking = l.speaker;
    const id = this.index * 100 + li;
    if (id !== this.lineId && lt > 0.2) {
      this.lineId = id;
      const said = this.onLine?.(l.speaker, l.text);
      // The line's slot runs at this pace so the take ends just before it does.
      this.pace = typeof said === 'number' && said > 0 ? linePace(per - lt, said) : 1;
    }
    // Typed out at a reading pace, finished well before the line ends.
    const text = t(l.text);
    const cps = Math.max(28, text.length / Math.max(0.5, per * 0.6));
    const on = lt > 0.2 && lt < per - 0.2;
    this.overlay.setLine(on ? t(l.speaker) : '', on ? text : '', (lt - 0.2) * cps);
  }

  private point(p: ScenePoint, rel: boolean, out: THREE.Vector3): THREE.Vector3 {
    if (rel) return out.set(this.anchor.x + p[0], this.anchor.y + p[1], this.anchor.z + p[2]);
    return out.set(p[0], terrainHeight(p[0], p[2]) + p[1], p[2]);
  }

  /** Resolve a framing's subject or target: an actor, '@speaker', '@listener', or a spot. */
  private stanceOf(ref: string | [number, number] | [number, number, number] | undefined): Stance | null {
    if (ref === undefined || !this.cast) return null;
    if (typeof ref !== 'string') {
      const [x, z] = this.cast.spot(ref);
      const s = spotStance(ref, terrainHeight(x, z));
      s.x = x;
      s.z = z;
      return s;
    }
    let id: string | null = ref;
    if (ref === '@speaker') id = this.speaking ? this.cast.speakerId(this.speaking) : null;
    else if (ref === '@listener') id = this.cast.listenerFor(this.speaking ? this.cast.speakerId(this.speaking) : null);
    if (ref === '@speaker' && !id) id = this.cast.listenerFor(null);
    return id ? this.cast.stance(id) : null;
  }

  private place(): void {
    const sc = this.scene;
    if (!sc) return;
    const shot = sc.shots[this.index];
    const k = ease(clamp(this.t / shot.dur, 0, 1));
    let fov = shot.fov ?? 46;
    const f = shot.frame;
    const A = f ? this.stanceOf(f.a) : null;
    if (f && A) {
      const B = this.stanceOf(f.b);
      const key = frameShot(f, A, B, k);
      this.camera.position.set(key.pos[0], key.pos[1], key.pos[2]);
      this._a.set(key.look[0], key.look[1], key.look[2]);
      fov = shot.fov ?? key.fov;
    } else {
      const rel = !!shot.player;
      const from = shot.from ?? [8, 4, 8], to = shot.to ?? from, look = shot.look ?? [0, 1.4, 0];
      const pos = this.point(from, rel, this._b).lerp(this.point(to, rel, this._c), k);
      this.camera.position.copy(pos);
      this.point(look, rel, this._b).lerp(this.point(shot.lookTo ?? look, rel, this._c), k);
      this._a.copy(this._b);
    }
    // Handheld: a slow wander on two frequencies.
    if (shot.shake) {
      const e = this.elapsed;
      const s = shot.shake;
      this.camera.position.x += (Math.sin(e * 1.7) + Math.sin(e * 4.3) * 0.4) * s;
      this.camera.position.y += (Math.sin(e * 2.1 + 1) + Math.sin(e * 5.2) * 0.3) * s * 0.7;
      this._a.x += Math.sin(e * 1.3 + 2) * s * 0.6;
    }
    this.unblock();
    this.camera.position.y = Math.max(this.camera.position.y, terrainHeight(this.camera.position.x, this.camera.position.z) + 0.4);
    this.camera.lookAt(this._a);
    this.focusPoint.copy(this._a);
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /** A framed camera that ends up inside a wall or roof moves in toward what it looks at. */
  private unblock(): void {
    const blocked = this.hooks?.blocked;
    if (!blocked) return;
    const c = this.camera.position;
    if (!blocked(c.x, c.y, c.z)) return;
    const from = this._b.copy(this._a);
    for (let i = 1; i <= 12; i++) {
      this._c.copy(from).lerp(c, 1 - i / 12);
      if (!blocked(this._c.x, this._c.y, this._c.z)) {
        c.copy(this._c);
        return;
      }
    }
  }

  private cleanup(): void {
    window.removeEventListener('keydown', this.onDown);
    window.removeEventListener('keyup', this.onUp);
    window.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('blur', this.onUp);
    this.cast?.clear();
    this.hooks?.timeScale?.(1);
    this.hooks?.music?.(null);
    this.scene = null;
    this.overlay.show(false);
    this.overlay.fade(0);
    this.onStop?.();
  }

  private finish(): void {
    this.cleanup();
    const cb = this.onDone;
    this.onDone = null;
    cb?.();
  }

  /** Stop without running the completion callback (leaving the game). */
  abort(): void {
    if (!this.scene) return;
    this.onDone = null;
    this.finish();
  }
}

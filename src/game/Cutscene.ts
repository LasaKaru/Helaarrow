import * as THREE from 'three';
import { t } from '../i18n';
import type { Cutscene, ScenePoint } from '../../shared/story';
import { terrainHeight } from '../../shared/terrain';
import { clamp, smoothstep } from '../core/math';
import type { CinematicOverlay } from '../ui/Cinematic';

const ease = (k: number): number => k * k * (3 - 2 * k);

/**
 * Plays a story cutscene in-engine (README §5.6): letterboxed camera moves
 * framed on world points or around the hero, subtitled lines with the
 * speaker's name, paper-white cuts between shots, and any key to skip.
 */
export class CutscenePlayer {
  private scene: Cutscene | null = null;
  private onDone: (() => void) | null = null;
  private index = 0;
  private t = 0;
  private elapsed = 0;
  private skipT = -1;
  private readonly anchor = new THREE.Vector3();
  private readonly _a = new THREE.Vector3();
  private readonly _b = new THREE.Vector3();
  private readonly onKey = (e: Event): void => {
    if ((e as KeyboardEvent).repeat || this.elapsed < 0.8 || this.skipT >= 0) return;
    this.skipT = 0;
  };

  /** Last line started (shot index × 100 + line), so each line is voiced once. */
  private lineId = -1;
  /** A new line begins: voice it and move the speaker's mouth. */
  onLine: ((speaker: string, text: string) => void) | null = null;
  /** The cutscene ended or was skipped (silence the voice). */
  onStop: (() => void) | null = null;

  constructor(private readonly overlay: CinematicOverlay, private readonly camera: THREE.PerspectiveCamera, private readonly playerPos: () => THREE.Vector3) {}

  /** What the current shot looks at: the depth of field keeps it sharp (I9). */
  readonly focusPoint = new THREE.Vector3();

  get active(): boolean {
    return this.scene !== null;
  }

  play(scene: Cutscene, onDone: () => void): void {
    this.scene = scene;
    this.onDone = onDone;
    this.index = 0;
    this.t = 0;
    this.elapsed = 0;
    this.skipT = -1;
    this.lineId = -1;
    this.anchor.copy(this.playerPos());
    this.overlay.show(true);
    this.overlay.fade(1);
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('pointerdown', this.onKey);
  }

  /** Advance; places the camera while active. */
  update(dt: number): void {
    const sc = this.scene;
    if (!sc) return;
    this.elapsed += dt;
    this.overlay.showSkip(this.elapsed > 1.2 && this.skipT < 0);
    if (this.skipT >= 0) {
      this.skipT += dt;
      this.overlay.fade(clamp(this.skipT / 0.3, 0, 1));
      if (this.skipT >= 0.35) this.finish();
      else this.place();
      return;
    }
    this.t += dt;
    let shot = sc.shots[this.index];
    if (this.t >= shot.dur) {
      if (this.index + 1 >= sc.shots.length) {
        this.finish();
        return;
      }
      this.index++;
      this.t = 0;
      shot = sc.shots[this.index];
    }
    // A quick white cut in at each shot, and out at the very end.
    const last = this.index === sc.shots.length - 1;
    let fade = 1 - smoothstep(0, this.index === 0 ? 0.7 : 0.3, this.t);
    if (last) fade = Math.max(fade, smoothstep(shot.dur - 0.5, shot.dur, this.t));
    this.overlay.fade(fade);
    const lines = shot.lines ?? [];
    if (lines.length) {
      const per = shot.dur / lines.length;
      const li = Math.min(lines.length - 1, Math.floor(this.t / per));
      const lt = this.t - li * per;
      const l = lines[li];
      const id = this.index * 100 + li;
      if (id !== this.lineId && lt > 0.2) {
        this.lineId = id;
        this.onLine?.(l.speaker, l.text);
      }
      // Typed out at a reading pace, finished well before the line ends.
      const text = t(l.text);
      const cps = Math.max(28, text.length / Math.max(0.5, per * 0.6));
      this.overlay.setLine(lt > 0.2 && lt < per - 0.2 ? t(l.speaker) : '', lt > 0.2 && lt < per - 0.2 ? text : '', (lt - 0.2) * cps);
    } else this.overlay.setLine('', '', 0);
    this.place();
  }

  private point(p: ScenePoint, rel: boolean, out: THREE.Vector3): THREE.Vector3 {
    if (rel) return out.set(this.anchor.x + p[0], this.anchor.y + p[1], this.anchor.z + p[2]);
    return out.set(p[0], terrainHeight(p[0], p[2]) + p[1], p[2]);
  }

  private place(): void {
    const sc = this.scene;
    if (!sc) return;
    const shot = sc.shots[this.index];
    const k = ease(clamp(this.t / shot.dur, 0, 1));
    const rel = !!shot.player;
    const pos = this.point(shot.from, rel, this._a).lerp(this.point(shot.to, rel, this._b), k);
    this.camera.position.copy(pos);
    this.camera.position.y = Math.max(pos.y, terrainHeight(pos.x, pos.z) + 0.4);
    const look = this.point(shot.look, rel, this._a).lerp(this.point(shot.lookTo ?? shot.look, rel, this._b), k);
    this.camera.lookAt(look);
    this.focusPoint.copy(look);
    const fov = shot.fov ?? 46;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  private finish(): void {
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('pointerdown', this.onKey);
    this.scene = null;
    this.overlay.show(false);
    this.overlay.fade(0);
    this.onStop?.();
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

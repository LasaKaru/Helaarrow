import * as THREE from 'three';
import { parsePhotoBest, scorePhoto, themeFor, type PhotoBest, type PhotoTheme, type Seen, type Subject } from '../../shared/photocontest';

const KEY = 'helarrow.photo.v1';

export interface ContestHost {
  week(): number;
  /** World positions of every subject of a kind. */
  subjects(kind: Subject): THREE.Vector3[];
  /** Is the straight line from the eye to this point clear of terrain and buildings? */
  clear(eye: THREE.Vector3, p: THREE.Vector3): boolean;
  conditions(): { night: boolean; rain: boolean; snow: boolean };
  submit(score: number): void;
  toast(text: string): void;
}

/**
 * The weekly photo contest (G20): judges every captured picture against
 * the week's theme, keeps your best of the week (with a small thumbnail)
 * on this device and posts it to the weekly photo board.
 */
export class PhotoContest {
  constructor(private readonly host: ContestHost) {}

  get theme(): PhotoTheme {
    return themeFor(this.host.week());
  }

  best(): PhotoBest | null {
    try {
      return parsePhotoBest(JSON.parse(localStorage.getItem(KEY) ?? 'null'), this.host.week());
    } catch {
      return null;
    }
  }

  /** Announce the theme when photo mode opens. */
  announce(): void {
    const t = this.theme, b = this.best();
    this.host.toast(`📸 This week’s photo contest: ${t.name} — ${t.text}${b ? ` · your best ${b.score}` : ''}`);
  }

  /** Judge a picture just taken from this camera; `canvas` is the frame for the thumbnail. */
  judge(camera: THREE.PerspectiveCamera, canvas: HTMLCanvasElement): number {
    const t = this.theme;
    camera.updateMatrixWorld();
    const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const seen: Seen[] = [];
    for (const p of this.host.subjects(t.subject)) {
      const dist = p.distanceTo(eye);
      if (dist > t.range * 1.2) continue;
      const ndc = p.clone().project(camera);
      if (ndc.z > 1 || Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1) continue;
      if (!this.host.clear(eye, p)) continue;
      seen.push({ x: ndc.x, y: ndc.y, dist });
    }
    const { score, parts } = scorePhoto(t, seen, this.host.conditions());
    if (score <= 0) {
      this.host.toast(`📸 ${t.name}: no score — ${t.when && seen.length ? `it needs ${t.when === 'day' ? 'daylight' : t.when}` : t.text.toLowerCase()}`);
      return 0;
    }
    const prev = this.best();
    if (!prev || score > prev.score) {
      try {
        localStorage.setItem(KEY, JSON.stringify({ week: this.host.week(), score, thumb: this.thumb(canvas) }));
      } catch {
        /* storage full: the score still goes to the board */
      }
      this.host.submit(score);
    }
    this.host.toast(`📸 ${t.name}: ${score} points (subject ${parts.subject}, numbers ${parts.count}, framing ${parts.thirds}, size ${parts.size}, light ${parts.light})${prev && prev.score >= score ? ` · your best is ${prev.score}` : ' · a new best!'}`);
    return score;
  }

  private thumb(src: HTMLCanvasElement): string {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = Math.round((320 * src.height) / Math.max(1, src.width));
    c.getContext('2d')?.drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.7);
  }
}

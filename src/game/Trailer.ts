import * as THREE from 'three';
import { h } from '../ui/dom';
import { t } from '../i18n';
import {
  MAX_KEYS, PRESETS, decodePath, duration, encodePath, preset, sample,
  type CamKey, type Ease, type PresetId, type PresetInput, type Vec3,
} from '../../shared/camerapath';

export interface TrailerHost {
  readonly camera: THREE.PerspectiveCamera;
  readonly canvas: HTMLCanvasElement;
  /** Zone layout for presets. */
  zone(): PresetInput;
  /** Where the hero stands (orbit preset). */
  focus(): Vec3;
  /** Game audio as a stream for recordings (null when audio is off). */
  audioStream(): MediaStream | null;
  showHero(on: boolean): void;
  /** Leave trailer mode back to photo mode. */
  exit(): void;
  click(): void;
  toast(text: string): void;
}

const ASPECT = 2.39;

/**
 * Trailer capture mode (README §15.2): keyframe a camera path from the photo
 * camera (or load a preset built from the zone), preview it, and record it —
 * canvas plus game audio — to a WebM with MediaRecorder. Letterbox bars and an
 * end title card are drawn into the recorded frames, not just the page.
 */
export class Trailer {
  active = false;
  playing = false;
  keys: CamKey[] = [];
  /** World speed during playback (1 real time, 0.5 slow motion, 0 frozen). */
  timeScale = 1;
  letterbox = true;
  titleCard = true;
  /** Wall-clock start of playback: the path keeps real time even when frames drop. */
  private startedAt = 0;
  private readonly panel: HTMLDivElement;
  private readonly bars: HTMLDivElement;
  private readonly card: HTMLDivElement;
  private readonly comp = document.createElement('canvas');
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private presetId: PresetId = 'orbit';

  constructor(parent: HTMLElement, private readonly host: TrailerHost) {
    this.panel = h('div', { class: 'photo-panel trailer-panel hidden' });
    this.bars = h('div', { class: 'trailer-bars hidden' }, h('i'), h('i'));
    this.card = h('div', { class: 'trailer-card hidden' }, h('b', { text: 'HELARROW' }), h('span', { text: 'Draw the line. Loose the arrow.' }));
    parent.append(this.bars, this.card, this.panel);
  }

  enter(): void {
    this.active = true;
    this.build();
    this.panel.classList.remove('hidden');
  }

  exit(): void {
    this.stop();
    this.active = false;
    this.panel.classList.add('hidden');
  }

  /** Add a key at the camera's current pose. */
  addKey(): void {
    if (this.keys.length >= MAX_KEYS) return;
    const c = this.host.camera;
    const dir = c.getWorldDirection(new THREE.Vector3());
    const p = c.position;
    // Invert the photo camera's up-vector roll.
    const yaw = Math.atan2(dir.x, dir.z);
    const roll = Math.atan2(c.up.x * Math.cos(yaw) - c.up.z * Math.sin(yaw), c.up.y);
    this.keys.push({ pos: [p.x, p.y, p.z], target: [p.x + dir.x * 10, p.y + dir.y * 10, p.z + dir.z * 10], fov: c.fov, roll, dur: 3, ease: 'smooth' });
    this.build();
  }

  private build(): void {
    const p = this.panel;
    p.innerHTML = '';
    const btn = (label: string, fn: () => void, cls = ''): HTMLButtonElement =>
      h('button', { class: `btn ${cls}`, onclick: () => { this.host.click(); fn(); } }, t(label));
    const check = (label: string, on: boolean, set: (v: boolean) => void): HTMLElement => {
      const inp = h('input', { type: 'checkbox' }) as HTMLInputElement;
      inp.checked = on;
      inp.addEventListener('change', () => set(inp.checked));
      return h('label', { class: 'row check' }, inp, h('span', { text: t(label) }));
    };
    const list = h('div', { class: 'trailer-keys' }, ...this.keys.map((k, i) => {
      const dur = h('input', { class: 'field', type: 'number', min: 0.2, max: 60, step: 0.1, value: String(k.dur) }) as HTMLInputElement;
      dur.addEventListener('change', () => { k.dur = Math.max(0.2, Math.min(60, Number(dur.value) || 3)); this.build(); });
      const ease = h('select', { class: 'field' }, ...(['smooth', 'linear', 'in', 'out'] as Ease[]).map((e) => h('option', { value: e, text: e, selected: k.ease === e }))) as HTMLSelectElement;
      ease.addEventListener('change', () => { k.ease = ease.value as Ease; });
      return h('div', { class: 'row trailer-key' }, h('b', { text: `#${i + 1}` }),
        i < this.keys.length - 1 ? dur : h('span', { class: 'small', text: t('end') }), i < this.keys.length - 1 ? ease : null,
        btn('Go', () => this.goTo(i), 'ghost chip'),
        btn('×', () => { this.keys.splice(i, 1); this.build(); }, 'ghost chip'));
    }));
    const presetSel = h('select', { class: 'field' }, ...PRESETS.map((x) => h('option', { value: x.id, text: t(x.name), selected: x.id === this.presetId }))) as HTMLSelectElement;
    presetSel.addEventListener('change', () => { this.presetId = presetSel.value as PresetId; });
    const time = h('select', { class: 'field' },
      h('option', { value: '1', text: t('Real time'), selected: this.timeScale === 1 }),
      h('option', { value: '0.4', text: t('Slow motion'), selected: this.timeScale === 0.4 }),
      h('option', { value: '0', text: t('Frozen'), selected: this.timeScale === 0 })) as HTMLSelectElement;
    time.addEventListener('change', () => { this.timeScale = Number(time.value); });
    const code = h('input', { class: 'field', placeholder: 'HLC1.…', value: '' }) as HTMLInputElement;
    const total = duration(this.keys);
    p.append(
      h('h2', { text: t('Trailer camera') }),
      h('p', { class: 'lead small', text: t('Fly the photo camera, add keys along a move, then preview or record. Esc stops playback.') }),
      h('div', { class: 'row' }, btn('+ Add key from view', () => this.addKey(), 'primary'), btn('Clear', () => { this.keys = []; this.build(); }, 'ghost')),
      list,
      h('p', { class: 'small', text: `${this.keys.length} ${t('keys')} · ${total.toFixed(1)} s` }),
      h('div', { class: 'row' }, presetSel, btn('Load preset', () => { this.keys = preset(this.presetId, this.host.zone(), this.host.focus()); this.build(); })),
      h('label', { class: 'row' }, h('span', { text: t('Time') }), time),
      check('Letterbox 2.39:1', this.letterbox, (v) => { this.letterbox = v; }),
      check('End title card', this.titleCard, (v) => { this.titleCard = v; }),
      check('Show hero', true, (v) => this.host.showHero(v)),
      h('div', { class: 'row' }, code,
        btn('Copy code', () => { code.value = encodePath(this.keys); void navigator.clipboard?.writeText(code.value).catch(() => undefined); }, 'ghost'),
        btn('Load code', () => {
          const k = decodePath(code.value);
          if (k) { this.keys = k; this.build(); } else this.host.toast(t('That camera code is not valid'));
        }, 'ghost')),
      h('div', { class: 'stack row-end' },
        btn('‹ Back', () => this.host.exit(), 'ghost'),
        btn('▶ Preview', () => this.play(false)),
        btn('● Record', () => this.play(true), 'primary')),
    );
  }

  private goTo(i: number): void {
    const s = sample(this.keys, this.keys.slice(0, i).reduce((a, k) => a + Math.max(0.05, k.dur), 0));
    if (s) this.apply(s.pos, s.target, s.fov, s.roll);
  }

  play(record: boolean): void {
    if (this.keys.length < 2) {
      this.host.toast(t('Add at least two keys first'));
      return;
    }
    this.startedAt = performance.now();
    this.playing = true;
    this.panel.classList.add('hidden');
    this.bars.classList.toggle('hidden', !this.letterbox);
    if (record) this.startRecording();
  }

  /** Stop playback (and finish a recording). */
  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    this.bars.classList.add('hidden');
    this.card.classList.add('hidden');
    this.card.style.opacity = '0';
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
    if (this.active) this.panel.classList.remove('hidden');
  }

  get recording(): boolean {
    return !!this.recorder && this.recorder.state === 'recording';
  }

  /** Seconds into playback. */
  get time(): number {
    return this.playing ? (performance.now() - this.startedAt) / 1000 : 0;
  }

  /** Jump playback to `s` seconds (tests, scrubbing). */
  seek(s: number): void {
    this.startedAt = performance.now() - s * 1000;
  }

  /** Drive the camera from the wall clock. */
  update(): void {
    if (!this.playing) return;
    const total = duration(this.keys);
    const tail = this.titleCard ? 2.5 : 0;
    const s = sample(this.keys, Math.min(this.time, total));
    if (s) this.apply(s.pos, s.target, s.fov, s.roll);
    // Title card fades in over the last moments and holds after the move ends.
    const cardK = this.titleCard ? Math.max(0, Math.min(1, (this.time - (total - 1)) / 1.5)) : 0;
    this.card.classList.toggle('hidden', cardK <= 0);
    this.card.style.opacity = String(cardK);
    this.cardK = cardK;
    if (this.time >= total + tail) this.stop();
  }

  private cardK = 0;

  private apply(pos: Vec3, target: Vec3, fov: number, roll: number): void {
    const c = this.host.camera;
    c.position.set(pos[0], pos[1], pos[2]);
    const yaw = Math.atan2(target[0] - pos[0], target[2] - pos[2]);
    c.up.set(Math.sin(roll) * Math.cos(yaw), Math.cos(roll), -Math.sin(roll) * Math.sin(yaw));
    c.lookAt(target[0], target[1], target[2]);
    if (Math.abs(c.fov - fov) > 0.01) {
      c.fov = fov;
      c.updateProjectionMatrix();
    }
  }

  private startRecording(): void {
    if (typeof MediaRecorder === 'undefined' || !this.comp.captureStream) {
      this.host.toast(t('Recording is not supported in this browser — previewing instead'));
      return;
    }
    const src = this.host.canvas;
    this.comp.width = src.width;
    this.comp.height = src.height;
    const stream = this.comp.captureStream(60);
    const audio = this.host.audioStream();
    audio?.getAudioTracks().forEach((tr) => stream.addTrack(tr));
    const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
    this.chunks = [];
    const rec = new MediaRecorder(stream, { mimeType: type || undefined, videoBitsPerSecond: 12_000_000 });
    rec.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); };
    rec.onstop = () => {
      const blob = new Blob(this.chunks, { type: 'video/webm' });
      this.chunks = [];
      this.recorder = null;
      if (blob.size === 0) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `helarrow-trailer-${new Date().toISOString().replace(/[:.]/g, '-')}.webm`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      this.host.toast(t('Trailer saved'));
    };
    rec.start(500);
    this.recorder = rec;
  }

  /** Copy the rendered frame into the recording canvas with bars and title card. Call right after rendering. */
  composite(): void {
    if (!this.recording) return;
    const src = this.host.canvas;
    const c = this.comp;
    if (c.width !== src.width || c.height !== src.height) {
      c.width = src.width;
      c.height = src.height;
    }
    const g = c.getContext('2d')!;
    g.drawImage(src, 0, 0);
    if (this.letterbox) {
      const bar = Math.max(0, (c.height - c.width / ASPECT) / 2);
      g.fillStyle = '#000';
      g.fillRect(0, 0, c.width, bar);
      g.fillRect(0, c.height - bar, c.width, bar);
    }
    if (this.cardK > 0) {
      g.save();
      g.globalAlpha = this.cardK;
      g.fillStyle = 'rgba(239, 237, 230, 0.55)';
      g.fillRect(0, 0, c.width, c.height);
      const size = Math.round(c.height * 0.16);
      g.font = `${size}px Bangers, Impact, sans-serif`;
      g.textAlign = 'center';
      g.fillStyle = '#e0102f';
      g.fillText('HELARROW', c.width / 2 + size * 0.05, c.height / 2 + size * 0.05);
      g.fillStyle = '#111';
      g.fillText('HELARROW', c.width / 2, c.height / 2);
      g.font = `${Math.round(size * 0.22)}px 'Permanent Marker', sans-serif`;
      g.fillText('Draw the line. Loose the arrow.', c.width / 2, c.height / 2 + size * 0.45);
      g.restore();
    }
  }
}

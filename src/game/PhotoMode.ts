import { LOOKS, LOOK_NAMES } from '../../shared/look';
import * as THREE from 'three';
import { h } from '../ui/dom';
import { translateTree } from '../i18n';
import type { InputLike } from '../core/Input';
import { EMOTES } from '../../shared/emotes';
import { INKS } from '../../shared/inks';
import { clamp } from '../core/math';
import { terrainHeight } from '../../shared/terrain';
import { WEATHER, WEATHER_KINDS, type WeatherKind } from '../../shared/weather';

export interface PhotoHost {
  readonly camera: THREE.PerspectiveCamera;
  setInk(id: number): void;
  pose(emote: number): void;
  showHero(on: boolean): void;
  capture(watermark: boolean): void;
  /** Open the trailer camera (keyframed moves + recording). */
  trailer(): void;
  /** Weekly featured photos (L3): submit your best of the week, and see the featured ones. */
  submitBest?(): void;
  featured?(): void;
  click(): void;
  exit(): void;
  /** The Living World look (R5): read and set it for the shot. */
  worldLook?(): string;
  setWorldLook?(look: string): void;
}

/** Look tweaks the post pass reads while photo mode is open. */
export interface PhotoLook {
  outlines: number;
  grain: number;
  saturation: number;
  vignette: number;
  night: number;
  /** Forced weather while in photo mode (null = live weather). */
  weather: WeatherKind | null;
}

/**
 * Photo mode (README §15): the world freezes (or crawls in slow motion),
 * a free camera flies anywhere near the action, and a panel tunes ink,
 * line weight, grain, colour, vignette and time of day before capturing
 * a PNG.
 */
export class PhotoMode {
  active = false;
  readonly panel: HTMLDivElement;
  readonly look: PhotoLook = { outlines: 1, grain: 1, saturation: 1, vignette: 1, night: 0, weather: null };
  timeScale = 0;
  private yaw = 0;
  private pitch = 0;
  private roll = 0;
  private fov = 55;
  private readonly pos = new THREE.Vector3();
  private readonly anchor = new THREE.Vector3();
  private watermark = true;
  /** The look before photo mode, restored on leaving (R5). */
  private lookBefore: string | null = null;

  constructor(parent: HTMLElement, private readonly host: PhotoHost) {
    this.panel = h('div', { class: 'photo-panel hidden' });
    parent.append(this.panel);
    this.build();
  }

  private build(): void {
    const p = this.panel;
    p.innerHTML = '';
    const slider = (label: string, get: () => number, set: (v: number) => void, min: number, max: number, step: number): HTMLElement => {
      const inp = h('input', { type: 'range', min, max, step, value: String(get()) }) as HTMLInputElement;
      inp.addEventListener('input', () => set(Number(inp.value)));
      return h('label', { class: 'row' }, h('span', { text: label }), inp);
    };
    const check = (label: string, on: boolean, set: (v: boolean) => void): HTMLElement => {
      const inp = h('input', { type: 'checkbox' }) as HTMLInputElement;
      inp.checked = on;
      inp.addEventListener('change', () => set(inp.checked));
      return h('label', { class: 'row check' }, inp, h('span', { text: label }));
    };
    const inks = h('div', { class: 'chips' }, ...INKS.map((ink, i) =>
      h('button', { class: 'btn chip', style: `--chip:${ink.trail}`, onclick: () => { this.host.click(); this.host.setInk(i); } }, ink.name)));
    const poses = h('div', { class: 'chips' },
      h('button', { class: 'btn chip', onclick: () => { this.host.click(); this.host.pose(-1); } }, 'Idle'),
      ...EMOTES.map((e) => h('button', { class: 'btn chip', title: e.name, onclick: () => { this.host.click(); this.host.pose(e.id); } }, `${e.icon} ${e.name}`)));
    const time = h('select', { class: 'field' },
      h('option', { value: '0', text: 'Frozen' }), h('option', { value: '0.15', text: 'Slow motion' }), h('option', { value: '1', text: 'Real time' })) as HTMLSelectElement;
    time.addEventListener('change', () => { this.timeScale = Number(time.value); });
    const weather = h('select', { class: 'field' }, h('option', { value: '', text: 'Live' }),
      ...WEATHER_KINDS.map((k) => h('option', { value: k, text: `${WEATHER[k].icon} ${WEATHER[k].name}` }))) as HTMLSelectElement;
    weather.value = this.look.weather ?? '';
    // The Living World (R5): shoot in Ink, Painted or Realistic; your own look returns when you leave.
    const worldLook = h('select', { class: 'field' }, ...LOOKS.map((l) => h('option', { value: l, text: LOOK_NAMES[l], selected: this.host.worldLook?.() === l }))) as HTMLSelectElement;
    worldLook.addEventListener('change', () => this.host.setWorldLook?.(worldLook.value));
    weather.addEventListener('change', () => { this.look.weather = (weather.value || null) as WeatherKind | null; });
    p.append(
      h('h2', { text: 'Photo mode' }),
      h('p', { class: 'lead small', text: 'Click the view to fly: WASD + mouse, Q/E down/up, Shift faster, wheel zoom, Z/C roll. Esc returns to the menu.' }),
      h('h3', { text: 'Ink' }), inks,
      h('h3', { text: 'Look' }),
      ...(this.host.setWorldLook ? [h('label', { class: 'row' }, h('span', { text: 'Look' }), worldLook)] : []),
      slider('Ink lines', () => this.look.outlines, (v) => { this.look.outlines = v; }, 0, 2, 0.05),
      slider('Paper grain', () => this.look.grain, (v) => { this.look.grain = v; }, 0, 3, 0.05),
      slider('Colour', () => this.look.saturation, (v) => { this.look.saturation = v; }, 0, 1.6, 0.05),
      slider('Vignette', () => this.look.vignette, (v) => { this.look.vignette = v; }, 0, 3, 0.05),
      slider('Night', () => this.look.night, (v) => { this.look.night = v; }, 0, 0.9, 0.01),
      slider('Field of view', () => this.fov, (v) => { this.fov = v; }, 20, 100, 1),
      h('h3', { text: 'Scene' }),
      h('label', { class: 'row' }, h('span', { text: 'Time' }), time),
      h('label', { class: 'row' }, h('span', { text: 'Weather' }), weather),
      check('Show hero', true, (v) => this.host.showHero(v)),
      check('HELARROW watermark', this.watermark, (v) => { this.watermark = v; }),
      h('h3', { text: 'Pose' }), poses,
      h('div', { class: 'stack row-end' },
        h('button', { class: 'btn ghost', onclick: () => { this.host.click(); this.host.exit(); } }, '‹ Back'),
        h('button', { class: 'btn', onclick: () => { this.host.click(); this.host.trailer(); } }, '🎬 Trailer camera'),
        h('button', { class: 'btn primary', onclick: () => { this.host.click(); this.host.capture(this.watermark); } }, '📷 Capture')),
    );
    // Weekly featured photos (L3).
    if (this.host.featured) {
      p.append(h('div', { class: 'stack row-end' },
        h('button', { class: 'btn chip', title: 'Send your best photo of this week’s contest to the featured board', onclick: () => { this.host.click(); this.host.submitBest?.(); } }, '🏆 Submit my best'),
        h('button', { class: 'btn chip', onclick: () => { this.host.click(); this.host.featured?.(); } }, '🖼 Featured photos')));
    }
    translateTree(p);
  }

  enter(): void {
    const c = this.host.camera;
    this.active = true;
    this.pos.copy(c.position);
    this.anchor.copy(c.position);
    const dir = c.getWorldDirection(new THREE.Vector3());
    this.yaw = Math.atan2(dir.x, dir.z);
    this.pitch = Math.asin(clamp(dir.y, -1, 1));
    this.roll = 0;
    this.fov = c.fov;
    this.timeScale = 0;
    this.look.outlines = this.look.grain = this.look.saturation = this.look.vignette = 1;
    this.look.night = 0;
    this.look.weather = null;
    this.lookBefore = this.host.worldLook?.() ?? null;
    this.build();
    this.panel.classList.remove('hidden');
  }

  exit(): void {
    this.active = false;
    if (this.lookBefore !== null && this.host.worldLook?.() !== this.lookBefore) this.host.setWorldLook?.(this.lookBefore);
    this.lookBefore = null;
    this.panel.classList.add('hidden');
    const c = this.host.camera;
    c.up.set(0, 1, 0);
  }

  /** Fly the free camera; it stays within 60 m of where photo mode started and above ground. */
  update(dt: number, input: InputLike, look: { x: number; y: number }, wheel: number): void {
    this.yaw -= look.x;
    this.pitch = clamp(this.pitch - look.y, -1.5, 1.5);
    const mv = input.move();
    const speed = (input.isDown('sprint') ? 14 : 4) * dt;
    const fwd = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    this.pos.addScaledVector(fwd, mv.y * speed).addScaledVector(right, mv.x * speed);
    if (input.isDown('crow')) this.pos.y -= speed;
    if (input.isDown('interact')) this.pos.y += speed;
    if (input.isDown('dodge')) this.roll -= dt * 0.8;
    if (input.isDown('crouch')) this.roll += dt * 0.8;
    this.fov = clamp(this.fov + wheel * 3, 20, 100);
    const off = this.pos.clone().sub(this.anchor);
    if (off.length() > 60) this.pos.copy(this.anchor).addScaledVector(off.normalize(), 60);
    this.pos.y = Math.max(this.pos.y, terrainHeight(this.pos.x, this.pos.z) + 0.3);
    const c = this.host.camera;
    c.position.copy(this.pos);
    c.up.set(Math.sin(this.roll) * Math.cos(this.yaw), Math.cos(this.roll), -Math.sin(this.roll) * Math.sin(this.yaw));
    c.lookAt(this.pos.clone().add(fwd));
    if (Math.abs(c.fov - this.fov) > 0.01) {
      c.fov = this.fov;
      c.updateProjectionMatrix();
    }
  }
}

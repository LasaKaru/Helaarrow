import * as THREE from 'three';
import { PROPS, MAX_PROPS, MAX_SITES, emptyMap, encodeMap, decodeMap, type MapDef, type PropType } from '../../shared/maps';
import { terrainHeight, type ZoneId } from '../../shared/terrain';
import { ZONES } from '../../shared/zones';
import { buildProps } from '../world/CustomProps';
import type { ZoneMaterials } from '../world/zones/kit';
import type { InputLike } from '../core/Input';
import { h } from '../ui/dom';

const KEY = 'helarrow.editor.v1';
const SAVES = 'helarrow.maps.v1';

type Tool = 'prop' | 'site' | 'spawn' | 'boss' | 'erase';

export interface EditorHost {
  readonly camera: THREE.PerspectiveCamera;
  readonly scene: THREE.Scene;
  readonly canvas: HTMLElement;
  readonly mats: ZoneMaterials;
  zoneId(): number;
  switchZone(id: number): Promise<void>;
  play(map: MapDef): void;
  exit(): void;
  toast(text: string): void;
  click(): void;
  author(): string;
}

/**
 * Map editor (README §17): an orbit camera over a zone, a prop palette,
 * click to place (rotate with R, scale with +/-), right-click to erase,
 * banner sites, spawn and Warden markers, share codes, local saves, the
 * Workshop and a one-click test play.
 */
export class Editor {
  active = false;
  map: MapDef;
  private tool: Tool = 'prop';
  private prop: PropType = 'block';
  private rot = 0;
  private scale = 1;
  private readonly root = new THREE.Group();
  private built: THREE.Group | null = null;
  private ghost: THREE.Group | null = null;
  private readonly markers = new THREE.Group();
  readonly panel: HTMLDivElement;
  private readonly focus = new THREE.Vector3();
  private yaw = 0.6;
  private pitch = 0.75;
  private dist = 70;
  private readonly mouse = new THREE.Vector2(-9, -9);
  private readonly cursor = new THREE.Vector3();
  private cursorOk = false;
  private dirty = true;
  private readonly onMove = (e: PointerEvent): void => {
    const r = this.host.canvas.getBoundingClientRect();
    this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };
  private readonly onDown = (e: PointerEvent): void => {
    if (!this.active || e.target !== this.host.canvas) return;
    this.onMove(e);
    this.pick();
    if (!this.cursorOk) return;
    if (e.button === 2 || this.tool === 'erase') this.erase(this.cursor);
    else if (e.button === 0) this.place(this.cursor);
  };
  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.active || e.target !== this.host.canvas) return;
    this.dist = Math.min(260, Math.max(12, this.dist * (e.deltaY > 0 ? 1.12 : 0.89)));
  };
  private readonly noMenu = (e: Event): void => {
    if (this.active) e.preventDefault();
  };

  constructor(private readonly host: EditorHost, parent: HTMLElement) {
    this.map = this.loadDraft() ?? emptyMap(0);
    this.panel = h('div', { class: 'editor-panel hidden' });
    parent.append(this.panel);
    this.root.add(this.markers);
  }

  private loadDraft(): MapDef | null {
    try {
      const c = localStorage.getItem(KEY);
      return c ? decodeMap(c) : null;
    } catch {
      return null;
    }
  }

  private saveDraft(): void {
    try {
      localStorage.setItem(KEY, encodeMap(this.map));
    } catch {
      // Storage unavailable.
    }
  }

  async open(map?: MapDef): Promise<void> {
    if (map) this.map = map;
    if (!this.map.author) this.map.author = this.host.author();
    if (this.host.zoneId() !== this.map.zone) await this.host.switchZone(this.map.zone);
    this.active = true;
    this.host.scene.add(this.root);
    const [sx, sz] = this.map.spawn ?? ZONES[this.map.zone as ZoneId].spawn;
    this.focus.set(sx, terrainHeight(sx, sz), sz);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerdown', this.onDown);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.noMenu);
    this.dirty = true;
    this.renderPanel();
    this.panel.classList.remove('hidden');
  }

  close(): void {
    this.active = false;
    this.saveDraft();
    this.host.scene.remove(this.root);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.noMenu);
    this.panel.classList.add('hidden');
  }

  // --- Editing -------------------------------------------------------------------------------
  place(p: THREE.Vector3): void {
    const m = this.map;
    if (this.tool === 'prop') {
      if (m.props.length >= MAX_PROPS) return this.host.toast(`Maps hold up to ${MAX_PROPS} props`);
      m.props.push({ type: this.prop, x: Math.round(p.x * 2) / 2, z: Math.round(p.z * 2) / 2, rot: this.rot, scale: this.scale });
    } else if (this.tool === 'site') {
      if (m.sites.length >= MAX_SITES) m.sites.shift();
      m.sites.push([p.x, p.z]);
    } else if (this.tool === 'spawn') m.spawn = [p.x, p.z, this.rot];
    else if (this.tool === 'boss') m.boss = [p.x, p.z];
    this.changed();
  }

  erase(p: THREE.Vector3): void {
    const m = this.map;
    let best = -1, bd = 4;
    m.props.forEach((q, i) => {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    if (best >= 0) m.props.splice(best, 1);
    else {
      const si = m.sites.findIndex(([x, z]) => Math.hypot(x - p.x, z - p.z) < 4);
      if (si >= 0) m.sites.splice(si, 1);
    }
    this.changed();
  }

  private changed(): void {
    this.dirty = true;
    this.saveDraft();
    this.renderPanel();
  }

  private rebuild(): void {
    this.dirty = false;
    if (this.built) {
      this.root.remove(this.built);
      this.built.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
    this.built = buildProps(this.map.props, this.host.mats, null).group;
    this.root.add(this.built);
    this.markers.clear();
    const marker = (x: number, z: number, color: number, label: number): void => {
      const y = terrainHeight(x, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 9, 6), new THREE.MeshBasicMaterial({ color }));
      pole.position.set(x, y + 4.5, z);
      const ring = new THREE.Mesh(new THREE.RingGeometry(label === 9 ? 6 : 7, label === 9 ? 6.6 : 7.6, 40), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, y + 0.15, z);
      this.markers.add(pole, ring);
    };
    this.map.sites.forEach(([x, z], i) => marker(x, z, 0x1e3bd6, i));
    if (this.map.boss) marker(this.map.boss[0], this.map.boss[1], 0xb5121b, 9);
    if (this.map.spawn) {
      const [x, z, r] = this.map.spawn;
      const y = terrainHeight(x, z);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2.2, 8), new THREE.MeshBasicMaterial({ color: 0x2f7a3a }));
      cone.position.set(x + Math.sin(r) * 1.2, y + 1.2, z + Math.cos(r) * 1.2);
      cone.rotation.set(Math.PI / 2, 0, -r, 'YXZ');
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.3, 16), new THREE.MeshBasicMaterial({ color: 0x2f7a3a }));
      base.position.set(x, y + 0.15, z);
      this.markers.add(cone, base);
    }
  }

  private rebuildGhost(): void {
    if (this.ghost) this.root.remove(this.ghost);
    this.ghost = null;
    if (this.tool !== 'prop') return;
    this.ghost = buildProps([{ type: this.prop, x: 0, z: 0, rot: 0, scale: 1 }], this.host.mats, null).group;
    // Built standing on the ground at the origin: drop it to y = 0 so the group pivots at its base.
    const h0 = terrainHeight(0, 0);
    for (const c of this.ghost.children) c.position.y -= h0;
    this.root.add(this.ghost);
  }

  /** Ray-march from the camera through the mouse to the terrain. */
  private pick(): void {
    const cam = this.host.camera;
    const dir = new THREE.Vector3(this.mouse.x, this.mouse.y, 0.5).unproject(cam).sub(cam.position).normalize();
    const p = cam.position.clone();
    this.cursorOk = false;
    for (let t = 0; t < 900; t += 1) {
      p.addScaledVector(dir, 1);
      if (p.y <= terrainHeight(p.x, p.z)) {
        // Refine back half a step at a time.
        let lo = t - 1, hi = t;
        for (let k = 0; k < 8; k++) {
          const mid = (lo + hi) / 2;
          const q = cam.position.clone().addScaledVector(dir, mid);
          if (q.y <= terrainHeight(q.x, q.z)) hi = mid; else lo = mid;
        }
        this.cursor.copy(cam.position).addScaledVector(dir, hi);
        this.cursorOk = Math.hypot(this.cursor.x, this.cursor.z) < 330;
        return;
      }
    }
  }

  update(dt: number, input: InputLike): void {
    if (!this.active) return;
    // Orbit camera: WASD pan, Q/E turn, Z/C tilt, wheel zoom.
    const sp = this.dist * 0.9 * dt * (input.isDown('sprint') ? 2.5 : 1);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const mv = input.move();
    this.focus.x += (-fx * mv.y + -fz * mv.x) * sp * -1;
    this.focus.z += (-fz * mv.y + fx * mv.x) * sp * -1;
    if (input.isDown('jump')) this.yaw += dt * 1.4;
    if (input.isDown('crouch')) this.yaw -= dt * 1.4;
    this.focus.y = terrainHeight(this.focus.x, this.focus.z);
    const cam = this.host.camera;
    cam.position.set(
      this.focus.x - Math.sin(this.yaw) * Math.cos(this.pitch) * this.dist,
      this.focus.y + Math.sin(this.pitch) * this.dist,
      this.focus.z - Math.cos(this.yaw) * Math.cos(this.pitch) * this.dist,
    );
    cam.lookAt(this.focus);
    if (this.dirty) this.rebuild();
    this.pick();
    if (this.tool === 'prop' && !this.ghost) this.rebuildGhost();
    if (this.ghost) {
      this.ghost.visible = this.cursorOk;
      this.ghost.position.copy(this.cursor);
      this.ghost.rotation.y = this.rot;
      this.ghost.scale.setScalar(this.scale);
    }
  }

  /** Keyboard shortcuts for the editor (R rotate, +/- scale). */
  key(e: KeyboardEvent): void {
    if (!this.active || (e.target as HTMLElement)?.tagName === 'INPUT') return;
    if (e.code === 'BracketRight') this.pitch = Math.min(1.45, this.pitch + 0.1);
    else if (e.code === 'BracketLeft') this.pitch = Math.max(0.25, this.pitch - 0.1);
    else if (e.code === 'KeyR') this.rot = (this.rot + Math.PI / 12) % (Math.PI * 2);
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') this.scale = Math.min(3, Math.round((this.scale + 0.1) * 10) / 10);
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.scale = Math.max(0.5, Math.round((this.scale - 0.1) * 10) / 10);
    else return;
    this.renderPanel();
  }

  // --- Panel ---------------------------------------------------------------------------------
  private renderPanel(): void {
    const m = this.map;
    const p = this.panel;
    p.innerHTML = '';
    const name = h('input', { class: 'field', value: m.name, maxlength: 40 }) as HTMLInputElement;
    name.addEventListener('change', () => { m.name = name.value.slice(0, 40); this.saveDraft(); });
    const zone = h('select', { class: 'field' }, ...Object.values(ZONES).map((z) => h('option', { value: String(z.id), text: z.name, selected: z.id === m.zone }))) as HTMLSelectElement;
    zone.addEventListener('change', () => {
      m.zone = Number(zone.value);
      m.props = [];
      m.sites = [];
      m.spawn = null;
      m.boss = null;
      void this.host.switchZone(m.zone).then(() => this.changed());
    });
    const tools: [Tool, string][] = [['prop', 'Props'], ['site', 'Banner site'], ['spawn', 'Spawn'], ['boss', 'Warden'], ['erase', 'Erase']];
    const btn = (label: string, fn: () => void, cls = ''): HTMLElement => h('button', { class: `btn chip ${cls}`, onclick: () => { this.host.click(); fn(); } }, label);
    const parts: (HTMLElement | null)[] = [
      h('h2', { text: 'Map Editor' }),
      h('label', { class: 'row' }, h('span', { text: 'Name' }), name),
      h('label', { class: 'row' }, h('span', { text: 'Zone' }), zone),
      h('div', { class: 'chips' }, ...tools.map(([t, l]) => btn(l, () => { this.tool = t; this.rebuildGhost(); this.renderPanel(); }, this.tool === t ? 'on' : ''))),
      this.tool === 'prop' ? h('div', { class: 'palette' }, ...PROPS.map((d) => h('button', {
        class: `pal${this.prop === d.type ? ' on' : ''}`, title: d.name,
        onclick: () => { this.host.click(); this.prop = d.type; this.rebuildGhost(); this.renderPanel(); },
      }, h('span', { text: d.icon }), h('small', { text: d.name })))) : null,
      h('p', { class: 'small', text: `Rotation ${Math.round((this.rot * 180) / Math.PI)}° (R) · Scale ${this.scale.toFixed(1)} (+/−) · ${m.props.length}/${MAX_PROPS} props · ${m.sites.length}/${MAX_SITES} sites` }),
      h('p', { class: 'small muted', text: 'Click to place, right-click to erase. WASD pan (Shift faster), Space / C turn, mouse wheel zoom, [ ] tilt. Banner sites become the siege; leave them empty to keep the zone’s own.' }),
      h('div', { class: 'stack' },
        btn('▶ Test play', () => this.host.play(this.map), 'primary'),
        btn('Copy share code', () => {
          const code = encodeMap(m);
          void navigator.clipboard?.writeText(code).catch(() => undefined);
          this.host.toast(`Share code copied (${code.length} characters)`);
          this.lastCode = code;
        }),
        btn('Import code', () => {
          const code = window.prompt('Paste a HELARROW map code (HLM1.…)') ?? '';
          const got = decodeMap(code);
          if (!got) return this.host.toast('That is not a valid map code');
          void this.open(got).then(() => this.changed());
        }),
        btn('Save to my maps', () => this.saveLocal()),
        btn('Publish to Workshop', () => void this.publish()),
        btn('Workshop', () => void this.workshop()),
        btn('Clear', () => { if (window.confirm('Clear every prop and marker?')) { m.props = []; m.sites = []; m.spawn = null; m.boss = null; this.changed(); } }, 'ghost'),
        btn('Exit editor', () => this.host.exit(), 'ghost')),
      this.listEl];
    for (const el of parts) if (el) p.append(el);
  }

  lastCode = '';
  private readonly listEl = h('div', { class: 'ws-list' });

  private saveLocal(): void {
    try {
      const all = JSON.parse(localStorage.getItem(SAVES) ?? '{}') as Record<string, string>;
      all[this.map.name] = encodeMap(this.map);
      localStorage.setItem(SAVES, JSON.stringify(all));
      this.host.toast(`Saved “${this.map.name}”`);
    } catch {
      this.host.toast('Could not save (storage unavailable)');
    }
    this.showList(Object.entries(this.localMaps()).map(([name, code]) => ({ name, code })), 'My maps');
  }

  private localMaps(): Record<string, string> {
    try {
      return JSON.parse(localStorage.getItem(SAVES) ?? '{}') as Record<string, string>;
    } catch {
      return {};
    }
  }

  private async publish(): Promise<void> {
    if (this.map.props.length === 0) return this.host.toast('Place some props first');
    try {
      const res = await fetch('/api/maps', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: encodeMap(this.map) }) });
      const body = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !body.id) return this.host.toast(`Publish failed: ${body.error ?? res.status}`);
      const link = `${location.origin}${location.pathname}?map=${body.id}`;
      void navigator.clipboard?.writeText(link).catch(() => undefined);
      this.host.toast(`Published! Link copied: ${link}`);
    } catch {
      this.host.toast('The Workshop is offline (no game server)');
    }
  }

  private async workshop(): Promise<void> {
    try {
      const res = await fetch('/api/maps?sort=top');
      const body = (await res.json()) as { maps: { id: string; name: string; author: string; zone: number; props: number; plays: number }[] };
      this.listEl.innerHTML = '';
      this.listEl.append(h('h3', { text: 'Workshop' }));
      if (!body.maps.length) this.listEl.append(h('p', { class: 'small', text: 'No maps yet — publish the first one!' }));
      for (const w of body.maps) {
        this.listEl.append(h('div', { class: 'ws-row' },
          h('span', { text: `${w.name} · ${w.author || 'anon'} · ${ZONES[w.zone as 0]?.name ?? ''} · ${w.props} props · ${w.plays} plays` }),
          h('button', { class: 'btn chip', onclick: () => void this.fetchMap(w.id, true) }, 'Play'),
          h('button', { class: 'btn chip', onclick: () => void this.fetchMap(w.id, false) }, 'Edit')));
      }
    } catch {
      this.host.toast('The Workshop is offline (no game server)');
    }
  }

  async fetchMap(id: string, play: boolean): Promise<MapDef | null> {
    try {
      const res = await fetch(`/api/maps/${encodeURIComponent(id)}`);
      const body = (await res.json()) as { code?: string };
      const map = body.code ? decodeMap(body.code) : null;
      if (!map) {
        this.host.toast('Map not found');
        return null;
      }
      if (play) {
        void fetch(`/api/maps/${encodeURIComponent(id)}/play`, { method: 'POST' }).catch(() => undefined);
        this.host.play(map);
      } else await this.open(map).then(() => this.changed());
      return map;
    } catch {
      this.host.toast('The Workshop is offline (no game server)');
      return null;
    }
  }

  private showList(items: { name: string; code: string }[], title: string): void {
    this.listEl.innerHTML = '';
    this.listEl.append(h('h3', { text: title }));
    for (const it of items) {
      this.listEl.append(h('div', { class: 'ws-row' }, h('span', { text: it.name }),
        h('button', { class: 'btn chip', onclick: () => { const m = decodeMap(it.code); if (m) void this.open(m).then(() => this.changed()); } }, 'Open')));
    }
  }
}

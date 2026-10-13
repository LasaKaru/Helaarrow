import * as THREE from 'three';

export interface AtmosphereHost {
  playerPos(): THREE.Vector3;
  groundAt(x: number, z: number): number;
  /** Level, open ground where rain can pool (no water, no buildings, gentle slope). */
  flat(x: number, z: number): boolean;
  /** Street lamps lit right now (world positions of the lamp heads). */
  lamps(): THREE.Vector3[];
}

/** Puddles: grid cell size, how far around you they appear, and how many at most. */
const PUDDLE = { cell: 7, range: 38, max: 28, chance: 0.32 } as const;
const MIST_PLANES = 9;
const LAMP_LIGHTS = 3;

function hash(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** A soft radial blob texture (mist banks, lamp light pools). */
function softTexture(blobs: number, seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < blobs; i++) {
    const x = blobs === 1 ? 64 : 24 + hash(i, seed) * 80, y = blobs === 1 ? 64 : 24 + hash(seed, i) * 80;
    const r = blobs === 1 ? 64 : 18 + hash(i + 7, seed) * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Puddle {
  mesh: THREE.Mesh;
  ripple: THREE.Mesh;
  phase: number;
  size: number;
}

/**
 * Night and weather atmosphere (README §8.3–8.4): a lantern glow around the
 * hero after dark, real lights on the nearest lit street lamps, low ground
 * mist that drifts in at night and in mist, and rain puddles that collect
 * on level ground with ripples, then slowly dry.
 */
export class Atmosphere {
  readonly group = new THREE.Group();
  private readonly lantern = new THREE.PointLight(0xffc27a, 0, 13, 2);
  private readonly lampLights: THREE.PointLight[] = [];
  private readonly mist: THREE.Mesh[] = [];
  private readonly mistMat: THREE.MeshBasicMaterial;
  private readonly puddles: Puddle[] = [];
  private readonly puddleMat = new THREE.MeshBasicMaterial({ color: 0x6f8494, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  private readonly rippleMat = new THREE.MeshBasicMaterial({ color: 0xdfe8ee, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  private cellX = 1e9;
  private cellZ = 1e9;
  /** 0 dry … 1 soaked: puddles grow in the rain and dry out slowly afterwards. */
  wet = 0;
  private time = 0;
  private readonly skyTint = new THREE.Color(0x26323e);

  constructor(private readonly host: AtmosphereHost, quality: 'low' | 'medium' | 'high' = 'medium') {
    this.group.add(this.lantern);
    const lights = quality === 'low' ? 0 : LAMP_LIGHTS;
    for (let i = 0; i < lights; i++) {
      const l = new THREE.PointLight(0xffb347, 0, 18, 2);
      this.group.add(l);
      this.lampLights.push(l);
    }
    this.mistMat = new THREE.MeshBasicMaterial({ map: softTexture(9, 3), color: 0xe8ecf0, transparent: true, opacity: 0, depthWrite: false, fog: true });
    const geo = new THREE.PlaneGeometry(34, 34);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < MIST_PLANES; i++) {
      const m = new THREE.Mesh(geo, this.mistMat);
      m.renderOrder = 3;
      m.visible = false;
      m.userData.ofs = new THREE.Vector3((hash(i, 1) - 0.5) * 70, 0.4 + hash(i, 2) * 1.6, (hash(i, 3) - 0.5) * 70);
      m.rotation.y = hash(i, 4) * Math.PI;
      this.group.add(m);
      this.mist.push(m);
    }
    const disc = new THREE.CircleGeometry(1, 22);
    disc.rotateX(-Math.PI / 2);
    const ring = new THREE.RingGeometry(0.82, 1, 24);
    ring.rotateX(-Math.PI / 2);
    for (let i = 0; i < PUDDLE.max; i++) {
      const mesh = new THREE.Mesh(disc, this.puddleMat);
      const ripple = new THREE.Mesh(ring, this.rippleMat);
      mesh.add(ripple);
      ripple.position.y = 0.005;
      mesh.visible = false;
      this.group.add(mesh);
      this.puddles.push({ mesh, ripple, phase: Math.random(), size: 1 });
    }
  }

  get puddleCount(): number {
    return this.puddles.filter((p) => p.mesh.visible).length;
  }

  update(dt: number, night: number, rain: number, mist: number, fog: THREE.Color, wind: number): void {
    this.time += dt;
    const p = this.host.playerPos();
    // Lantern: a warm pool around the hero once it is properly dark.
    const dark = THREE.MathUtils.smoothstep(night, 0.3, 0.75);
    this.lantern.intensity = dark * 7;
    this.lantern.position.set(p.x, p.y + 1.9, p.z);
    // The nearest lit street lamps light the street for real.
    if (this.lampLights.length) {
      const lamps = this.host.lamps().map((v) => ({ v, d: v.distanceToSquared(p) })).sort((a, b) => a.d - b.d);
      this.lampLights.forEach((l, i) => {
        const lamp = lamps[i];
        if (!lamp || lamp.d > 60 * 60 || night < 0.15) {
          l.intensity = 0;
          return;
        }
        l.position.copy(lamp.v);
        l.intensity = 22 * THREE.MathUtils.smoothstep(night, 0.15, 0.6) * (1 + Math.sin(this.time * 9 + i) * 0.03);
      });
    }
    // Ground mist: low banks drifting with the wind.
    const mistOn = night * 0.22 + mist * 0.5;
    this.mistMat.opacity = Math.min(0.55, mistOn);
    this.mistMat.color.copy(fog).lerp(new THREE.Color(0xffffff), 0.25);
    const drift = this.time * (0.6 + wind * 1.4);
    for (const m of this.mist) {
      m.visible = mistOn > 0.02;
      if (!m.visible) continue;
      const o = m.userData.ofs as THREE.Vector3;
      // Wrap each bank in a 70 m box around the player so the mist never runs out.
      const wx = ((o.x + drift + 35) % 70 + 70) % 70 - 35, wz = ((o.z + drift * 0.4 + 35) % 70 + 70) % 70 - 35;
      const x = p.x + wx, z = p.z + wz;
      m.position.set(x, this.host.groundAt(x, z) + o.y, z);
    }
    // Puddles: soak up in the rain, dry slowly.
    this.wet = rain > 0.15 ? Math.min(1, this.wet + dt * 0.05 * rain) : Math.max(0, this.wet - dt * 0.012);
    // Dark, sky-tinted water that reads against stone and grass alike.
    this.puddleMat.opacity = this.wet * 0.72;
    this.puddleMat.color.copy(this.skyTint).lerp(fog, 0.3);
    const cx = Math.floor(p.x / PUDDLE.cell), cz = Math.floor(p.z / PUDDLE.cell);
    if (this.wet > 0.01 && (cx !== this.cellX || cz !== this.cellZ)) this.placePuddles(cx, cz);
    if (this.wet <= 0.01) for (const pd of this.puddles) pd.mesh.visible = false;
    this.rippleMat.opacity = rain > 0.2 && this.wet > 0.2 ? 0.5 * rain : 0;
    if (this.rippleMat.opacity > 0) {
      for (const pd of this.puddles) {
        if (!pd.mesh.visible) continue;
        const k = (this.time * 1.4 + pd.phase) % 1;
        pd.ripple.scale.setScalar(0.15 + k * 0.6);
        pd.ripple.visible = k < 0.9;
      }
    }
    for (const pd of this.puddles) if (pd.mesh.visible) pd.mesh.scale.set(pd.size * (0.4 + 0.6 * this.wet), 1, pd.size * 0.7 * (0.4 + 0.6 * this.wet));
  }

  /** Lay puddles on level ground in the cells around the player (stable per cell). */
  private placePuddles(cx: number, cz: number): void {
    this.cellX = cx;
    this.cellZ = cz;
    const n = Math.ceil(PUDDLE.range / PUDDLE.cell);
    // Nearest cells first, so the puddles you can see get the meshes.
    const cells: [number, number][] = [];
    for (let dz = -n; dz <= n; dz++) for (let dx = -n; dx <= n; dx++) if (dx * dx + dz * dz <= n * n) cells.push([dx, dz]);
    cells.sort((a, b) => a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]));
    let used = 0;
    for (const [dx, dz] of cells) {
      if (used >= PUDDLE.max) break;
      {
        const gx = cx + dx, gz = cz + dz;
        if (hash(gx, gz) > PUDDLE.chance) continue;
        const x = (gx + 0.2 + hash(gz, gx) * 0.6) * PUDDLE.cell, z = (gz + 0.2 + hash(gx + 9, gz) * 0.6) * PUDDLE.cell;
        if (!this.host.flat(x, z)) continue;
        const pd = this.puddles[used++];
        pd.size = 0.8 + hash(gx * 3, gz) * 1.8;
        pd.mesh.position.set(x, this.host.groundAt(x, z) + 0.03, z);
        pd.mesh.rotation.y = hash(gx, gz * 5) * Math.PI;
        pd.mesh.visible = true;
      }
    }
    for (let i = used; i < this.puddles.length; i++) this.puddles[i].mesh.visible = false;
  }
}

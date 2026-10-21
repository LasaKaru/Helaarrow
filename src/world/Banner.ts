import * as THREE from 'three';
import { toon } from '../render/Materials';
import { LOD, clothLod } from '../render/Lod';

export type BannerTeam = 'red' | 'blue' | 'neutral';

const textures = new Map<BannerTeam, THREE.CanvasTexture>();

/** Banner cloth texture: team colour with a white arrow-and-circle sigil. */
function bannerTexture(team: BannerTeam): THREE.CanvasTexture {
  const hit = textures.get(team);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = team === 'blue' ? '#1e3bd6' : team === 'red' ? '#e0102f' : '#d8d6d0';
  g.fillRect(0, 0, 128, 256);
  g.strokeStyle = '#ffffff';
  g.fillStyle = '#ffffff';
  g.lineWidth = 9;
  g.lineCap = 'round';
  // Arrow sigil.
  g.beginPath();
  g.moveTo(64, 30); g.lineTo(64, 120);
  g.moveTo(40, 58); g.lineTo(64, 30); g.lineTo(88, 58);
  g.moveTo(44, 120); g.lineTo(64, 104); g.lineTo(84, 120);
  g.stroke();
  // Circle sigil.
  g.beginPath();
  g.arc(64, 175, 24, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.arc(64, 175, 7, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  textures.set(team, t);
  return t;
}

/**
 * A pole with a waving cloth flag. Used for the tall Banner Site standards
 * and for the small red pennants dotting the ridges (ref 00–04 s).
 */
export class Banner {
  readonly group = new THREE.Group();
  private readonly cloth: THREE.Mesh;
  private readonly base: Float32Array;
  private readonly clothMat: THREE.MeshToonMaterial;
  private readonly phase = Math.random() * 10;
  /** Which frame of the LOD cycle this banner updates on, so far banners don't all update together. */
  private readonly slot = Math.floor(Math.random() * 4);
  team: BannerTeam;

  constructor(opts: { poleHeight: number; width: number; height: number; team: BannerTeam; pennant?: boolean }) {
    this.team = opts.team;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, opts.poleHeight, 6), toon(0x2a2a2a));
    pole.position.y = opts.poleHeight / 2;
    pole.castShadow = true;
    this.group.add(pole);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), toon(0x2a2a2a));
    finial.position.y = opts.poleHeight + 0.1;
    this.group.add(finial);

    const geo = new THREE.PlaneGeometry(opts.width, opts.height, 10, 6);
    geo.translate(opts.width / 2, -opts.height / 2, 0);
    if (opts.pennant) {
      // Taper into a triangle.
      const p = geo.attributes.position as THREE.BufferAttribute;
      const yc = -opts.height / 2;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) / opts.width;
        p.setY(i, yc + (p.getY(i) - yc) * (1 - u * 0.95));
      }
    }
    this.base = (geo.attributes.position.array as Float32Array).slice();
    this.clothMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      map: opts.pennant ? null : bannerTexture(opts.team),
      side: THREE.DoubleSide,
    });
    if (opts.pennant) this.clothMat.color.set(opts.team === 'blue' ? 0x1e3bd6 : 0xe0102f);
    this.cloth = new THREE.Mesh(geo, this.clothMat);
    this.cloth.position.y = opts.poleHeight - 0.05;
    this.cloth.castShadow = true;
    this.group.add(this.cloth);
  }

  setTeam(team: BannerTeam): void {
    if (team === this.team) return;
    this.team = team;
    if (this.clothMat.map) {
      this.clothMat.map = bannerTexture(team);
      this.clothMat.needsUpdate = true;
    } else {
      this.clothMat.color.set(team === 'blue' ? 0x1e3bd6 : 0xe0102f);
    }
  }

  update(time: number, wind: number): void {
    // Far banners wave every second or fourth frame (G24); the motion is a function of time, so nothing drifts.
    const m = this.cloth.matrixWorld.elements;
    const lod = clothLod(m[12], m[13], m[14]);
    if ((lod === 1 && (LOD.frame + this.slot) % 2 !== 0) || (lod === 2 && (LOD.frame + this.slot) % 4 !== 0)) return;
    const pos = this.cloth.geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const t = time + this.phase;
    let maxX = 0;
    for (let i = 0; i < arr.length; i += 3) maxX = Math.max(maxX, this.base[i]);
    for (let i = 0; i < arr.length; i += 3) {
      const bx = this.base[i], by = this.base[i + 1];
      const u = bx / maxX;
      const wave = Math.sin(t * 5.2 - u * 5 + by * 0.6) * 0.22 + Math.sin(t * 2.3 - u * 2.2) * 0.12;
      arr[i] = bx * (0.97 + 0.03 * Math.cos(t * 3 - u * 4));
      arr[i + 1] = by - u * u * 0.12 * (1.4 - wind);
      arr[i + 2] = wave * u * maxX * 0.45 * wind;
    }
    pos.needsUpdate = true;
    this.cloth.geometry.computeVertexNormals();
  }
}

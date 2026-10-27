import * as THREE from 'three';
import { KANDY, ZoneId } from '../../shared/terrain';
import { rng, TAU, smoothstep } from '../core/math';
import type { Sky } from '../render/Sky';

/** Seconds into the sunrise when the sun clears the clouds (the moment that counts for the story). */
export const SUNRISE_AT = 9;
const HOLD = 80, RELEASE = 100;
/** Where the sun comes up: low in the east, behind the clouds. */
const DAWN_DIR = new THREE.Vector3(1, 0, -0.3).normalize();
const CLOUD_Y = 62;

export interface PilgrimageInput {
  zone: ZoneId;
  pos: THREE.Vector3;
  /** The story wants the lantern road at night (the Sri Pada chapter). */
  wantNight: boolean;
  /** How dark it is before the sunrise lifts it (0..1). */
  dark: number;
  sky: Sky;
}

/**
 * Sri Pada's night pilgrimage (I12). While the story's pilgrimage chapter is
 * open it keeps the Hill Country dark so the lantern road glows. Up near the
 * summit the sea of clouds spreads out below; reach the summit in the dark and
 * the sun rises out of the clouds: the sky lifts, the light comes in low and
 * gold from the east, and the peak's shadow falls across the clouds as a
 * long triangle to the west. Then, a minute later, things go back to normal.
 */
export class Pilgrimage {
  readonly group = new THREE.Group();
  /** Darkness asked for (0..1). */
  night = 0;
  /** How far the sunrise lifts the darkness (0..1). */
  dawn = 0;
  private t = -1;
  private armed = true;
  private readonly clouds: THREE.InstancedMesh;
  private readonly cloudMat: THREE.MeshBasicMaterial;
  private readonly shadow: THREE.Mesh;
  private readonly shadowMat: THREE.MeshBasicMaterial;
  private readonly sun = new THREE.Vector3();

  constructor() {
    // A sea of cloud: flattened white puffs in a wide ring round the peak, below the summit.
    const N = 180;
    this.cloudMat = new THREE.MeshBasicMaterial({ color: 0xe2e8ee, transparent: true, opacity: 0, depthWrite: false });
    this.clouds = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), this.cloudMat, N);
    const r = rng(9191), m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const a = r() * TAU, d = 130 + Math.sqrt(r()) * 600;
      const w = 55 + r() * 70;
      p.set(KANDY.peak[0] + Math.sin(a) * d, CLOUD_Y + r() * 6, KANDY.peak[1] + Math.cos(a) * d);
      this.clouds.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * TAU), s.set(w, 8 + r() * 7, w * (0.6 + r() * 0.4))));
    }
    this.clouds.frustumCulled = false;
    this.clouds.renderOrder = 1;
    this.group.add(this.clouds);
    // The peak's shadow: a long dark triangle laid on the cloud tops, pointing away from the sun.
    const away = new THREE.Vector3(-DAWN_DIR.x, 0, -DAWN_DIR.z).normalize();
    const side = new THREE.Vector3(-away.z, 0, away.x);
    const [px, pz] = KANDY.peak;
    const y = CLOUD_Y + 9;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([
      px + side.x * 40 + away.x * 60, y, pz + side.z * 40 + away.z * 60,
      px - side.x * 40 + away.x * 60, y, pz - side.z * 40 + away.z * 60,
      px + away.x * 640, y, pz + away.z * 640,
    ], 3));
    this.shadowMat = new THREE.MeshBasicMaterial({ color: 0x2a3450, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    this.shadow = new THREE.Mesh(geo, this.shadowMat);
    this.shadow.frustumCulled = false;
    this.shadow.renderOrder = 2;
    this.group.add(this.shadow);
    this.group.visible = false;
  }

  /** Whether the sun is coming up (or holding) right now. */
  get rising(): boolean {
    return this.t >= 0;
  }

  /** Step it; returns true on the frame the sun clears the clouds. */
  update(dt: number, o: PilgrimageInput): boolean {
    const inZone = o.zone === ZoneId.Kandy;
    if (!inZone) {
      if (this.t >= 0 || this.group.visible) this.reset(o.sky);
      this.night = 0;
      return false;
    }
    this.night += ((o.wantNight && this.t < 0 ? 0.8 : 0) - this.night) * Math.min(1, dt * 0.8);
    const [px, pz] = KANDY.peak;
    const d = Math.hypot(o.pos.x - px, o.pos.z - pz);
    const onTop = d < 16 && o.pos.y > KANDY.peakTop - 4;
    if (!onTop && d > 40) this.armed = true;
    let fired = false;
    if (this.t < 0 && this.armed && onTop && o.dark > 0.45) {
      this.t = 0;
      this.armed = false;
    }
    if (this.t >= 0) {
      const t0 = this.t;
      this.t += dt;
      if (t0 < SUNRISE_AT && this.t >= SUNRISE_AT) fired = true;
      // The sun climbs out of the clouds, holds low and gold, then slips back to its usual place.
      const el = -0.08 + 0.3 * smoothstep(0, 30, this.t);
      this.sun.set(DAWN_DIR.x, Math.sin(el), DAWN_DIR.z).normalize();
      const back = smoothstep(HOLD, RELEASE, this.t);
      if (back > 0) this.sun.lerp(new THREE.Vector3(-0.55, 0.32, 0.77).normalize(), back).normalize();
      o.sky.setSun(this.sun);
      this.dawn = smoothstep(0, 10, this.t) * (1 - back);
      this.shadowMat.opacity = 0.42 * smoothstep(6, 12, this.t) * (1 - smoothstep(40, 70, this.t));
      if (this.t >= RELEASE) {
        o.sky.setSun(null);
        this.t = -1;
        this.dawn = 0;
        this.shadowMat.opacity = 0;
      }
    }
    // The sea of clouds shows from high on the mountain (and always during the sunrise).
    const high = smoothstep(80, 110, o.pos.y) * (1 - smoothstep(140, 220, d));
    const cloud = Math.max(high, this.t >= 0 ? 1 : 0);
    this.cloudMat.opacity += (cloud * 0.96 - this.cloudMat.opacity) * Math.min(1, dt * 1.5);
    this.group.visible = this.cloudMat.opacity > 0.01;
    return fired;
  }

  reset(sky: Sky): void {
    if (this.t >= 0) sky.setSun(null);
    this.t = -1;
    this.dawn = 0;
    this.night = 0;
    this.armed = true;
    this.cloudMat.opacity = 0;
    this.shadowMat.opacity = 0;
    this.group.visible = false;
  }
}

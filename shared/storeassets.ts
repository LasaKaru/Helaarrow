/**
 * Steam store and library art (F50): every image Steam asks for, at its
 * required size, rendered from the game itself by scripts/steam-assets.mjs
 * into desktop/steam/store/. Each shot frames a landmark from an angle and
 * distance; `logo` says where the HELARROW title goes ('none' for art Steam
 * overlays its own logo on, like the library hero).
 *
 * Hand-finished (G30): the capsules are key art — the archer at full draw
 * in the foreground (`hero`), the landmark behind — and every image gets a
 * finishing pass over the render: a warm paper grade, a dry-brush ink
 * vignette, paper grain, the red sun behind the title, the outlined title
 * with its හෙළ seal, and the tagline on a torn paper strip.
 */
import { ANGKOR, ANURADHA, CITIES, LANKA, ZoneId } from './terrain';

export interface StoreShot {
  zone: ZoneId;
  /** What to look at and its height above the ground. */
  target: [number, number];
  h: number;
  /** Camera bearing (radians, 0 = from +z), distance and height above the target. */
  yaw: number;
  dist: number;
  up: number;
  /** Look this many metres to the left of the target, so the subject sits right of a left-hand logo. */
  shift?: number;
}

/**
 * Key art (G30): the archer stands `stand` metres from the landmark toward
 * the camera, which sits `back` metres behind them, `side` metres to their
 * right (negative: left) and `up` metres above their feet, looking at the
 * landmark. `look` blends the aim point from the archer's chest (0) to the
 * landmark (1).
 */
export interface HeroShot {
  zone: ZoneId;
  subject: [number, number];
  /** Height of the landmark's focal point above the ground. */
  h: number;
  /** Bearing (radians, 0 = from +z) from the landmark toward archer and camera. */
  yaw: number;
  stand: number;
  back: number;
  side: number;
  up: number;
  look: number;
}

export interface StoreAsset {
  id: string;
  /** What Steam calls it. */
  name: string;
  w: number;
  h: number;
  shot: StoreShot | null;
  /** Key art with the archer in the foreground (replaces `shot`). */
  hero?: HeroShot;
  logo: 'center' | 'left' | 'bottom' | 'none' | 'only';
}

const sigiriya: StoreShot = { zone: ZoneId.Lanka, target: [LANKA.sigiriya[0], LANKA.sigiriya[1]], h: 20, yaw: 2.6, dist: 120, up: 26 };
const kyohana: StoreShot = { zone: ZoneId.Yamato, target: [CITIES[ZoneId.Yamato].x, CITIES[ZoneId.Yamato].z], h: 6, yaw: 0.8, dist: 110, up: 44 };
const ruwanweli: StoreShot = { zone: ZoneId.Anuradhapura, target: [ANURADHA.ruwanweli[0], ANURADHA.ruwanweli[1]], h: 18, yaw: 3.4, dist: 95, up: 14 };
const sigiriyaWide: StoreShot = { ...sigiriya, dist: 215, up: 48, shift: 75 };
const kyohanaRight: StoreShot = { ...kyohana, shift: 48 };
const bayon: StoreShot = { zone: ZoneId.Angkor, target: [ANGKOR.bayon[0], ANGKOR.bayon[1]], h: 10, yaw: 1.2, dist: 70, up: 16 };

// The archer before Sigiriya, the Kyohana castle town and Ruwanweli (G30).
const heroSigiriya: HeroShot = { zone: ZoneId.Lanka, subject: [LANKA.sigiriya[0], LANKA.sigiriya[1]], h: 26, yaw: 2.5, stand: 132, back: 2.7, side: -1.9, up: 1.5, look: 0.88 };
const heroKyohana: HeroShot = { zone: ZoneId.Yamato, subject: [CITIES[ZoneId.Yamato].x, CITIES[ZoneId.Yamato].z], h: 10, yaw: 0.8, stand: 95, back: 3.1, side: 1.8, up: 1.9, look: 0.85 };
const heroRuwanweli: HeroShot = { zone: ZoneId.Anuradhapura, subject: [ANURADHA.ruwanweli[0], ANURADHA.ruwanweli[1]], h: 22, yaw: 3.4, stand: 70, back: 4.2, side: 0.9, up: 0.9, look: 0.8 };

export const STORE_ASSETS: readonly StoreAsset[] = [
  { id: 'header_capsule', name: 'Header capsule', w: 920, h: 430, shot: sigiriyaWide, hero: heroSigiriya, logo: 'left' },
  { id: 'small_capsule', name: 'Small capsule', w: 462, h: 174, shot: ruwanweli, logo: 'center' },
  { id: 'main_capsule', name: 'Main capsule', w: 1232, h: 706, shot: kyohana, hero: heroKyohana, logo: 'bottom' },
  { id: 'vertical_capsule', name: 'Vertical capsule', w: 748, h: 896, shot: ruwanweli, hero: heroRuwanweli, logo: 'bottom' },
  { id: 'page_background', name: 'Page background', w: 1438, h: 810, shot: bayon, logo: 'none' },
  { id: 'library_capsule', name: 'Library capsule', w: 600, h: 900, shot: ruwanweli, hero: heroRuwanweli, logo: 'bottom' },
  { id: 'library_header', name: 'Library header', w: 920, h: 430, shot: kyohanaRight, hero: { ...heroKyohana, side: -2.2 }, logo: 'left' },
  { id: 'library_hero', name: 'Library hero', w: 3840, h: 1240, shot: { ...sigiriyaWide, shift: 0 }, hero: { ...heroSigiriya, back: 3.4, side: -4.2, up: 2 }, logo: 'none' },
  { id: 'library_logo', name: 'Library logo (transparent)', w: 1280, h: 720, shot: null, logo: 'only' },
];

/** Where the archer stands, where the camera is and what it looks at, for a key-art shot. */
export function heroCamera(s: HeroShot, height: (x: number, z: number) => number): { hero: [number, number, number]; heroYaw: number; aim: [number, number, number]; pos: [number, number, number]; target: [number, number, number] } {
  const dx = Math.sin(s.yaw), dz = Math.cos(s.yaw), rx = Math.cos(s.yaw), rz = -Math.sin(s.yaw);
  const [sx, sz] = s.subject;
  const hx = sx + dx * s.stand, hz = sz + dz * s.stand, hy = height(hx, hz);
  const subject: [number, number, number] = [sx, height(sx, sz) + s.h, sz];
  const chest: [number, number, number] = [hx, hy + 1.4, hz];
  const aimLen = Math.hypot(subject[0] - chest[0], subject[1] - chest[1], subject[2] - chest[2]) || 1;
  const px = hx + dx * s.back + rx * s.side, pz = hz + dz * s.back + rz * s.side;
  const k = s.look;
  return {
    hero: [hx, hy, hz],
    heroYaw: Math.atan2(sx - hx, sz - hz),
    aim: [(subject[0] - chest[0]) / aimLen, (subject[1] - chest[1]) / aimLen, (subject[2] - chest[2]) / aimLen],
    pos: [px, Math.max(height(px, pz) + 0.4, hy + s.up), pz],
    target: [chest[0] + (subject[0] - chest[0]) * k, chest[1] + (subject[1] - chest[1]) * k * 0.6, chest[2] + (subject[2] - chest[2]) * k],
  };
}

/** Camera position for a shot, given the ground height lookup. */
export function shotCamera(s: StoreShot, height: (x: number, z: number) => number): { pos: [number, number, number]; target: [number, number, number] } {
  const [tx, tz] = s.target;
  const ty = height(tx, tz) + s.h;
  const px = tx + Math.sin(s.yaw) * s.dist, pz = tz + Math.cos(s.yaw) * s.dist;
  // The camera's right is (cos yaw, −sin yaw); look left of the subject by `shift`.
  const k = s.shift ?? 0;
  return { pos: [px, Math.max(height(px, pz) + 2, ty + s.up), pz], target: [tx - Math.cos(s.yaw) * k, ty, tz + Math.sin(s.yaw) * k] };
}

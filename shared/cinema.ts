/**
 * Cinematics (J1): what a cutscene can stage and how its camera frames the
 * people in it. Scenes cast stand-in actors (the hero in the player's own
 * outfit, quest-givers, Yakshas, a land's Warden) who walk, turn, gesture and
 * speak; shots can name a framing ("close on the speaker over the hero's
 * shoulder") instead of fixed camera points, and the camera is worked out
 * from where the actors stand. Pure maths, no three.js, so scenes can be
 * composed and checked anywhere.
 */

import type { PlayerLook } from './protocol';

export type Vec3 = [number, number, number];

/** Body language an actor can hold (emotes, plus a few cutscene-only poses). */
export type Pose = 'idle' | 'talk' | 'point' | 'ayubowan' | 'cheer' | 'wave' | 'lookout' | 'lean' | 'cower' | 'rest' | 'sit' | 'kneel' | 'draw' | 'aim' | 'roar' | 'dance';

export type Mood = 'calm' | 'happy' | 'hurt' | 'scared' | 'focus' | 'fierce';

/** Somewhere on the ground: [x, z], or [x, height above ground, z]. */
export type Spot = [number, number] | Vec3;

/** Someone in the scene. Positions are world coordinates unless the scene is anchored to the hero. */
export interface CutActor {
  /** How shots, lines and directions refer to this actor ('hero' for the player's stand-in). */
  id: string;
  kind: 'hero' | 'npc' | 'yaksha' | 'brute' | 'thrower' | 'warden';
  /** Mission NPC id or display name (look and default spot come from it). */
  npc?: string;
  /** Their own look (a villain or a companion who is not a quest-giver here). */
  look?: PlayerLook;
  /** Name shown on lines this actor speaks; defaults to the NPC's name or the hero's. */
  name?: string;
  /** Where they stand at the start; defaults to the NPC's own spot, or beside the hero. */
  at?: Spot;
  /** `at` and walk targets are world coordinates even in a scene anchored to the hero. */
  abs?: boolean;
  /** What they face at the start: another actor or a spot. */
  face?: string | Spot;
  pose?: Pose;
  mood?: Mood;
  /** Size multiplier (a Warden looming larger in its reveal). */
  scale?: number;
  /** The live enemy this stand-in plays (hidden while the scene runs). */
  replaces?: number;
}

/** A direction for an actor at the start of a shot. */
export interface CutAct {
  id: string;
  /** Walk (or run) to this spot during the shot. */
  walkTo?: Spot;
  run?: boolean;
  face?: string | Spot;
  pose?: Pose;
  mood?: Mood;
  hide?: boolean;
  show?: boolean;
}

export type FrameKind = 'close' | 'ots' | 'two' | 'wide' | 'low' | 'reveal' | 'orbit' | 'aerial' | 'track';
export type CameraMove = 'still' | 'push' | 'pull' | 'drift' | 'orbit' | 'crane';

/**
 * A framing worked out from the actors: `a` is the subject, `b` the other
 * person or the place being revealed. '@speaker' and '@listener' follow the
 * line being spoken.
 */
export interface Frame {
  kind: FrameKind;
  a: string;
  b?: string | Spot;
  move?: CameraMove;
  /** Which side of the line of action the camera sits on (1 = subject's left). */
  side?: 1 | -1;
  /** Distance multiplier (1 = the framing's own). */
  dist?: number;
}

export type Cut = 'white' | 'hard' | 'ink' | 'black';

/** Sound at the start of a shot. */
export type Cue = 'gong' | 'drum' | 'thunder' | 'bell' | 'roar' | 'stinger' | 'swell' | 'horn' | 'whoosh';

/** Where an actor stands and looks this frame (eye height `h`). */
export interface Stance {
  x: number;
  y: number;
  z: number;
  yaw: number;
  h: number;
}

export interface CamKey {
  pos: Vec3;
  look: Vec3;
  fov: number;
}

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

/** A spot with a stance-like shape (ground height supplied by the caller). */
export function spotStance(s: Spot, ground: number): Stance {
  const y = s.length === 3 ? ground + s[1] : ground;
  return { x: s[0], y, z: s.length === 3 ? s[2] : s[1], yaw: 0, h: s.length === 3 ? 0 : 1.5 };
}

/** Facing yaw from one point to another (models face +Z at yaw 0). */
export function yawTo(fx: number, fz: number, tx: number, tz: number): number {
  return Math.atan2(tx - fx, tz - fz);
}

/**
 * The camera for a framing at progress `k` (0..1, already eased) through the
 * shot. `b` may be null for single-subject framings.
 */
export function frameShot(f: Frame, A: Stance, B: Stance | null, k: number): CamKey {
  const side = f.side ?? 1;
  // Framing distances grow with the subject: a Warden is two and a half times a person.
  const d = (f.dist ?? 1) * Math.max(1, A.h / 1.6);
  const head: Vec3 = [A.x, A.y + A.h, A.z];
  const fx = Math.sin(A.yaw), fz = Math.cos(A.yaw);
  // The subject's right-hand side.
  const rx = -fz, rz = fx;
  const move = f.move ?? 'still';
  const push = move === 'push' ? lerp(1.22, 1, k) : move === 'pull' ? lerp(1, 1.3, k) : 1;
  const drift = move === 'drift' ? lerp(-0.4, 0.4, k) : 0;
  switch (f.kind) {
    case 'close': {
      // In front of the subject, a little to one side, at eye height.
      const r = 1.9 * d * push;
      const s = 0.42 * side + drift;
      return { pos: [head[0] + fx * r + rx * s, head[1] - 0.05, head[2] + fz * r + rz * s], look: [head[0], head[1] - 0.04, head[2]], fov: 36 };
    }
    case 'ots': {
      // Over the other person's shoulder, looking at the subject's face.
      const O = B ?? { ...A, x: A.x + fx * 2.4, z: A.z + fz * 2.4, yaw: A.yaw + Math.PI };
      const dx = A.x - O.x, dz = A.z - O.z;
      const len = Math.hypot(dx, dz) || 1;
      const ux = dx / len, uz = dz / len;
      // Right of the shoulder relative to the over-shoulder person facing the subject.
      const sx = uz * side, sz = -ux * side;
      // A big shoulder (a Warden's) needs the camera further out to the side and a little lower.
      const big = Math.max(1, O.h / 1.6);
      const back = 1.05 * (f.dist ?? 1) * big * push;
      const eye = O.y + O.h * (big > 1 ? 0.8 : 1) + 0.12;
      const out = (0.55 + drift * 0.3) * big;
      return { pos: [O.x - ux * back + sx * out, eye, O.z - uz * back + sz * out], look: [head[0], head[1] - 0.05, head[2]], fov: 38 };
    }
    case 'two': {
      // Side-on to the pair, both in frame.
      const O = B ?? { ...A, x: A.x + fx * 2.4, z: A.z + fz * 2.4 };
      const mx = (A.x + O.x) / 2, mz = (A.z + O.z) / 2;
      const my = (A.y + A.h + O.y + O.h) / 2;
      const dx = O.x - A.x, dz = O.z - A.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = (-dz / len) * side, nz = (dx / len) * side;
      const r = Math.max(3.2, len * 1.7) * d * push;
      const tx = (dx / len) * drift * 2, tz = (dz / len) * drift * 2;
      return { pos: [mx + nx * r + tx, my + 0.15, mz + nz * r + tz], look: [mx, my - 0.25, mz], fov: 42 };
    }
    case 'wide': {
      const r = 10 * d * push;
      const ang = A.yaw + 0.6 * side + drift;
      return { pos: [A.x + Math.sin(ang) * r, A.y + 3.6 * d, A.z + Math.cos(ang) * r], look: [A.x, A.y + A.h * 0.7, A.z], fov: 46 };
    }
    case 'low': {
      // The hero shot: low and close, looking up.
      const r = 2.6 * d * push;
      const s = 0.6 * side + drift;
      return { pos: [A.x + fx * r + rx * s, A.y + 0.7 * Math.max(1, A.h / 1.6), A.z + fz * r + rz * s], look: [head[0], head[1] + 0.35, head[2]], fov: 52 };
    }
    case 'reveal': {
      // Start low behind the subject's shoulder, rise and look past them at the place (or person) revealed.
      const T = B ?? { ...A, x: A.x + fx * 30, z: A.z + fz * 30, h: 4 };
      const dx = T.x - A.x, dz = T.z - A.z;
      const len = Math.hypot(dx, dz) || 1;
      const ux = dx / len, uz = dz / len;
      // Keep the subject's shoulder in the corner of the frame while the camera rises.
      const back = lerp(1.4, 2.4, k) * d;
      const up = A.h + lerp(0.1, 0.45, k) * d;
      const sx = uz * side * 0.75 * d, sz = -ux * side * 0.75 * d;
      // Ease the look out to the target, but never so far up that the hero leaves the frame.
      const lk = Math.min(1, k * 1.4);
      const look: Vec3 = [lerp(head[0], T.x, lk), lerp(head[1], Math.min(T.y + T.h, head[1] + 1 + len * 0.03), lk), lerp(head[2], T.z, lk)];
      return { pos: [A.x - ux * back + sx, A.y + up, A.z - uz * back + sz], look, fov: lerp(40, 50, k) };
    }
    case 'orbit': {
      const r = 4.4 * d;
      const ang = A.yaw + side * lerp(-0.5, 0.5, k) + 0.4 * side;
      return { pos: [A.x + Math.sin(ang) * r, A.y + 1.7 * d, A.z + Math.cos(ang) * r], look: [A.x, A.y + A.h * 0.85, A.z], fov: 44 };
    }
    case 'aerial': {
      const r = 26 * d * push;
      const ang = A.yaw + Math.PI * 0.75 * side + lerp(-0.25, 0.25, k);
      return { pos: [A.x + Math.sin(ang) * r, A.y + 17 * d, A.z + Math.cos(ang) * r], look: [A.x, A.y + 1, A.z], fov: 48 };
    }
    case 'track': {
      // Alongside a walking subject, a step ahead.
      const r = 3.4 * d;
      return { pos: [A.x + rx * r * side + fx * 1.2, A.y + 1.5, A.z + rz * r * side + fz * 1.2], look: [A.x + fx * 0.8, A.y + A.h * 0.9, A.z + fz * 0.8], fov: 44 };
    }
  }
}

/** Which cutscenes play (J8): every scene, only the story's own (chapter scenes and the recap), or none. */
export type CutsceneSetting = 'all' | 'story' | 'off';
export const CUTSCENE_SETTINGS: CutsceneSetting[] = ['all', 'story', 'off'];

/** Whether a scene of this kind plays under the player's cutscene setting. */
export function cutsceneAllowed(setting: CutsceneSetting, kind: 'story' | 'extra'): boolean {
  return setting === 'all' || (setting === 'story' && kind === 'story');
}

/** Seconds a line needs on screen: a reading pace, at least 2.6 s. */
export function lineSeconds(text: string): number {
  return Math.max(2.6, Math.min(9, 1.2 + text.length / 17));
}

/**
 * How fast a shot runs while a voiced line plays (V1): `left` shot seconds
 * remain in the line's slot and the take lasts `seconds`. Full speed when it
 * fits; otherwise slowed so the voice finishes with a breath to spare, but
 * never below a third (a very long take simply runs on into the next line).
 */
export function linePace(left: number, seconds: number): number {
  const need = seconds + 0.45;
  return need <= left ? 1 : Math.max(0.33, left / need);
}

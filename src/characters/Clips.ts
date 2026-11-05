/**
 * Authored animation clips (P1). Motion sampled from Quaternius's CC0
 * characters by scripts/anim-bake.mjs: for every frame, where the hips sit
 * and how the hips, chest and head are turned, and where the feet, knees,
 * hands and elbows are (feet and knees in hip heights, hands and elbows in
 * arm lengths). Humanoid follows these targets with its own IK, as changes
 * from the clip set's rest pose, so every body keeps its own proportions and
 * stance and still plants its feet on real ground.
 */

/** Offsets of each feature in a frame (39 floats). */
export const F = { hips: 0, qHips: 3, qChest: 7, qHead: 11, footL: 15, kneeL: 18, footR: 21, kneeR: 24, handL: 27, elbowL: 30, handR: 33, elbowR: 36 } as const;
export const FRAME = 39;

export type ClipSetId = 'human' | 'ogre';

export interface Track {
  fps: number;
  n: number;
  dur: number;
  data: Float32Array;
  /** Half the fore-aft swing of a foot (hip heights): how long the stride is. */
  amp: number;
}

export type Pose = Float32Array;

const sets: Partial<Record<ClipSetId, Record<string, Track>>> = {};
let loading: Promise<void> | null = null;

/** Fetch the baked clips once (characters animate procedurally until they arrive). */
export function loadClips(url = `${import.meta.env?.BASE_URL ?? '/'}anim/clips.json`): Promise<void> {
  loading ??= fetch(url)
    .then((r) => (r.ok ? r.json() : null))
    .then((raw) => { if (raw) installClips(raw); })
    .catch(() => undefined);
  return loading;
}

/** Install baked clip data (also used by tests). */
export function installClips(raw: unknown): void {
  const o = raw as { sets?: Record<string, Record<string, { fps: number; n: number; dur: number; frames: number[][] }>> };
  for (const [id, clips] of Object.entries(o?.sets ?? {})) {
    const out: Record<string, Track> = {};
    for (const [name, c] of Object.entries(clips)) {
      if (!Array.isArray(c.frames) || c.frames.some((f) => f.length !== FRAME)) continue;
      const data = Float32Array.from(c.frames.flat());
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < c.n; i++) {
        const z = data[i * FRAME + F.footL + 2];
        lo = Math.min(lo, z);
        hi = Math.max(hi, z);
      }
      out[name] = { fps: c.fps, n: c.n, dur: c.dur, data, amp: c.n > 0 ? (hi - lo) / 2 : 0 };
    }
    sets[id as ClipSetId] = out;
  }
}

export function clipsReady(set: ClipSetId): boolean {
  return !!sets[set]?.idle;
}

export function track(set: ClipSetId, name: string): Track | null {
  return sets[set]?.[name] ?? null;
}

export const newPose = (): Pose => new Float32Array(FRAME);

/** Sample a track at `u` (0..1 through it), wrapping for loops or holding the ends. */
export function sampleAt(t: Track, u: number, loop: boolean, out: Pose): Pose {
  const x = loop ? (((u % 1) + 1) % 1) * t.n : Math.min(Math.max(u, 0), 1) * (t.n - 1);
  const i0 = Math.floor(x) % t.n;
  const i1 = loop ? (i0 + 1) % t.n : Math.min(i0 + 1, t.n - 1);
  const k = x - Math.floor(x);
  const a = i0 * FRAME, b = i1 * FRAME;
  for (let j = 0; j < FRAME; j++) out[j] = t.data[a + j] + (t.data[b + j] - t.data[a + j]) * k;
  fixQuats(out);
  return out;
}

/** Sample by time in seconds. */
export function sampleTime(t: Track, seconds: number, loop: boolean, out: Pose): Pose {
  return sampleAt(t, seconds / t.dur, loop, out);
}

/** out = a·(1−w) + b·w, quaternions taking the short way round. */
export function blendPose(out: Pose, a: Pose, b: Pose, w: number): Pose {
  for (let j = 0; j < FRAME; j++) out[j] = a[j] + (b[j] - a[j]) * w;
  for (const q of [F.qHips, F.qChest, F.qHead]) {
    const dot = a[q] * b[q] + a[q + 1] * b[q + 1] + a[q + 2] * b[q + 2] + a[q + 3] * b[q + 3];
    if (dot < 0) for (let j = 0; j < 4; j++) out[q + j] = a[q + j] - (b[q + j] + a[q + j]) * w;
  }
  fixQuats(out);
  return out;
}

/** Add a weighted pose: accumulate for a multi-way blend (normalise with `fixQuats` after). */
export function addPose(out: Pose, p: Pose, w: number): void {
  for (let j = 0; j < FRAME; j++) {
    if (j === F.qHips || j === F.qChest || j === F.qHead) {
      // Keep each quaternion on the same side as the running sum.
      const dot = out[j] * p[j] + out[j + 1] * p[j + 1] + out[j + 2] * p[j + 2] + out[j + 3] * p[j + 3];
      const k = dot < 0 ? -w : w;
      for (let i = 0; i < 4; i++) out[j + i] += p[j + i] * k;
      j += 3;
      continue;
    }
    out[j] += p[j] * w;
  }
}

/** Normalise the three quaternions in a pose. */
export function fixQuats(p: Pose): void {
  for (const q of [F.qHips, F.qChest, F.qHead]) {
    const l = Math.hypot(p[q], p[q + 1], p[q + 2], p[q + 3]) || 1;
    for (let j = 0; j < 4; j++) p[q + j] /= l;
  }
}

/** The clip set's rest pose: the first frame of its idle. */
export function restPose(set: ClipSetId, out: Pose = newPose()): Pose | null {
  const t = track(set, 'idle');
  return t ? sampleAt(t, 0, true, out) : null;
}

/**
 * How far, and which way, a body moves along the ground over a clip (the
 * hips' change from first to last frame, body space): deaths fall one way,
 * and the game turns them to fall away from the killing blow.
 */
export function clipDrift(t: Track): { x: number; z: number } {
  const last = (t.n - 1) * FRAME;
  return { x: t.data[last + F.hips] - t.data[F.hips], z: t.data[last + F.hips + 2] - t.data[F.hips + 2] };
}

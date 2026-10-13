/**
 * Galle harbour battles (README §12.7): Red Quill smugglers row up the
 * river under the fort in waves. Ring the harbour bell on the jetty, take
 * the sloop and sink them with its bow ink cannon.
 */
export const HARBOUR = {
  /** The jetty (land end), where the bell hangs, and where raiders come from. */
  bell: [-250, -163] as [number, number],
  jetty: { x: -250, z0: -164, z1: -146 },
  spawns: [[-312, -104], [-200, -132], [-30, -140]] as [number, number][],
  waves: 3,
  boatHp: 60,
  hpPerWave: 15,
  cannon: { speed: 34, cooldown: 0.9, damage: 32, splash: 3.2, splashDamage: 18 },
  pot: { range: 34, cooldown: 3.6, flight: 1.4, splash: 2.6, damage: 12 },
  boatSpeed: 5.5,
  /** Seconds you may be off the sloop before the smugglers win. */
  ashore: 20,
  reward: { xp: 450, shards: 260, perBoat: 25 },
  cooldown: 240,
} as const;

/** Boats in wave n (0-based). */
export function waveSize(n: number): number {
  return 2 + n;
}

/** Hull points of a smuggler boat in wave n. */
export function boatHp(n: number): number {
  return HARBOUR.boatHp + HARBOUR.hpPerWave * n;
}

/**
 * Pick a heading toward a goal that keeps the boat on water: try the
 * direct heading, then swing left and right in widening steps.
 */
export function waterHeading(x: number, z: number, gx: number, gz: number, probe: number, wet: (x: number, z: number) => boolean): number | null {
  const want = Math.atan2(gx - x, gz - z);
  for (const off of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.2, -2.2, Math.PI]) {
    const a = want + off;
    if (wet(x + Math.sin(a) * probe, z + Math.cos(a) * probe)) return a;
  }
  return null;
}

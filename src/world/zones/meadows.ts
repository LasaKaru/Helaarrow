import { terrainHeight, PLAY_RADIUS } from '../../../shared/terrain';
import { buildMesaCastle, buildCathedral, buildGothicGate, buildColonnade, addObelisk, buildMonolith } from '../Landmarks';
import { rng, randRange, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { buildCatacomb } from './caves';

const facing = (x: number, z: number): number => Math.atan2(-x, -z);

/** Bone Meadows: the ruined horizon from the reference video. */
export function buildMeadows(k: ZoneKit): void {
  const b = k.batch;
  const m = k.mats;
  const at = terrainHeight;
  buildCatacomb(k);
  buildMesaCastle(b, m, -40, at(-40, 470), 470, 7);
  buildCathedral(b, m, -260, at(-260, 400) - 1, 400, facing(-260, 400), 11);
  buildColonnade(b, m, 210, at(210, 420), 420, facing(210, 420) + Math.PI / 2, 12, 5);
  buildColonnade(b, m, 360, at(360, 180), 180, facing(360, 180) + Math.PI / 2, 9, 6);
  buildGothicGate(b, m, -400, at(-400, -170) - 1, -170, facing(-400, -170));
  buildMonolith(b, m, 330, at(330, -330) - 2, -330, facing(330, -330));
  buildCathedral(b, m, 60, at(60, -470) - 1, -470, facing(60, -470), 19);
  buildGothicGate(b, m, -150, at(-150, 430) - 1, 430, facing(-150, 430));
  // The old horizon ruins now sit inside the explorable ring: give them solid footprints.
  const solid = (x: number, z: number, hx: number, hz: number, h: number, yaw = facing(x, z)): void => {
    k.colliders.add({ kind: 'box', x, z, hx, hz, yaw, y0: -5, y1: at(x, z) + h });
    k.avoid.push([x, z, Math.max(hx, hz) + 4]);
  };
  solid(-40, 470, 22, 22, 40);
  solid(-260, 400, 9, 20, 30);
  solid(60, -470, 9, 20, 30);
  solid(330, -330, 5, 5, 40);
  for (const [x, z] of [[-400, -170], [-150, 430]] as const) {
    // Gate piers either side of the arch, passable through the middle.
    const yaw = facing(x, z);
    for (const s of [-1, 1]) solid(x + Math.cos(yaw) * s * 6, z - Math.sin(yaw) * s * 6, 2.2, 2.2, 22, yaw);
  }
  // Obelisk forest around the rim (some in black ink, ref 29 s).
  const r = rng(99);
  for (let i = 0; i < 70; i++) {
    const a = r() * TAU;
    const d = randRange(r, 340, 560);
    const x = Math.sin(a) * d, z = Math.cos(a) * d;
    const h = randRange(r, 10, 34);
    const w = h * randRange(r, 0.18, 0.3);
    addObelisk(b, r() < 0.15 ? m.ink : m.stone, x, at(x, z), z, h, w, (r() - 0.5) * 0.25, (r() - 0.5) * 0.25, r() * TAU);
    if (d < PLAY_RADIUS + 40) k.colliders.add({ kind: 'cyl', x, z, r: w * 0.6, y0: -2, y1: at(x, z) + h });
  }
}

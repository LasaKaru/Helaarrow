import { describe, expect, it } from 'vitest';
import {
  KEEP, NEW_KEEP, RAID, RECRUIT, STRONGHOLD_TEXT, WORKS, gatePos, holdsAlone, keepDefense, parseKeep, raidDue, raidPay, raidSize, readyToday,
  recruits, repairCost, settleRaid, workPos, workShortfall, wreckTarget, type KeepState,
} from '../shared/stronghold';
import { fortSpot, FORT_SITE } from '../shared/factions';
import { ITEMS } from '../shared/items';
import { ZONES } from '../shared/zones';
import { terrainHeight } from '../shared/terrain';
import { contentStrings } from '../shared/contentstrings';

const fresh = (): KeepState => ({ ...NEW_KEEP, done: [], broken: [], used: {} });

describe('your own fort (Phase 10, X10)', () => {
  it('stands on open, near-level ground in the Bone Meadows, clear of the camp, the banners and the fort', () => {
    const z = ZONES[KEEP.zone];
    expect(Math.hypot(KEEP.x - z.spawn[0], KEEP.z - z.spawn[1])).toBeGreaterThan(KEEP.radius + 30);
    for (const [x, zz] of z.sites) expect(Math.hypot(KEEP.x - x, KEEP.z - zz)).toBeGreaterThan(KEEP.radius + 30);
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const h = terrainHeight(KEEP.x + Math.sin(a) * KEEP.radius, KEEP.z + Math.cos(a) * KEEP.radius);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    expect(hi - lo).toBeLessThan(2.5);
    const f = fortSpot(KEEP.zone, (x, zz) => Math.hypot(x - KEEP.x, zz - KEEP.z) < KEEP.radius + FORT_SITE.radius + 30);
    if (f) expect(Math.hypot(f.x - KEEP.x, f.z - KEEP.z)).toBeGreaterThan(KEEP.radius + FORT_SITE.radius);
  });

  it('places every work inside the walls, apart from each other, with the gate in the wall facing the camp', () => {
    const g = gatePos();
    expect(Math.hypot(g.x - KEEP.x, g.z - KEEP.z)).toBeCloseTo(KEEP.radius);
    const camp = ZONES[KEEP.zone].spawn;
    expect(Math.hypot(g.x - camp[0], g.z - camp[1])).toBeLessThan(Math.hypot(KEEP.x - camp[0], KEEP.z - camp[1]));
    const inner = WORKS.filter((w) => w.id !== 'walls' && w.id !== 'gate').map((w) => workPos(w.id));
    for (const p of inner) expect(Math.hypot(p.x - KEEP.x, p.z - KEEP.z)).toBeLessThan(KEEP.radius - 2);
    for (let i = 0; i < inner.length; i++) for (let j = i + 1; j < inner.length; j++) expect(Math.hypot(inner[i].x - inner[j].x, inner[i].z - inner[j].z)).toBeGreaterThan(4);
    for (const w of WORKS) for (const id of Object.keys(w.cost.mats)) expect(ITEMS[id], id).toBeTruthy();
  });

  it('asks for every material short, and half the shards and no materials for a repair', () => {
    const walls = WORKS[0];
    const short = workShortfall(walls, 50, () => 0)!;
    expect(short.shards).toBe(walls.cost.shards - 50);
    expect(Object.keys(short.mats).sort()).toEqual(Object.keys(walls.cost.mats).sort());
    expect(workShortfall(walls, walls.cost.shards, () => 99)).toBeNull();
    expect(repairCost(walls)).toBe(Math.ceil(walls.cost.shards / 2));
    expect(workShortfall(walls, repairCost(walls), () => 0, true)).toBeNull();
  });

  it('houses recruits from the townsfolk you freed once the walls stand, more with the barracks', () => {
    const s = fresh();
    expect(recruits(s, 30)).toBe(0);
    s.done.push('walls');
    expect(recruits(s, RECRUIT.perSaved - 1)).toBe(0);
    expect(recruits(s, RECRUIT.perSaved * 2)).toBe(2);
    expect(recruits(s, 100)).toBe(RECRUIT.cap);
    s.done.push('barracks');
    expect(recruits(s, 100)).toBe(RECRUIT.capBarracks);
    s.broken.push('barracks');
    expect(recruits(s, 100)).toBe(RECRUIT.cap);
  });

  it('sends bigger bands after every raid held, and holds alone only when strong enough', () => {
    const s = fresh();
    expect(raidSize(s)).toBe(RAID.base);
    s.held = 50;
    expect(raidSize(s)).toBe(RAID.max);
    s.held = 0;
    s.done.push('walls');
    expect(holdsAlone(s, 0)).toBe(keepDefense(s, 0) >= RAID.base);
    s.done.push('gate', 'tower', 'barracks', 'forge', 'kennel');
    expect(holdsAlone(s, 30)).toBe(true);
    expect(keepDefense(s, 30)).toBeGreaterThan(keepDefense({ ...s, done: s.done.filter((d) => d !== 'forge') }, 30));
    expect(raidPay(6, true)).toBeGreaterThan(raidPay(6, false));
  });

  it('comes a few days after the walls go up, and a fallen raid wrecks the newest work but never the walls', () => {
    const s = fresh();
    expect(raidDue(s, 999)).toBe(false);
    s.done.push('walls');
    s.nextRaid = 10;
    expect(raidDue(s, 9)).toBe(false);
    expect(raidDue(s, 10)).toBe(true);
    const held = settleRaid(s, 10, true);
    expect(held.pay).toBeGreaterThan(0);
    expect(s.nextRaid).toBe(10 + RAID.every);
    expect(s.held).toBe(1);
    expect(settleRaid(s, 13, false).wrecked).toBeNull();
    s.done.push('gate', 'forge');
    expect(wreckTarget(s)).toBe('forge');
    expect(settleRaid(s, 16, false).wrecked).toBe('forge');
    expect(s.broken).toEqual(['forge']);
    expect(wreckTarget(s)).toBe('gate');
    expect(readyToday(s, 'forge', 17)).toBe(false);
  });

  it('gives the forge and kennel once a day', () => {
    const s = fresh();
    s.done.push('walls', 'forge');
    expect(readyToday(s, 'forge', 3)).toBe(true);
    s.used.forge = 3;
    expect(readyToday(s, 'forge', 3)).toBe(false);
    expect(readyToday(s, 'forge', 4)).toBe(true);
    expect(readyToday(s, 'kennel', 4)).toBe(false);
  });

  it('cleans a malformed save', () => {
    expect(parseKeep(null)).toEqual(NEW_KEEP);
    const p = parseKeep({ done: ['walls', 'forge', 'moat', 'forge', 4], broken: ['walls', 'forge', 'kennel'], used: { forge: 3.7, moat: 2, kennel: 'x' }, nextRaid: 12.4, held: -3, fallen: 2, seen: 'x' });
    expect(p.done).toEqual(['walls', 'forge']);
    expect(p.broken).toEqual(['forge']);
    expect(p.used).toEqual({ forge: 3 });
    expect(p).toMatchObject({ nextRaid: 12, held: 0, fallen: 2, seen: 0 });
    expect(parseKeep({ done: [], nextRaid: 5 }).nextRaid).toBe(-1);
  });

  it('has its text translated', () => {
    const c = contentStrings();
    const all = new Set([...c.missions, ...c.achievements, ...c.codex, ...c.systems]);
    for (const s of STRONGHOLD_TEXT) expect(all.has(s), s).toBe(true);
  });
});

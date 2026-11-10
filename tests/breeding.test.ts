import { describe, expect, it } from 'vitest';
import {
  BITE, BREED, GEAR, GEAR_IDS, HUSBANDRY_TEXT, NEW_HUSBANDRY, TRAITS, canTrain, cleanStats, coatFrom, gearFor, houndBite, houndName, houndNose,
  houndPace, mountArmour, mountGallop, mountNerve, mountSpeed, mountStats, nextGear, offspring, parseHusbandry, trainCost, trainTarget, wildStats,
  type Stats,
} from '../shared/breeding';
import { PETS, PET_GO } from '../shared/pets';
import { TAME, parseStable } from '../shared/taming';
import { ITEMS } from '../shared/items';
import { WORKS, workPos, KEEP } from '../shared/stronghold';
import { contentStrings } from '../shared/contentstrings';

describe('horses and hunting dogs (Phase 10, X10)', () => {
  it('gives wild animals middling traits, the same every time, and works them out for mounts tamed before', () => {
    for (let s = 0; s < 50; s++) for (const v of wildStats(s)) expect(v).toBeGreaterThanOrEqual(3), expect(v).toBeLessThanOrEqual(6);
    expect(wildStats(42)).toEqual(wildStats(42));
    const old = parseStable([{ kind: 'horse', color: 0x6a4024, coat: 'bay', name: 'Gale', from: 0 }])[0];
    expect(mountStats(old)).toEqual(mountStats({ ...old }));
    expect(mountStats({ ...old, stats: [9, 2, 7] })).toEqual([9, 2, 7]);
    expect(cleanStats([0, 11, 4.4])).toEqual([1, 10, 4]);
    expect(cleanStats([1, 2])).toBeNull();
    expect(TRAITS.horse).toEqual(['speed', 'stamina', 'nerve']);
    expect(TRAITS.hound).toEqual(['nose', 'bite', 'pace']);
  });

  it('trains the weakest trait once a day, dearer the higher it goes, until all are at ten', () => {
    expect(trainTarget([5, 3, 3])).toBe(1);
    expect(trainTarget([10, 10, 9])).toBe(2);
    expect(trainTarget([10, 10, 10])).toBe(-1);
    expect(trainCost(8)).toBeGreaterThan(trainCost(2));
    expect(canTrain(undefined, 0)).toBe(true);
    expect(canTrain(4, 4)).toBe(false);
    expect(canTrain(4, 5)).toBe(true);
  });

  it('breeds young with the parents’ traits averaged and a little luck, kept in range', () => {
    const a: Stats = [8, 4, 6], b: Stats = [6, 8, 2];
    let better = 0;
    for (let s = 0; s < 400; s++) {
      const f = offspring(a, b, s);
      for (let k = 0; k < 3; k++) {
        const mid = Math.round((a[k] + b[k]) / 2);
        expect(f[k]).toBeGreaterThanOrEqual(mid - 1);
        expect(f[k]).toBeLessThanOrEqual(mid + 2);
        if (f[k] > mid) better++;
      }
    }
    // Luck favours the breeder a little: four in ten rolls come out better.
    expect(better / 1200).toBeGreaterThan(0.3);
    expect(better / 1200).toBeLessThan(0.5);
    for (let s = 0; s < 50; s++) for (const v of offspring([10, 10, 10], [10, 10, 10], s)) expect(v).toBeLessThanOrEqual(BREED.max);
    const coats = Array.from({ length: 2000 }, (_, s) => coatFrom(s));
    expect(coats.filter((c) => c === 2).length / 2000).toBeLessThan(0.1);
    expect(coats.filter((c) => c === 0).length).toBeGreaterThan(700);
  });

  it('makes a trained mount faster, a stronger gallop, a steadier fighter, and its gear count', () => {
    const wild: Stats = [5, 5, 5], best: Stats = [10, 10, 10];
    expect(mountSpeed(wild, null)).toBe(1);
    expect(mountSpeed(best, null)).toBeGreaterThan(1.1);
    expect(mountSpeed(wild, 'saddle-riding')).toBeGreaterThan(mountSpeed(wild, null));
    expect(mountGallop(wild)).toBe(1);
    expect(mountGallop([5, 1, 5])).toBeLessThan(1);
    expect(mountNerve(best, 'saddle-war')).toBeGreaterThan(mountNerve(best, null));
    expect(mountArmour('barding')).toBeLessThan(1);
    expect(mountArmour('saddle-war')).toBe(1);
  });

  it('makes a hunting dog smell further, bite harder and run faster than plain Bandit with training and gear', () => {
    const mid: Stats = [5, 5, 5], best: Stats = [10, 10, 10];
    expect(houndNose(mid, null)).toBe(PETS.dog.sense);
    expect(houndNose(best, 'scent-pouch')).toBeGreaterThan(houndNose(best, null));
    expect(houndPace(mid, null).speed).toBeCloseTo(PETS.dog.speed);
    expect(houndPace(mid, null).range).toBe(PET_GO.range);
    expect(houndPace(best, 'harness').range).toBeGreaterThan(houndPace(best, null).range);
    expect(houndBite(best, 'collar-spiked')).toBeGreaterThan(houndBite(mid, null));
    expect(BITE.reach).toBeLessThan(PET_GO.sniff);
  });

  it('sells gear for each kind, cycles it at the rack and costs real materials', () => {
    expect(gearFor('mount')).toEqual(['saddle-riding', 'saddle-war', 'barding']);
    expect(gearFor('hound')).toEqual(['collar-spiked', 'scent-pouch', 'harness']);
    expect(nextGear('mount', null)).toBe('saddle-riding');
    expect(nextGear('mount', 'saddle-war')).toBe('barding');
    expect(nextGear('mount', 'barding')).toBeNull();
    for (const g of GEAR_IDS) for (const id of Object.keys(GEAR[g].cost.mats)) expect(ITEMS[id], id).toBeTruthy();
  });

  it('keeps the stables in the keep and lets foals fill the stable past what taming allows', () => {
    const s = WORKS.find((w) => w.id === 'stables')!;
    const p = workPos(s.id);
    expect(Math.hypot(p.x - KEEP.x, p.z - KEEP.z)).toBeLessThan(KEEP.radius - 2);
    expect(TAME.foals).toBeGreaterThan(TAME.stable);
    expect(houndName(3, ['Rook', 'Kalu'])).not.toMatch(/^(Rook|Kalu)$/);
  });

  it('cleans a malformed save', () => {
    expect(parseHusbandry(null)).toEqual(NEW_HUSBANDRY);
    const p = parseHusbandry({
      hounds: [{ name: 'Rook', stats: [4, 12, 5], gear: 'harness', trained: 2.5 }, { name: '', stats: [1, 1, 1] }, { name: 'Kalu', stats: [1, 2], gear: 'x' }, { name: 'Sudu', stats: [3, 3, 3], gear: 'barding' }],
      chosen: 7, owned: ['harness', 'harness', 'moat', 'barding'],
      expecting: [{ species: 'horse', due: 9, stats: [5, 5, 5], coat: 'bay', color: 123 }, { species: 'elephant', due: 9, stats: [5, 5, 5] }, { species: 'hound', due: 3.4, stats: [6, 6, 6] }, { species: 'cat', due: 1, stats: [1, 1, 1] }],
    });
    expect(p.hounds).toEqual([{ name: 'Rook', stats: [4, 10, 5], gear: 'harness', trained: 2 }, { name: 'Sudu', stats: [3, 3, 3], gear: null }]);
    expect(p.chosen).toBe(0);
    expect(p.owned).toEqual(['harness', 'barding']);
    expect(p.expecting.map((x) => x.species)).toEqual(['horse', 'hound']);
    expect(p.expecting[1].due).toBe(3);
    expect(p.pup).toBe(true);
  });

  it('has its text translated', () => {
    const c = contentStrings();
    const all = new Set([...c.missions, ...c.achievements, ...c.codex, ...c.systems]);
    for (const s of HUSBANDRY_TEXT) expect(all.has(s), s).toBe(true);
  });
});

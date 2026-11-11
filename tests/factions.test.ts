import { describe, expect, it } from 'vitest';
import { FACTIONS, FACTION_IDS, HUMAN_ROLES, MERC_COMPANIES, ROLE_DEFS, ROLE_TUNING, WARBAND, factionName, fromFront, humanLook, inZone, packHuman, unpackHuman, warbandReward, warbandRoles, warbandSpots } from '../shared/factions';
import { factionDoctrine } from '../shared/squad';
import { CITIES, VILLAGES, ZoneId } from '../shared/terrain';
import { ZONES } from '../shared/zones';
import { CAPE_STYLES, HAIR_STYLES, HEADGEAR, OUTFITS } from '../shared/protocol';
import { EnemyKind } from '../shared/rules';
import { contentStrings } from '../shared/contentstrings';

const LANDS = Object.values(ZoneId).filter((z): z is ZoneId => typeof z === 'number');
const HEX = /^#[0-9a-f]{6}$/i;

describe('human factions (X1)', () => {
  it('every land but the Margin has roadside camps, clear of the city, villages and battle grounds', () => {
    for (const z of LANDS) {
      const spots = warbandSpots(z);
      if (z === ZoneId.Margin) {
        expect(spots).toEqual([]);
        continue;
      }
      expect(spots.length, `zone ${z}`).toBeGreaterThanOrEqual(2);
      expect(spots.length).toBeLessThanOrEqual(WARBAND.perZone);
      const c = CITIES[z];
      for (const s of spots) {
        expect(Math.hypot(s.x - c.x, s.z - c.z)).toBeGreaterThan(c.r + WARBAND.clearCity - 1);
        for (const v of VILLAGES[z]) expect(Math.hypot(s.x - v.x, s.z - v.z)).toBeGreaterThan(v.r + WARBAND.clearVillage - 1);
        for (const [sx, sz] of ZONES[z].sites) expect(Math.hypot(s.x - sx, s.z - sz)).toBeGreaterThan(WARBAND.clearSite - 1);
        expect(inZone(s.faction, z)).toBe(true);
      }
      // Spread out, and the first camp is always highwaymen.
      for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) expect(Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z)).toBeGreaterThanOrEqual(WARBAND.apart - 1);
      expect(spots[0].faction).toBe('bandits');
      // The same land gives the same camps every time.
      expect(warbandSpots(z)).toEqual(spots);
    }
  });

  it('skips spots the world says are blocked', () => {
    const all = warbandSpots(ZoneId.Rhine);
    const some = warbandSpots(ZoneId.Rhine, (x, z) => Math.hypot(x - all[0].x, z - all[0].z) < 1);
    expect(some.some((s) => s.x === all[0].x && s.z === all[0].z)).toBe(false);
  });

  it('a captain leads every band of four or more, and co-op adds fighters', () => {
    for (const f of FACTION_IDS) {
      for (let seed = 0; seed < 40; seed++) {
        const all = warbandRoles(f, seed);
        // Hounds come with the scouts, on top of the band (X2).
        const r = all.filter((x) => x !== 'hound');
        expect(all.filter((x) => x === 'hound').length).toBe(r.filter((x) => x === 'scout').length);
        const [lo, hi] = FACTIONS[f].size;
        expect(r.length).toBeGreaterThanOrEqual(lo);
        expect(r.length).toBeLessThanOrEqual(hi);
        expect(r.filter((x) => x === 'captain').length).toBe(r.length >= 4 ? 1 : 0);
        for (const role of r) expect(role === 'captain' || FACTIONS[f].roles[role]).toBeTruthy();
        expect(warbandRoles(f, seed, 3).filter((x) => x !== 'hound').length).toBe(r.length + 2 * WARBAND.perPlayer);
      }
    }
  });

  it('roles borrow a sensible body: ranged roles throw, captains are heavies', () => {
    // W4: grenadiers lob bombs and cannoneers shells (no direct shot), the drummer beats rather than throws,
    // and a cannoneer stays at his gun.
    const lobs = new Set(['grenadier', 'drummer', 'cannoneer']);
    for (const role of HUMAN_ROLES) {
      const d = ROLE_DEFS[role];
      expect(d.hp).toBeGreaterThan(0.35);
      if (role !== 'cannoneer') expect(d.speed).toBeGreaterThan(0.7);
      expect(d.kind === EnemyKind.Thrower, role).toBe(d.shot !== undefined || lobs.has(role));
    }
    expect(ROLE_DEFS.cannoneer.speed).toBe(0);
    expect(ROLE_DEFS.brute.hp).toBeGreaterThan(ROLE_DEFS.shield.hp * 1.5);
    expect(ROLE_DEFS.brute.kind).toBe(EnemyKind.Brute);
    expect(ROLE_DEFS.captain.kind).toBe(EnemyKind.Brute);
    expect(ROLE_DEFS.crossbow.shot!).toBeGreaterThan(ROLE_DEFS.archer.shot!);
    expect(ROLE_DEFS.rider.speed).toBeGreaterThan(ROLE_DEFS.blade.speed);
  });

  it('shields and pavises cover the front only (X2)', () => {
    // Facing north (+z): an arrow flying south hits the front; one flying north hits the back.
    expect(fromFront(0, { x: 0, z: -1 })).toBe(true);
    expect(fromFront(0, { x: 0, z: 1 })).toBe(false);
    expect(fromFront(0, { x: 1, z: 0 })).toBe(false);
    expect(fromFront(0, { x: 0.3, z: -1 })).toBe(true);
    expect(fromFront(Math.PI / 2, { x: -1, z: 0 })).toBe(true);
    expect(fromFront(0, { x: 0, z: 0 })).toBe(false);
    expect(ROLE_TUNING.shield.front).toBeLessThan(0.5);
    expect(ROLE_TUNING.crossbow.pavise).toBeLessThan(ROLE_TUNING.shield.front);
    expect(ROLE_TUNING.crossbow.reload).toBeGreaterThan(ROLE_TUNING.archer.reload);
    expect(ROLE_TUNING.spear.windup).toBeLessThan(0.3);
    expect(ROLE_TUNING.captain.guard).toBeLessThan(1);
  });

  it('each faction fights its own way (X2)', () => {
    expect(factionDoctrine('mercs').advance).toBe('line');
    expect(factionDoctrine('bandits').advance).toBe('harass');
    expect(factionDoctrine('poachers').advance).toBe('ambush');
    expect(factionDoctrine('guild').attackers).toBe(1);
    for (const f of FACTION_IDS) expect(factionDoctrine(f).id).toBe(`f-${f}`);
    // A new role keeps the network codes of the old ones.
    expect(HUMAN_ROLES.indexOf('hound')).toBe(9);
    expect(HUMAN_ROLES.indexOf('gunner')).toBe(10);
    expect(HUMAN_ROLES.slice(11)).toEqual(['grenadier', 'drummer', 'brute', 'cannoneer']);
    expect(HUMAN_ROLES.length).toBeLessThanOrEqual(16);
    expect(packHuman('bandits', 'blade')).toBe(1);
  });

  it('dresses each faction in valid, land-specific clothes', () => {
    for (const z of LANDS) {
      for (const f of FACTION_IDS) {
        for (const role of HUMAN_ROLES) {
          const l = humanLook(f, role, z, 17);
          for (const k of ['hair', 'skin', 'cape', 'top', 'skirt', 'legs', 'bow'] as const) expect(l[k], `${f}/${role}/${z} ${k}`).toMatch(HEX);
          expect(HAIR_STYLES).toContain(l.hairStyle);
          expect(OUTFITS).toContain(l.outfit);
          expect(CAPE_STYLES).toContain(l.capeStyle);
          expect(HEADGEAR).toContain(l.headgear);
          expect(l.inkReactive).toBe(false);
          expect(l.height).toBeGreaterThan(0.85);
          // Only the armoured brute stands taller (W4).
          expect(l.height).toBeLessThan(role === 'brute' ? 1.32 : 1.2);
        }
      }
    }
    // Sellswords wear their company's colours; the Red Quill wears red.
    expect(humanLook('mercs', 'spear', ZoneId.Rhine, 3).top).toBe(MERC_COMPANIES[ZoneId.Rhine].colours[0]);
    expect(humanLook('redquill', 'captain', ZoneId.Meadows, 3).cape).toBe('#e0102f');
    // The same id gives the same person (host and clients agree).
    expect(humanLook('bandits', 'blade', ZoneId.Kandy, 42)).toEqual(humanLook('bandits', 'blade', ZoneId.Kandy, 42));
  });

  it('packs faction and role into a small code for co-op', () => {
    for (const f of FACTION_IDS) for (const role of HUMAN_ROLES) expect(unpackHuman(packHuman(f, role))).toEqual({ faction: f, role });
    expect(unpackHuman(0)).toBeNull();
    expect(unpackHuman(-3)).toBeNull();
    expect(unpackHuman(999)).toBeNull();
    expect(unpackHuman(1.5)).toBeNull();
  });

  it('names, rewards and where each faction works', () => {
    expect(factionName('mercs', ZoneId.China)).toBe('The Iron Crossbow Corps');
    expect(factionName('bandits', ZoneId.China)).toBe('Highwaymen');
    expect(inZone('poachers', ZoneId.Yala)).toBe(true);
    expect(inZone('poachers', ZoneId.Rhine)).toBe(false);
    for (const f of FACTION_IDS) expect(inZone(f, ZoneId.Margin)).toBe(false);
    const small = warbandReward('bandits', 3), big = warbandReward('bandits', 6);
    expect(big.shards).toBeGreaterThan(small.shards);
    expect(warbandReward('guild', 3).xp).toBeGreaterThan(warbandReward('bandits', 3).xp);
  });

  it('puts every name and lore line up for translation', () => {
    const g = contentStrings();
    const all = new Set([...g.systems]);
    for (const f of Object.values(FACTIONS)) expect(all.has(f.name) && all.has(f.lore)).toBe(true);
    for (const m of Object.values(MERC_COMPANIES)) expect(all.has(m.name)).toBe(true);
    for (const r of Object.values(ROLE_DEFS)) expect(all.has(r.name)).toBe(true);
  });
});

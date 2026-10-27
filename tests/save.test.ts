import { describe, expect, it } from 'vitest';
import { parseSave, completion, formatPlayTime, exportSaves, importSaves, readSlot, writeSlot, restoredSlots, deleteSlot } from '../src/game/SaveGame';
import { ZoneId } from '../shared/terrain';
import { MISSIONS } from '../shared/missions';

const valid = {
  v: 1, created: 1, updated: 2, playTime: 3725, zone: ZoneId.Lanka, pos: [10, 1.2, -20], kills: 42, ult: 3,
  look: {}, hero: 'kavi', loadout: ['rain', 'swarm', 'bogus'], waypoint: [5, 6],
  zones: { 1: { captured: [0, 2, 99, 'x'], victory: false, missions: ['l-tea'] }, 99: { captured: [0] } },
  inventory: { bag: [], shards: 5 },
};

describe('save slots', () => {
  it('parses and cleans a valid save', () => {
    const s = parseSave(valid, 1)!;
    expect(s).not.toBeNull();
    expect(s.slot).toBe(1);
    expect(s.zone).toBe(ZoneId.Lanka);
    expect(s.loadout).toEqual(['rain', 'swarm']);
    expect(s.zones[ZoneId.Lanka]!.captured).toEqual([0, 2]);
    expect(Object.keys(s.zones)).toEqual(['1']);
    expect(s.hero).toBe('kavi');
  });

  it('rejects corrupt or foreign data', () => {
    expect(parseSave(null, 0)).toBeNull();
    expect(parseSave({ ...valid, v: 2 }, 0)).toBeNull();
    expect(parseSave({ ...valid, zone: 42 }, 0)).toBeNull();
    expect(parseSave({ ...valid, pos: [1, 2] }, 0)).toBeNull();
    expect(parseSave({ ...valid, hero: '<img>' }, 0)!.hero).toBe('nila');
  });

  it('measures completion across zones', () => {
    const s = parseSave(valid, 0)!;
    const pct = completion(s, (z) => MISSIONS[z].missions.length);
    expect(pct).toBeGreaterThan(0);
    expect(pct).toBeLessThan(0.2);
    expect(formatPlayTime(3725)).toBe('1h 2m');
    expect(formatPlayTime(59)).toBe('0m');
  });
});

describe('save export / import', () => {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };

  it('round-trips slots and only restores newer ones', () => {
    store.clear();
    writeSlot(parseSave({ ...valid, updated: 100 }, 0)!);
    const file = JSON.stringify(exportSaves());
    expect(importSaves('not json')).toBe(-1);
    expect(importSaves('{"slots":[]}')).toBe(-1);
    // Same age: nothing to restore.
    expect(importSaves(file)).toBe(0);
    // Lost locally: restored.
    store.clear();
    expect(importSaves(file)).toBe(1);
    expect(readSlot(0)!.kills).toBe(42);
    // A newer local save is kept unless forced.
    writeSlot(parseSave({ ...valid, updated: 200, kills: 7 }, 0)!);
    expect(importSaves(file)).toBe(0);
    expect(readSlot(0)!.kills).toBe(7);
    expect(importSaves(file, true)).toBe(1);
    expect(readSlot(0)!.kills).toBe(42);
  });

  it('falls back to the previous save when a slot is damaged (H2)', () => {
    store.clear();
    restoredSlots.clear();
    writeSlot(parseSave({ ...valid, kills: 1 }, 1)!);
    writeSlot(parseSave({ ...valid, kills: 2 }, 1)!);
    // A crash mid-write leaves half a file.
    store.set('helarrow.save.v1.slot1', '{"v":1,"zone":');
    expect(readSlot(1)!.kills).toBe(1);
    expect(restoredSlots.has(1)).toBe(true);
    // Saving over the damaged slot keeps the good backup.
    writeSlot(parseSave({ ...valid, kills: 3 }, 1)!);
    expect(JSON.parse(store.get('helarrow.save.v1.slot1.bak')!).kills).toBe(1);
    expect(readSlot(1)!.kills).toBe(3);
    deleteSlot(1);
    expect(readSlot(1)).toBeNull();
    expect(store.has('helarrow.save.v1.slot1.bak')).toBe(false);
  });
});

describe('new game plus', () => {
  it('keeps the cycle number, clamped', async () => {
    const { parseSave } = await import('../src/game/SaveGame');
    const base = { v: 1, zone: 0, pos: [0, 0, 0] };
    expect(parseSave({ ...base, ngPlus: 2 }, 0)!.ngPlus).toBe(2);
    expect(parseSave({ ...base, ngPlus: 50 }, 0)!.ngPlus).toBe(9);
    expect(parseSave(base, 0)!.ngPlus).toBe(0);
  });
});

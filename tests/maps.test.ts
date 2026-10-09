import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAX_PROPS, decodeMap, emptyMap, encodeMap, mapId, parseMap, type MapDef } from '../shared/maps';
import { MapStore } from '../server/maps';

const sample = (): MapDef => ({
  ...emptyMap(1, 'Nila'), name: 'Lion Gate Gauntlet', spawn: [10, -20, Math.PI / 2], sites: [[30, 40], [-50, 60]], boss: [0, 111],
  props: [{ type: 'wall', x: 12.5, z: 3, rot: Math.PI / 4, scale: 1.5 }, { type: 'tower', x: -40, z: 22.5, rot: 0, scale: 1 }],
});

describe('map share codes', () => {
  it('round-trips a map', () => {
    const m = sample();
    const back = decodeMap(encodeMap(m))!;
    expect(back.name).toBe(m.name);
    expect(back.sites).toEqual(m.sites);
    expect(back.boss).toEqual(m.boss);
    expect(back.spawn![2]).toBeCloseTo(Math.PI / 2);
    expect(back.props[0]).toMatchObject({ type: 'wall', x: 12.5, z: 3, scale: 1.5 });
    expect(back.props[0].rot).toBeCloseTo(Math.PI / 4);
  });

  it('rejects junk and clamps hostile input', () => {
    expect(decodeMap('nope')).toBeNull();
    expect(decodeMap('HLM1.%%%')).toBeNull();
    const p = parseMap({ v: 1, z: 0, n: '<b>x</b>', b: [[0, 0], [1, 1], [2, 2], [3, 3]], p: [99, 0, 0, 0, 10, 0, 99999, 0, 0, 10, 0, 4, 4, 3, 999] })!;
    expect(p.name).toBe('bxb');
    expect(p.sites).toHaveLength(3);
    expect(p.props).toHaveLength(1);
    expect(p.props[0].scale).toBe(3);
    const many = { v: 1, z: 0, p: Array.from({ length: (MAX_PROPS + 50) * 5 }, (_, i) => (i % 5 === 4 ? 10 : 0)) };
    expect(parseMap(many)!.props).toHaveLength(MAX_PROPS);
  });

  it('ids are stable for the same content', () => {
    const c = encodeMap(sample());
    expect(mapId(c)).toBe(mapId(c));
    expect(mapId(c)).not.toBe(mapId(encodeMap(emptyMap(0))));
  });
});

describe('map workshop store', () => {
  it('publishes, lists, fetches, counts plays and persists', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hmaps-')), 'maps.json');
    const store = new MapStore(file, () => 1000);
    expect(store.publish('junk')).toEqual({ error: 'invalid map code' });
    expect(store.publish(encodeMap(emptyMap(0)))).toEqual({ error: 'empty map' });
    const r = store.publish(encodeMap(sample()));
    expect('id' in r).toBe(true);
    const id = (r as { id: string }).id;
    expect(store.publish(encodeMap(sample()))).toEqual({ id });
    expect(store.list('top')[0]).toMatchObject({ id, name: 'Lion Gate Gauntlet', author: 'Nila', props: 2, plays: 0 });
    expect(store.play(id)).toBe(1);
    store.flush();
    expect(new MapStore(file).get(id)?.plays).toBe(1);
  });
});

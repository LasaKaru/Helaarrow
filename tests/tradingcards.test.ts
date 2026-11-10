import { describe, it, expect } from 'vitest';
import { BADGES, CARD_SPEC, EMOTICONS, PROFILE_BACKGROUNDS, TRADING_CARDS, cardFiles } from '../shared/tradingcards';
import { HEROES } from '../shared/heroes';
import * as THREE from 'three';
import { heroCamera } from '../shared/storeassets';
import { setTerrainZone, terrainHeight } from '../shared/terrain';

describe('Steam trading cards (W6)', () => {
  it('has as many of each piece as Steam asks for', () => {
    expect(TRADING_CARDS.length).toBeGreaterThanOrEqual(CARD_SPEC.cards.min);
    expect(TRADING_CARDS.length).toBeLessThanOrEqual(CARD_SPEC.cards.max);
    expect(PROFILE_BACKGROUNDS.length).toBeGreaterThanOrEqual(CARD_SPEC.backgrounds.min);
    expect(PROFILE_BACKGROUNDS.length).toBeLessThanOrEqual(CARD_SPEC.backgrounds.max);
    expect(EMOTICONS.length).toBeGreaterThanOrEqual(CARD_SPEC.emoticons.min);
    expect(EMOTICONS.length).toBeLessThanOrEqual(CARD_SPEC.emoticons.max);
    expect(BADGES.filter((b) => b.level !== 'foil').length).toBe(CARD_SPEC.badgeLevels);
    expect(BADGES.filter((b) => b.level === 'foil').length).toBe(1);
  });

  it('every card shows a real hero with their own name and title', () => {
    for (const c of TRADING_CARDS) {
      const h = HEROES.find((x) => x.id === c.hero);
      expect(h, c.id).toBeTruthy();
      expect(c.name).toBe(h!.name);
      expect(c.title).toBe(h!.title);
    }
  });

  it('ids, files and emoticon names are unique', () => {
    const ids = [...TRADING_CARDS.map((c) => c.id), ...PROFILE_BACKGROUNDS.map((b) => b.id)];
    expect(new Set(ids).size).toBe(ids.length);
    const files = TRADING_CARDS.flatMap((c) => Object.values(cardFiles(c)));
    expect(new Set(files).size).toBe(files.length);
    for (const e of EMOTICONS) expect(e.id).toMatch(/^[a-z]{3,24}$/);
    expect(new Set(EMOTICONS.map((e) => e.id)).size).toBe(EMOTICONS.length);
  });

  it('badges grow a ring per level', () => {
    const lv = BADGES.filter((b) => b.level !== 'foil');
    lv.forEach((b, i) => expect(b.rings).toBe(i + 1));
  });

  it('frames each hero head to foot in the right of the card, clear of the name strip', () => {
    for (const c of TRADING_CARDS) {
      setTerrainZone(c.shot.zone);
      const k = heroCamera(c.shot, terrainHeight);
      // The game camera (CameraRig: 62° vertical field of view) on a 16:9 card.
      const cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 2000);
      cam.position.set(...k.pos);
      cam.lookAt(new THREE.Vector3(...k.target));
      cam.updateMatrixWorld();
      const at = (y: number) => {
        const p = new THREE.Vector3(k.hero[0], k.hero[1] + y, k.hero[2]).project(cam);
        return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
      };
      const feet = at(0), head = at(1.85);
      expect(feet.x, c.id).toBeGreaterThan(0.55);
      expect(feet.x, c.id).toBeLessThan(0.9);
      expect(head.y, c.id).toBeGreaterThan(0.05);
      expect(feet.y, c.id).toBeLessThan(0.97);
      // Big enough to read: at least a fifth of the card's height.
      expect(feet.y - head.y, c.id).toBeGreaterThan(0.2);
    }
  });
});

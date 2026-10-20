import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SIDE_BOND, SIDE_STORIES, nextChapter, parseSide } from '../shared/sidestories';
import { ALLY_NPCS } from '../shared/missions';
import { ITEMS } from '../shared/items';
import { SideStories, type SideHost } from '../src/game/SideStories';
import { ZoneId } from '../shared/terrain';

describe('companion side stories (F33)', () => {
  it('gives every ally a three-chapter story with a real keepsake', () => {
    expect(SIDE_STORIES.map((s) => s.ally).sort()).toEqual([...ALLY_NPCS].sort());
    for (const s of SIDE_STORIES) {
      expect(s.chapters).toHaveLength(3);
      if (s.reward.item) expect(ITEMS[s.reward.item], s.reward.item).toBeTruthy();
    }
  });

  it('unlocks chapters with the bond', () => {
    const p = { done: 0, active: false, count: 0 };
    expect(nextChapter('edmund', p, SIDE_BOND[0] - 1)).toBeNull();
    expect(nextChapter('edmund', p, SIDE_BOND[0])?.title).toBe('A Watchman’s Count');
    expect(nextChapter('edmund', { ...p, done: 1 }, SIDE_BOND[0])).toBeNull();
    expect(nextChapter('edmund', { ...p, done: 3 }, 5)).toBeNull();
    expect(parseSide({ edmund: { done: 9, active: true, count: 3 }, nobody: {} })).toEqual({ edmund: { done: 3, active: false, count: 3 } });
  });

  it('tells a whole story through talk, kills, travel and stats', () => {
    const player = new THREE.Vector3(0, 0, 0);
    const comp = new THREE.Vector3(1, 0, 0);
    let zone = ZoneId.Meadows;
    const rewards: (string | undefined)[] = [];
    const host: SideHost = {
      companion: () => 'edmund', companionPos: () => comp, bond: () => 5, name: () => 'Edmund',
      zone: () => zone, playerPos: () => player, victory: () => false,
      dialog: () => {}, banner: () => {}, toast: () => {}, reward: (_s, item) => rewards.push(item),
    };
    const s = new SideStories(host);
    const talk = (): void => { s.interact(true, 'E'); s.interact(true, 'E'); };
    expect(s.interact(false, 'E')).toContain('Talk with Edmund');
    talk();
    for (let i = 0; i < 40; i++) s.onKill();
    expect(s.told('edmund')).toBe(1);
    talk();
    for (let i = 0; i < 15; i++) s.onStat('headshot');
    expect(s.told('edmund')).toBe(2);
    talk();
    zone = ZoneId.Meadows;
    const g = SIDE_STORIES[0].chapters[2].goal as { x: number; z: number };
    player.set(g.x, 0, g.z);
    comp.set(g.x + 1, 0, g.z);
    s.update();
    expect(s.finished('edmund')).toBe(true);
    expect(rewards.pop()).toBe(SIDE_STORIES[0].reward.item);
  });
});

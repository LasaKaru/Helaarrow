import { describe, expect, it } from 'vitest';
import { HEROES, perksFor } from '../shared/heroes';
import { SKILLS } from '../shared/skills';
import { ABILITIES } from '../shared/companions';
import { ALLY_NPCS, MISSIONS } from '../shared/missions';
import { SIDE_STORIES } from '../shared/sidestories';
import { CODEX } from '../shared/codex';
import { FACE_MARKS, sanitizeLook } from '../shared/protocol';
import { ZoneId } from '../shared/terrain';

const NEW: [string, ZoneId, string][] = [
  ['lanying', ZoneId.China, 'cn-ally'],
  ['vasilisa', ZoneId.Rus, 'ru-ally'],
  ['jaci', ZoneId.Amazon, 'am-ally'],
  ['ulrich', ZoneId.Rhine, 'rh-ally'],
  ['kaya', ZoneId.Anatolia, 'an-ally'],
];

describe('heroes of the newest lands (X6)', () => {
  it('each is playable with its own perks, skill and codex entry', () => {
    for (const [id] of NEW) {
      const h = HEROES.find((x) => x.id === id);
      expect(h, id).toBeDefined();
      expect(Object.keys(h!.perks).length).toBeGreaterThan(0);
      const p = perksFor(id);
      expect(Object.values(p).every((v) => v > 0.5 && v < 1.5)).toBe(true);
      expect(SKILLS.filter((s) => s.hero === id)).toHaveLength(1);
      expect(CODEX.some((c) => c.id === `hero-${id}`)).toBe(true);
    }
    expect(new Set(HEROES.map((h) => h.id)).size).toBe(HEROES.length);
  });

  it('each waits in its land’s city as an ally, recruited by a mission there', () => {
    for (const [id, zone, mission] of NEW) {
      expect(ALLY_NPCS).toContain(id);
      const z = MISSIONS[zone];
      const npc = z.npcs.find((n) => n.id === id);
      expect(npc?.mission).toBe(mission);
      expect(z.missions.some((m) => m.id === mission)).toBe(true);
      expect(ABILITIES[id]).toBeDefined();
      const story = SIDE_STORIES.find((s) => s.ally === id);
      expect(story?.chapters).toHaveLength(3);
      expect(story!.chapters[2].goal).toEqual({ kind: 'warden', zone });
    }
  });

  it('face details: kept when valid, dropped when not, colour must be a colour', () => {
    for (const f of FACE_MARKS) {
      const l = sanitizeLook({ face: f, faceColor: '#123456' });
      if (f === 'none') expect(l.face).toBeUndefined();
      else expect(l.face).toBe(f);
      expect(l.faceColor).toBe('#123456');
    }
    expect(sanitizeLook({ face: 'horns', faceColor: 'red' }).face).toBeUndefined();
    expect(sanitizeLook({ face: 'scar', faceColor: 'javascript:1' }).faceColor).toBeUndefined();
    expect(sanitizeLook({}).face).toBeUndefined();
  });
});

import { ZoneId } from '../shared/terrain';
import { describe, expect, it } from 'vitest';
import { CHAPTERS, NEW_STORY, advance, parseStory, storyComplete, storyFraction, trialTotal } from '../shared/story';
import { WEAPONS } from '../shared/weapons';
import { MISSIONS } from '../shared/missions';
import { ITEMS } from '../shared/items';
import { MAX_LEVEL } from '../shared/skills';

describe('story chapters', () => {
  it('references real NPCs, missions and items', () => {
    for (const c of CHAPTERS) {
      if (c.reward.item) expect(ITEMS[c.reward.item], c.reward.item).toBeDefined();
      for (const s of c.steps) {
        if (s.goal.kind === 'talk') expect(MISSIONS[c.zone].npcs.some((n) => n.id === (s.goal as { npc: string }).npc)).toBe(true);
        if (s.goal.kind === 'mission') expect(MISSIONS[c.zone].missions.some((m) => m.id === (s.goal as { id: string }).id)).toBe(true);
      }
      expect(c.intro.shots.length).toBeGreaterThan(0);
    }
  });

  it('never asks for a hero level above the cap', () => {
    // A level step past MAX_LEVEL can never finish, and the whole story stops there.
    for (const c of CHAPTERS) for (const s of c.steps) {
      if (s.goal.kind === 'level') expect(s.goal.level, `${c.id}: ${s.text}`).toBeLessThanOrEqual(MAX_LEVEL);
    }
  });

  it('advances step by step through every chapter', () => {
    const p = { ...NEW_STORY };
    const total = CHAPTERS.reduce((n, c) => n + c.steps.length, 0);
    let chapters = 0;
    for (let i = 0; i < total; i++) {
      expect(storyComplete(p)).toBe(false);
      if (advance(p)) chapters++;
    }
    expect(chapters).toBe(CHAPTERS.length);
    expect(storyComplete(p)).toBe(true);
    expect(storyFraction(p)).toBe(1);
    expect(advance(p)).toBe(false);
  });

  it('cleans saved progress', () => {
    expect(parseStory(null)).toEqual(NEW_STORY);
    const i = CHAPTERS.findIndex((c) => c.id === 'tea-trial');
    expect(parseStory({ id: 'tea-trial', chapter: 0, step: 99, count: -4, seen: true })).toEqual({ v: 20, chapter: i, step: CHAPTERS[i].steps.length, count: 0, seen: true, id: 'tea-trial' });
    expect(parseStory({ chapter: 'x' }).chapter).toBe(0);
    expect(parseStory({ id: 'done', v: 20 }).chapter).toBe(CHAPTERS.length);
    // A story finished before Act XXIII goes home to the keep for the finale.
    expect(parseStory({ id: 'done', v: 19 }).id).toBe('erasure');
    expect(parseStory({ id: 'done', v: 18 }).id).toBe('erased-names');
    expect(parseStory({ id: 'done', v: 17 }).id).toBe('rising-river');
    // A story finished before Act XIII travels on to the Middle Kingdom.
    expect(parseStory({ id: 'done', v: 9 }).id).toBe('li-river');
    // A story finished before Act XIV travels on to the Birch Kingdom.
    expect(parseStory({ id: 'done', v: 10 }).id).toBe('birch-woods');
    // A story finished before Act XV travels on to the Green Sea.
    expect(parseStory({ id: 'done', v: 11 }).id).toBe('two-rivers');
    // A story finished before Act XVI travels on to the Rhineland.
    expect(parseStory({ id: 'done', v: 12 }).id).toBe('toll-castle');
    // A story finished before Act XVII travels on to Anatolia.
    expect(parseStory({ id: 'done', v: 13 }).id).toBe('chimneys');
    // A story finished before Act XVIII travels on to Poland (X9).
    expect(parseStory({ id: 'done', v: 14 }).id).toBe('hejnal');
    expect(parseStory({ id: 'done', v: 15 }).id).toBe('bells');
    expect(parseStory({ id: 'done', v: 16 }).id).toBe('fifth-sun');
  });

  it('sends stories finished before Act V into the secret cities', () => {
    const red = CHAPTERS.findIndex((c) => c.id === 'red-quill');
    expect(red).toBeGreaterThan(0);
    expect(parseStory({ id: 'done' })).toMatchObject({ chapter: red, step: 0, seen: false, id: 'red-quill' });
    expect(parseStory({ id: 'finale', step: 2 }).chapter).toBe(red);
    expect(parseStory({ id: 'finale', step: 2, v: 2 }).chapter).toBe(CHAPTERS.findIndex((c) => c.id === 'finale'));
  });

  it('sends stories finished before Act VI north to the Highlands', () => {
    const north = CHAPTERS.findIndex((c) => c.id === 'north');
    expect(north).toBeGreaterThan(CHAPTERS.findIndex((c) => c.id === 'finale'));
    expect(parseStory({ id: 'done', v: 2 })).toMatchObject({ chapter: north, step: 0, id: 'north' });
  });

  it('sends stories finished before Act VII down the eastern road', () => {
    const east = CHAPTERS.findIndex((c) => c.id === 'east');
    expect(east).toBeGreaterThan(CHAPTERS.findIndex((c) => c.id === 'grey-lady'));
    expect(parseStory({ id: 'done', v: 3 })).toMatchObject({ chapter: east, step: 0, seen: false, id: 'east' });
    expect(parseStory({ id: 'done', v: 4 }).id).toBe('old-capital');
    expect(parseStory({ id: 'grey-lady', step: 1, v: 3 }).chapter).toBe(CHAPTERS.findIndex((c) => c.id === 'grey-lady'));
  });

  it('Act VII crosses Yamato and Joseon to the Red Inkstone', () => {
    const act7 = CHAPTERS.filter((c) => c.act === 7);
    expect(act7.length).toBeGreaterThanOrEqual(6);
    expect(new Set(act7.map((c) => c.zone))).toEqual(new Set([ZoneId.Yamato, ZoneId.Joseon]));
    const kinds = act7.flatMap((c) => c.steps.map((s) => s.goal.kind));
    expect(kinds.filter((k) => k === 'viewpoint').length).toBe(2);
    expect(kinds.filter((k) => k === 'warden').length).toBe(2);
    const last = act7[act7.length - 1].steps.at(-1)!.goal;
    expect(last.kind === 'assassinate' && last.boss).toBe(true);
    for (const c of act7) for (const s of c.steps) if (s.goal.kind === 'assassinate') expect(Math.hypot(s.goal.x, s.goal.z)).toBeLessThan(440);
  });

  it('Act VI crosses the Northern Highlands to the Grey Lady', () => {
    const act6 = CHAPTERS.filter((c) => c.act === 6);
    expect(act6.length).toBeGreaterThanOrEqual(5);
    expect(new Set(act6.map((c) => c.zone))).toEqual(new Set([ZoneId.Highlands]));
    const last = act6[act6.length - 1].steps.at(-1)!.goal;
    expect(last.kind === 'assassinate' && last.boss).toBe(true);
  });

  it('Act V hunts the Red Quill through all three secret cities', () => {
    const act5 = CHAPTERS.filter((c) => c.act === 5);
    expect(act5.length).toBeGreaterThanOrEqual(5);
    const kinds = act5.flatMap((c) => c.steps.map((s) => s.goal.kind));
    expect(kinds.filter((k) => k === 'assassinate').length).toBeGreaterThanOrEqual(4);
    expect(kinds).toContain('viewpoint');
    expect(new Set(act5.map((c) => c.zone)).size).toBe(3);
    // Contract targets stand inside the play area.
    for (const c of act5) for (const s of c.steps) if (s.goal.kind === 'assassinate') expect(Math.hypot(s.goal.x, s.goal.z)).toBeLessThan(440);
  });

  it('migrates saves from the seven-chapter story by chapter id', () => {
    // Old index 2 was "Across the Sea".
    const old = parseStory({ chapter: 2, step: 1, count: 0, seen: true });
    expect(CHAPTERS[old.chapter].id).toBe('ch2');
    expect(old.step).toBe(1);
    // A finished old story continues into Act IV.
    const done = parseStory({ chapter: 7, step: 0, count: 0, seen: true });
    expect(CHAPTERS[done.chapter].id).toBe('return');
    expect(done.seen).toBe(false);
  });

  it('Act VIII follows the Scribe’s past through the far provinces to the Margin (F32)', () => {
    const act8 = CHAPTERS.filter((c) => c.act === 8);
    expect(act8.length).toBe(6);
    expect(new Set(act8.map((c) => c.zone))).toEqual(new Set([ZoneId.Anuradhapura, ZoneId.SilkRoad, ZoneId.Angkor, ZoneId.Himalaya, ZoneId.Margin]));
    expect(act8[act8.length - 1].numeral).toBe('EPILOGUE');
    expect(parseStory({ id: 'done', v: 4 })).toMatchObject({ id: 'old-capital', step: 0 });
  });

  it('Act IX takes the story to the temples of Bagan', () => {
    const act9 = CHAPTERS.filter((c) => c.act === 9);
    expect(act9.length).toBe(3);
    expect(new Set(act9.map((c) => c.zone))).toEqual(new Set([ZoneId.Bagan]));
    expect(act9[act9.length - 1].steps.some((s) => s.goal.kind === 'warden')).toBe(true);
    // A story finished at the end of Act VIII travels on to Bagan.
    expect(parseStory({ id: 'done', v: 5 })).toMatchObject({ id: 'thousand-temples', step: 0 });
  });

  it('Act X takes the story on to Ravana’s Kingdom', () => {
    // A story finished at the end of Act IX travels on to the Hela king's land.
    expect(parseStory({ id: 'done', v: 6 })).toMatchObject({ id: 'ravana-falls', step: 0 });
  });

  it('Act XI climbs into the hill country, to Kandy and Sri Pada', () => {
    // A story finished at the end of Act X goes up to the Hill Country.
    expect(parseStory({ id: 'done', v: 7 })).toMatchObject({ id: 'senkadagala', step: 0 });
    const act = CHAPTERS.filter((c) => c.act === 11);
    expect(act.map((c) => c.id)).toEqual(['senkadagala', 'esala', 'sri-pada', 'lamp-eater']);
    expect(act.every((c) => c.zone === ZoneId.Kandy)).toBe(true);
    // The pilgrimage ends with the sunrise at the summit, and the Perahera is part of the act.
    const pilgrimage = act[2].steps.map((s) => s.goal);
    expect(pilgrimage[pilgrimage.length - 1]).toEqual({ kind: 'count', stat: 'sunrise', count: 1 });
    expect(act[1].steps.some((s) => s.goal.kind === 'mission' && s.goal.id === 'kd-perahera')).toBe(true);
  });

  it('Act XII goes down to the southern shore, to Yala and the reef', () => {
    // A story finished at the end of Act XI travels on to the Southern Shore.
    expect(parseStory({ id: 'done', v: 8 })).toMatchObject({ id: 'leopard-country', step: 0 });
    const act = CHAPTERS.filter((c) => c.act === 12);
    expect(act.map((c) => c.id)).toEqual(['leopard-country', 'dry-waterholes', 'coral-garden', 'salt-witch']);
    expect(act.every((c) => c.zone === ZoneId.Yala)).toBe(true);
    // The coral garden chapter ends with a dive to the wreck.
    const reef = act[2].steps.map((s) => s.goal);
    expect(reef[reef.length - 1]).toEqual({ kind: 'count', stat: 'wreck', count: 1 });
  });

  it('is a twenty-three-act campaign that ends with the Last Line', () => {
    expect(CHAPTERS.length).toBeGreaterThanOrEqual(100);
    expect(new Set(CHAPTERS.map((c) => c.act))).toEqual(new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]));
    expect(CHAPTERS[0].id).toBe('prologue');
    expect(CHAPTERS[CHAPTERS.length - 1].id).toBe('last-line');
    for (let i = 1; i < CHAPTERS.length; i++) expect(CHAPTERS[i].act).toBeGreaterThanOrEqual(CHAPTERS[i - 1].act);
    expect(new Set(CHAPTERS.map((c) => c.id)).size).toBe(CHAPTERS.length);
    // Trials sit inside the play area and level gates climb.
    let lastLevel = 0;
    for (const c of CHAPTERS) for (const s of c.steps) {
      if (s.goal.kind === 'trial') {
        expect(Math.hypot(s.goal.x, s.goal.z) + s.goal.radius).toBeLessThan(300);
        expect(trialTotal(s.goal.waves)).toBeGreaterThan(5);
      }
      if (s.goal.kind === 'level') {
        expect(s.goal.level).toBeGreaterThan(lastLevel);
        lastLevel = s.goal.level;
      }
      if (s.goal.kind === 'count' && s.goal.stat === 'weapon') expect(WEAPONS[s.goal.weapon as keyof typeof WEAPONS]).toBeDefined();
    }
    for (const c of CHAPTERS) if (c.reward.weapon) expect(WEAPONS[c.reward.weapon as keyof typeof WEAPONS]).toBeDefined();
  });
});

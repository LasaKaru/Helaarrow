import { describe, expect, it } from 'vitest';
import { CHOICES } from '../shared/choices';
import { fortune, knownChoice, worldState } from '../shared/consequences';
import { AFTERWORDS, ENDINGS, afterwords, endingFor, endingScene } from '../shared/endings';
import { CHAPTERS } from '../shared/story';
import { CITIES, ZoneId } from '../shared/terrain';

// D4: choices change the world — cities, the lost, the Red Quill, survivors and endings.

describe('story choices (D4)', () => {
  it('asks six choices, each at a real chapter, each with two options', () => {
    expect(CHOICES.length).toBe(6);
    const ids = new Set(CHAPTERS.map((c) => c.id));
    for (const c of CHOICES) {
      expect(ids.has(c.chapter), c.chapter).toBe(true);
      for (const o of c.options) expect(knownChoice(c.chapter, o.key)).toBe(true);
    }
  });
});

describe('the world remembers (D4)', () => {
  const keys = new Set(Object.values(CITIES).map((c) => c.key));

  it('the militia makes one city thrive and leaves the other struggling, with someone missing', () => {
    const w = worldState({ magistrate: 'ravensmoor' });
    expect(keys.has('ravensmoor') && keys.has('kingsbridge')).toBe(true);
    expect(w.cities.ravensmoor.prosper).toBe(1);
    expect(w.cities.kingsbridge.prosper).toBe(-1);
    expect(w.cities.kingsbridge.lost.length).toBe(1);
    expect(w.cities.kingsbridge.why.length).toBeGreaterThan(10);
    expect(worldState({ magistrate: 'kingsbridge' }).cities.ravensmoor.prosper).toBe(-1);
  });

  it('the harbour fire costs Galle either its stores or one of its people', () => {
    expect(worldState({ 'galle-lanterns': 'people' }).cities.galle).toMatchObject({ prosper: -1, lost: [] });
    expect(worldState({ 'galle-lanterns': 'stores' }).cities.galle).toMatchObject({ prosper: 1, lost: [1] });
    expect(fortune(1).crowd).toBeGreaterThan(1);
    expect(fortune(1).prices).toBeLessThan(1);
    expect(fortune(-1).crowd).toBeLessThan(1);
    expect(fortune(-1).prices).toBeGreaterThan(1);
  });

  it('Ashgrave’s fate thins the Red Quill’s patrols, and decides whether he lives', () => {
    expect(worldState({}).patrolCut).toEqual([0, 0]);
    expect(worldState({ finale: 'execute' }).patrolCut).toEqual([1, 1]);
    expect(worldState({ finale: 'redeem' }).patrolCut).toEqual([2, 0]);
    expect(worldState({ finale: 'redeem' }).survivors).toContain('Lord Ashgrave');
    expect(worldState({ finale: 'execute' }).survivors).not.toContain('Lord Ashgrave');
  });
});

describe('endings (D4)', () => {
  const all = { 'galle-lanterns': 'people', heron: 'spare', 'margin-act': 'peace', finale: 'redeem' };
  const none = { 'galle-lanterns': 'stores', heron: 'blade', 'margin-act': 'duel', finale: 'execute' };

  it('five endings, by the brush and by mercy', () => {
    expect(ENDINGS.length).toBe(5);
    expect(endingFor({ ...all, 'first-page': 'break' }).id).toBe('many-hands');
    expect(endingFor({ ...all, 'first-page': 'keep' }).id).toBe('gentle-scribe');
    expect(endingFor({ ...none, 'first-page': 'break' }).id).toBe('unwritten-road');
    expect(endingFor({ ...none, 'first-page': 'keep' }).id).toBe('iron-page');
    expect(endingFor({ heron: 'spare', finale: 'redeem', 'first-page': 'keep' }).id).toBe('balanced-page');
  });

  it('tells what became of those you spared and the cities you helped', () => {
    const lines = afterwords({ ...all, magistrate: 'kingsbridge' });
    expect(lines.length).toBe(3);
    expect(lines[0]).toBe(AFTERWORDS['Lord Ashgrave']);
    expect(afterwords(none)).toEqual([AFTERWORDS.galle]);
    expect(afterwords({})).toEqual([]);
  });

  it('plays as a cutscene: the title card, then the Scribe line by line', () => {
    const sc = endingScene({ ...all, 'first-page': 'break' }, ZoneId.Margin, [0, 0], 0);
    expect(sc.shots[0].card?.title).toBe('The Many Hands');
    const spoken = sc.shots.flatMap((s) => s.lines ?? []);
    expect(spoken.length).toBe(6);
    expect(spoken.every((l) => l.speaker === 'The Scribe')).toBe(true);
  });
});

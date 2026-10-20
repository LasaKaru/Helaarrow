import { describe, expect, it } from 'vitest';
import { CHOICES, choiceEffects, choiceFor, parseChoices } from '../shared/choices';
import { CHAPTERS, parseStory } from '../shared/story';

describe('story choices (F34)', () => {
  it('asks each choice at the end of a real chapter', () => {
    for (const c of CHOICES) {
      expect(CHAPTERS.some((ch) => ch.id === c.chapter), c.chapter).toBe(true);
      expect(new Set(c.options.map((o) => o.key)).size).toBe(2);
    }
    expect(choiceFor('heron')?.title).toBe('Lord Kurogane');
    expect(choiceFor('prologue')).toBeNull();
  });

  it('keeps choices in the save and drops nonsense', () => {
    expect(parseChoices({ heron: 'blade', 'first-page': 'eat', nope: 'x' })).toEqual({ heron: 'blade' });
    const p = parseStory({ id: 'heron', step: 0, choices: { heron: 'spare' } });
    expect(p.choices).toEqual({ heron: 'spare' });
    expect(parseStory({ id: 'heron' }).choices).toBeUndefined();
  });

  it('turns the brush into a lasting edge', () => {
    expect(choiceEffects({})).toEqual({ inkRegen: 1, damage: 1 });
    expect(choiceEffects({ 'first-page': 'keep' }).inkRegen).toBeGreaterThan(1);
    expect(choiceEffects({ 'first-page': 'break' }).damage).toBeGreaterThan(1);
  });
});

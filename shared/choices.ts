/**
 * Story choices (F34). At three moments the campaign stops and asks you to
 * decide, and the decision stays with the save: Lord Kurogane's fate, what
 * to do about Akane, and what becomes of the Scribe's brush.
 */
export interface ChoiceOption {
  key: string;
  label: string;
  /** What choosing it does, in plain words. */
  effect: string;
  /** The line that closes the moment. */
  line: string;
}

export interface StoryChoice {
  /** The chapter whose ending asks it. */
  chapter: string;
  title: string;
  prompt: string;
  options: [ChoiceOption, ChoiceOption];
}

export const CHOICES: readonly StoryChoice[] = [
  {
    chapter: 'heron', title: 'Lord Kurogane', prompt: 'Kurogane kneels in the courtyard, his inkstone split. Tomoe waits to see what you will do.',
    options: [
      { key: 'blade', label: 'Take his blade', effect: 'Kurogane’s katana is yours now, whatever your level', line: 'You take the sword from his belt. Tomoe says nothing, and looks away.' },
      { key: 'spare', label: 'Spare him', effect: 'Tomoe’s bond grows, and she gives you her own lucky charm', line: 'You let him walk into exile. Tomoe bows to you, lower than she bows to lords.' },
    ],
  },
  {
    chapter: 'margin-act', title: 'Akane', prompt: 'Akane stands at the edge of the page, bow lowered for the first time. She could go on hunting you — or not.',
    options: [
      { key: 'peace', label: 'Offer her a brush', effect: 'Akane stops hunting you and leaves you a gift', line: 'She takes the brush and turns it over in her hands. “Maybe I will draw something of my own.”' },
      { key: 'duel', label: 'Challenge her', effect: 'Akane comes for her final duel soon, at full strength', line: '“Good,” she says. “I was hoping you would.” She is gone in a swirl of red.' },
    ],
  },
  {
    chapter: 'first-page', title: 'The Scribe’s Brush', prompt: 'The Scribe’s brush lies on the clean desk. Whoever holds it can write the scroll on.',
    options: [
      { key: 'keep', label: 'Keep the brush', effect: 'Your ink flows 12% faster, for good', line: 'You tuck the brush beside your arrows. The ink in your quiver hums.' },
      { key: 'break', label: 'Break the brush', effect: 'Your arrows hit 6% harder, for good — no one writes the world alone again', line: 'The brush snaps. Somewhere, a hundred hands pick up pens of their own.' },
    ],
  },
];

export function choiceFor(chapter: string): StoryChoice | null {
  return CHOICES.find((c) => c.chapter === chapter) ?? null;
}

/** Keep only known choices with valid options. */
export function parseChoices(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const c = choiceFor(k);
    if (c && typeof v === 'string' && c.options.some((o) => o.key === v)) out[k] = v;
  }
  return out;
}

/** Permanent stat effects of the choices made. */
export function choiceEffects(choices: Readonly<Record<string, string>>): { inkRegen: number; damage: number } {
  return {
    inkRegen: choices['first-page'] === 'keep' ? 1.12 : 1,
    damage: choices['first-page'] === 'break' ? 1.06 : 1,
  };
}

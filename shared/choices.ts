/**
 * Story choices (F34, D4). At six moments the campaign stops and asks you
 * to decide, and the decision stays with the save: the harbour fire in
 * Galle, which city gets the last militia, Lord Ashgrave's fate, Lord
 * Kurogane's, what to do about Akane, and what becomes of the Scribe's
 * brush. They change the world (shared/consequences.ts) and the ending.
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
    chapter: 'galle-lanterns', title: 'The Harbour Fire', prompt: 'The Quill’s lanterns have set Galle’s harbour alight. You can lead the harbour folk out through the smoke, or hold the fire back from the spice stores the whole city lives on.',
    options: [
      { key: 'people', label: 'Lead the people out', effect: 'Everyone lives; the stores burn and Galle’s prices rise for a while', line: 'The harbour folk walk out of the smoke behind you. Behind them, a year of cinnamon goes up in flames.' },
      { key: 'stores', label: 'Save the spice stores', effect: 'Galle prospers and its prices fall, but not everyone gets out', line: 'The stores stand. When the smoke clears, the harbour counts its people, and comes up short.' },
    ],
  },
  {
    chapter: 'magistrate', title: 'The Last Militia', prompt: 'The magistrate has bows enough to hold one city through the winter, not two. Ravensmoor or Kingsbridge — he will send them where you say.',
    options: [
      { key: 'ravensmoor', label: 'Send them to Ravensmoor', effect: 'Ravensmoor thrives; Kingsbridge struggles through the winter', line: 'The carts roll north to Ravensmoor. Kingsbridge watches them go and bolts its doors.' },
      { key: 'kingsbridge', label: 'Keep them in Kingsbridge', effect: 'Kingsbridge thrives; Ravensmoor struggles through the winter', line: 'The bows stay on Kingsbridge’s walls. Far to the north, Ravensmoor lights fewer lamps.' },
    ],
  },
  {
    chapter: 'finale', title: 'Lord Ashgrave', prompt: 'Ashgrave lies in the ink of his own last page, the Red Quill broken in his hand. He asks for nothing. The city is watching you.',
    options: [
      { key: 'execute', label: 'End him', effect: 'The Red Quill scatters in fear: fewer cultists walk the cities', line: 'You end it. Across Hela, men in red masks take them off and slip away.' },
      { key: 'redeem', label: 'Let him unwrite it', effect: 'Ashgrave lives to undo his work; the cult splits and many stand down', line: '“Then give me a blank page,” he says, “and I will spend my life unwriting the last one.”' },
    ],
  },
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

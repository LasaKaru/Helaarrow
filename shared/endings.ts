/**
 * Alternate endings (D4). When the Scribe's brush is kept or broken, the
 * Scribe tells how the story ends — one of five endings, chosen by the brush
 * and by how merciful you were along the way — and then what became of the
 * people your choices spared or lost, and of the cities you helped.
 * Pure: the game turns `endingScene` into a cutscene.
 */
import type { CutShot, Cutscene } from './story';
import type { Frame } from './cinema';
import { lineSeconds } from './cinema';
import { worldState } from './consequences';
import type { ZoneId } from './terrain';

export interface Ending {
  id: string;
  title: string;
  lines: string[];
}

export const ENDINGS: readonly Ending[] = [
  {
    id: 'many-hands', title: 'The Many Hands', lines: [
      'You broke the brush, and you spared the ones who could be spared.',
      'Now every hand in Hela holds a pen. The scroll is messier than it ever was — and kinder.',
      'Nobody writes the world alone again. That was the ending you chose.',
    ],
  },
  {
    id: 'gentle-scribe', title: 'The Gentle Scribe', lines: [
      'You kept the brush, and you used your mercy more than your arrows.',
      'The scroll is yours to write now. You write slowly, and you leave room in the margins.',
      'Where you pass, the ink dries soft. The world is safe in your hand — for now.',
    ],
  },
  {
    id: 'balanced-page', title: 'The Balanced Page', lines: [
      'Some you spared, and some you did not. The page remembers both.',
      'Hela is not saved, not lost — only written on, in your hand and others.',
      'The Scribe closes the book halfway, and leaves a ribbon where you stopped.',
    ],
  },
  {
    id: 'unwritten-road', title: 'The Unwritten Road', lines: [
      'You broke the brush, and you showed no one mercy on the way.',
      'No hand writes the world now, not even yours. The roads run wherever the wind takes them.',
      'It is a free world, and a hard one. You walk out of the last page alone.',
    ],
  },
  {
    id: 'iron-page', title: 'The Iron Page', lines: [
      'You kept the brush, and every choice you made was the hard one.',
      'The scroll is written now, neat and black and certain. No Yaksha will ever wake again.',
      'Nor will anything else you did not write. Hela is safe, and very quiet.',
    ],
  },
];

/** The ending a save has earned: the brush, and how many of the four merciful choices it made. */
export function endingFor(choices: Readonly<Record<string, string>>): Ending {
  const broke = choices['first-page'] === 'break';
  const mercy = worldState(choices).mercy;
  const id = mercy >= 3 ? (broke ? 'many-hands' : 'gentle-scribe') : mercy <= 1 ? (broke ? 'unwritten-road' : 'iron-page') : 'balanced-page';
  return ENDINGS.find((e) => e.id === id)!;
}

/** What became of the people and cities your choices touched. */
export const AFTERWORDS: Record<string, string> = {
  'Lord Ashgrave': 'Lord Ashgrave spends the rest of his days in a cell of blank paper, unwriting the Red Quill one line at a time.',
  'Lord Kurogane': 'Lord Kurogane teaches the children of Kyōhana to hold a sword, and how not to use it.',
  'Akane': 'Akane paints the first picture of her own, and leaves it on your doorstep without a word.',
  ravensmoor: 'Ravensmoor rings its bell every evening for the archer who sent it the militia.',
  kingsbridge: 'Kingsbridge’s great clock keeps perfect time, wound by the militia you left there.',
  galle: 'Galle’s harbour is busy again, and the spice ships sail on every tide.',
  'galle-people': 'In Galle they still tell how the archer walked out of the smoke with the whole harbour behind.',
};

/** The afterword lines for a save (at most three). */
export function afterwords(choices: Readonly<Record<string, string>>): string[] {
  const w = worldState(choices);
  const out = w.survivors.map((s) => AFTERWORDS[s]);
  for (const [city, f] of Object.entries(w.cities)) if (f.prosper > 0) out.push(AFTERWORDS[city]);
  if (choices['galle-lanterns'] === 'people') out.push(AFTERWORDS['galle-people']);
  return out.filter(Boolean).slice(0, 3);
}

/** The ending as a cutscene: the Scribe tells it over slow shots of the hero. */
export function endingScene(choices: Readonly<Record<string, string>>, zone: ZoneId, hero: [number, number], heroYaw: number): Cutscene {
  const e = endingFor(choices);
  const n = ENDINGS.indexOf(e) + 1;
  const ahead: [number, number] = [hero[0] + Math.sin(heroYaw) * 30, hero[1] + Math.cos(heroYaw) * 30];
  const kinds: Frame['kind'][] = ['wide', 'orbit', 'low', 'aerial'];
  const lines = [...e.lines, ...afterwords(choices)];
  const shots: CutShot[] = [
    { dur: 3.2, frame: { kind: 'aerial', a: 'hero', move: 'push' }, card: { title: e.title, sub: `Ending ${n} of ${ENDINGS.length}` }, cut: 'black', cue: 'swell' },
    ...lines.map((text, i): CutShot => ({
      dur: lineSeconds(text) + 0.6, frame: { kind: kinds[i % kinds.length], a: 'hero', side: i % 2 ? -1 : 1, move: 'drift' },
      act: [{ id: 'hero', pose: 'lookout', face: ahead }], cut: i === 0 ? 'white' : 'ink', lines: [{ speaker: 'The Scribe', text }],
    })),
  ];
  return { zone, shots, cast: [{ id: 'hero', kind: 'hero', at: hero, face: ahead }], music: 'swell' };
}

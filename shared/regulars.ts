/**
 * Named regulars (G9). Three people in every secret city keep their own
 * day — at the stall or the plaza in the morning, on a bench in the
 * evening, home at night — and each has a short story that moves on one
 * chapter a day when you stop to talk. Some chapters ask something of you
 * first (banish a few Yakshas, rescue townsfolk); the last one ends with a
 * gift and the city thinking a little better of you.
 */
import { activityAt, type Activity } from './routines';
import type { CityStyle } from './terrain';

export type RegularRole = 'baker' | 'veteran' | 'poet' | 'lamplighter' | 'mother' | 'musician';

/** Where a regular wants to be for each part of the day: a kind of city spot, or home (indoors). */
export type SpotKind = 'stall' | 'bench' | 'plaza' | 'door' | 'home';

export interface Chapter {
  /** What they say: {name} is them, {city} their city. */
  text: string;
  /** Something to do before the next chapter will come. */
  need?: { kills?: number; rescues?: number };
}

export interface RegularDef {
  role: RegularRole;
  title: string;
  icon: string;
  schedule: Record<Activity, SpotKind>;
  chapters: Chapter[];
  /** The gift at the end: shards, and a keepsake line for the toast. */
  gift: { shards: number; text: string };
}

export const REGULAR_DEFS: Record<RegularRole, RegularDef> = {
  baker: {
    role: 'baker', title: 'the baker', icon: '🥖',
    schedule: { rise: 'stall', work: 'stall', gather: 'plaza', home: 'home' },
    chapters: [
      { text: 'Flour’s short again. The millers won’t send carts down the road while Yakshas prowl it. If someone thinned them out, I could bake for all of {city}…', need: { kills: 5 } },
      { text: 'The carts came through this morning! The drivers said an archer had cleared the road. Sit, eat something — you look like you’ve been fighting all night.' },
      { text: 'I’ve been up since the third bell making these. Honey cakes, my grandmother’s way. Take them — {city} owes you more than bread.' },
    ],
    gift: { shards: 60, text: 'Honey cakes from {name}' },
  },
  veteran: {
    role: 'veteran', title: 'the old soldier', icon: '🛡️',
    schedule: { rise: 'bench', work: 'plaza', gather: 'bench', home: 'home' },
    chapters: [
      { text: 'I held the gate the last time they came. Forty years ago. Show me you can hold a line, archer — banish eight of them and come back.', need: { kills: 8 } },
      { text: 'Not bad. Not bad at all. When I was your age we had no ink, only iron and stubbornness. Tomorrow I’ll tell you about the night the bridge burned.' },
      { text: 'This arrowhead was pulled from my shoulder. Carry it. It has already been through one Yaksha and it will want another.' },
    ],
    gift: { shards: 80, text: 'An old arrowhead from {name}' },
  },
  poet: {
    role: 'poet', title: 'the young poet', icon: '🪶',
    schedule: { rise: 'bench', work: 'bench', gather: 'stall', home: 'home' },
    chapters: [
      { text: 'There is a flower seller at the market. I have written her eleven poems and read her none. Tell me — do archers ever feel afraid?' },
      { text: 'I read her the twelfth one! She laughed, but it was a kind laugh. She said the townsfolk talk of you — of the ones you pulled out of the raiders’ cages.', need: { rescues: 2 } },
      { text: 'We are to be married at the next festival. This poem is about you. It does not rhyme. Please don’t read it aloud.' },
    ],
    gift: { shards: 50, text: 'A poem that does not rhyme, from {name}' },
  },
  lamplighter: {
    role: 'lamplighter', title: 'the lamplighter', icon: '🏮',
    schedule: { rise: 'door', work: 'plaza', gather: 'stall', home: 'plaza' },
    chapters: [
      { text: 'Every lamp in {city}, every night, for thirty years. Lately the dark comes faster and the Yakshas come with it. Keep them off the streets for me?', need: { kills: 6 } },
      { text: 'Quiet nights, these last few. I could hear the river again. My daughter wants to take over the round. I told her she has to learn to love the dark first.' },
      { text: 'My first lantern. The glass is cracked, but it still remembers how to burn. Hang it somewhere you like coming home to.' },
    ],
    gift: { shards: 70, text: 'A cracked old lantern from {name}' },
  },
  mother: {
    role: 'mother', title: 'the worried mother', icon: '🧺',
    schedule: { rise: 'door', work: 'stall', gather: 'plaza', home: 'home' },
    chapters: [
      { text: 'My boy went to the hills to see the giants walking. He’s been gone two nights. If you’re out there, please — keep the Yakshas from his path.', need: { kills: 6 } },
      { text: 'He came home! Muddy to the knees, full of stories about an archer who sent the Yakshas running. He wants to be you, now. I am not sure how I feel about that.' },
      { text: 'He made you this. It is meant to be a bow. Please pretend it is a very good bow.' },
    ],
    gift: { shards: 55, text: 'A little wooden bow from {name}’s son' },
  },
  musician: {
    role: 'musician', title: 'the street musician', icon: '🪕',
    schedule: { rise: 'plaza', work: 'plaza', gather: 'plaza', home: 'home' },
    chapters: [
      { text: 'Every song in {city} is about the old wars. Nobody has written one about now. Go and do something worth singing, and I’ll be the first to sing it.', need: { kills: 10 } },
      { text: 'I have a verse! “The ink ran red, the arrows flew…” — no. Give me another day. Heroes are easier to fight beside than to rhyme.' },
      { text: 'It’s finished. They sang it in the square last night — the whole street. Here is the first copy, inked in my own hand.' },
    ],
    gift: { shards: 65, text: 'The first copy of a song about you, from {name}' },
  },
};

export const ROLES = Object.keys(REGULAR_DEFS) as RegularRole[];

/** Names per city style for the regulars. */
const NAMES: Record<CityStyle, string[]> = {
  tudor: ['Agnes', 'Wat', 'Mildred', 'Hob', 'Edith', 'Piers'],
  colonial: ['Constance', 'Josiah', 'Mercy', 'Silas', 'Patience', 'Ezra'],
  victorian: ['Florence', 'Albert', 'Beatrice', 'Cyril', 'Maud', 'Percival'],
  baronial: ['Morag', 'Angus', 'Elspeth', 'Callum', 'Isobel', 'Fergus'],
  edo: ['Okiku', 'Hachirō', 'Ume', 'Gonbei', 'Osen', 'Kichiemon'],
  hanok: ['Soon-ja', 'Man-sik', 'Bok-hee', 'Dol-soe', 'Geum-sun', 'Pan-gyu'],
  sinhala: ['Kumari', 'Appuhamy', 'Somawathie', 'Bandara', 'Leelawathie', 'Siripala'],
  oasis: ['Gulnara', 'Timur', 'Aysha', 'Rustam', 'Zarina', 'Bakhtiyar'],
  khmer: ['Sophea', 'Vibol', 'Chantrea', 'Rithy', 'Bopha', 'Sokha'],
  dzong: ['Pema', 'Tashi', 'Dechen', 'Norbu', 'Yangchen', 'Dorji'],
  burmese: ['Thiri', 'Aung', 'Mya', 'Kyaw', 'Hla', 'Zaw'],
  hela: ['Sandamali', 'Ravindu', 'Menaka', 'Asela', 'Dulani', 'Kasun'],
  tang: ['Mei', 'Jun', 'Lan', 'Wei', 'Xiu', 'Bo'],
  terem: ['Olga', 'Ivan', 'Darya', 'Mikita', 'Vasilisa', 'Yaroslav'],
  belle: ['Beatriz', 'Joaquim', 'Luzia', 'Raimundo', 'Iracema', 'Tiago'],
  rhenish: ['Liesel', 'Anton', 'Margarete', 'Wilhelm', 'Käthe', 'Bernhard'],
  ottoman: ['Ayşe', 'Mehmet', 'Fatma', 'Mustafa', 'Leyla', 'Emre'],
  polish: ['Zofia', 'Jan', 'Agnieszka', 'Tomasz', 'Krystyna', 'Wojciech'],
  parisian: ['Camille', 'Julien', 'Sophie', 'Antoine', 'Margaux', 'Lucien'],
  aztec: ['Xochitl', 'Tenoch', 'Citlali', 'Cuauhtli', 'Itzel', 'Mixtli'],
  siamese: ['Somchai', 'Malee', 'Anan', 'Ploy', 'Niran', 'Kanya'],
  egyptian: ['Meryt', 'Ahmose', 'Nebet', 'Senu', 'Tiy', 'Paser'],
  ruhuna: ['Dilini', 'Chaminda', 'Nirosha', 'Ruwan', 'Sandya', 'Kapila'],
  kandyan: ['Nadeesha', 'Tharindu', 'Chamari', 'Lahiru', 'Iresha', 'Sampath'],
  sketch: ['Ink', 'Quill', 'Smudge', 'Margin', 'Folio', 'Blot'],
};

export interface Regular {
  id: string;
  def: RegularDef;
  name: string;
}

/** The three regulars of a city: roles and names picked by its seed. */
export function cityRegulars(cityKey: string, style: CityStyle, seed: number): Regular[] {
  const roles = [...ROLES];
  const names = NAMES[style] ?? NAMES.tudor;
  const out: Regular[] = [];
  let s = seed >>> 0;
  const next = (): number => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 3; i++) {
    const role = roles.splice(Math.floor(next() * roles.length), 1)[0];
    out.push({ id: `${cityKey}:${role}`, def: REGULAR_DEFS[role], name: names[(Math.floor(next() * names.length) + i) % names.length] });
  }
  // No two share a name.
  for (let i = 1; i < out.length; i++) while (out.slice(0, i).some((o) => o.name === out[i].name)) out[i].name = names[(names.indexOf(out[i].name) + 1) % names.length];
  return out;
}

/** Where a regular wants to be at this point in the day (null phase: no day cycle, always at work). */
export function regularSpot(def: RegularDef, phase: number | null): SpotKind {
  return def.schedule[activityAt(phase)];
}

/** How far a story has come: chapters heard, the day the last one was heard, deeds since then. */
export interface Progress {
  heard: number;
  day: number;
  kills: number;
  rescues: number;
  /** Friendship (X7): cups of tea given, and the day of the last one. */
  gifts: number;
  giftDay: number;
}

export const NEW_PROGRESS: Progress = { heard: 0, day: -1, kills: 0, rescues: 0, gifts: 0, giftDay: -1 };

/**
 * Friendship (X7): bring a regular a cup of tea — one a day — and the city
 * thinks better of you each time; the fifth makes you a true friend, and
 * they give you something they have been keeping.
 */
export const FRIEND = { item: 'tea', max: 5, reward: 150 } as const;

/** Text friendship shows (translated with the content). */
export const FRIEND_TEXT = ['Give a cup of tea', 'Thank you — I won’t forget this', 'A true friend'] as const;

/** Whether a regular will take a gift today. */
export function canGift(p: Progress, day: number, hasTea: boolean): boolean {
  return hasTea && p.gifts < FRIEND.max && p.giftDay !== day;
}

/**
 * What talking to a regular gives right now: the next chapter, a reminder
 * of what they asked, a "come back tomorrow", or the story is done.
 */
export function nextBeat(def: RegularDef, p: Progress, day: number): { kind: 'chapter'; index: number } | { kind: 'need'; text: string } | { kind: 'tomorrow' } | { kind: 'done' } {
  if (p.heard >= def.chapters.length) return { kind: 'done' };
  if (p.heard > 0) {
    const need = def.chapters[p.heard - 1].need;
    if (need?.kills && p.kills < need.kills) return { kind: 'need', text: `Banish ${need.kills - p.kills} more Yaksha${need.kills - p.kills === 1 ? '' : 's'}` };
    if (need?.rescues && p.rescues < need.rescues) return { kind: 'need', text: `Rescue ${need.rescues - p.rescues} more townsfolk from a raid` };
    // One chapter a day.
    if (day <= p.day) return { kind: 'tomorrow' };
  }
  return { kind: 'chapter', index: p.heard };
}

/** Fill in {name} and {city}. */
export function fill(text: string, name: string, city: string): string {
  return text.replace(/\{name\}/g, name).replace(/\{city\}/g, city);
}

/** Saved progress, cleaned of anything malformed. */
export function parseProgress(raw: unknown): Record<string, Progress> {
  const out: Record<string, Progress> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue;
    const o = v as Record<string, unknown>;
    const n = (x: unknown, lo: number, hi: number): number => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, Math.floor(x))) : lo);
    out[k] = { heard: n(o.heard, 0, 9), day: n(o.day, -1, 1e7), kills: n(o.kills, 0, 1e4), rescues: n(o.rescues, 0, 1e4), gifts: n(o.gifts, 0, FRIEND.max), giftDay: n(o.giftDay, -1, 1e7) };
  }
  return out;
}

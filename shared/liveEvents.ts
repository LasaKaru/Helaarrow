/**
 * Live events (L1): a festival calendar on real-world dates.
 *
 * Each event runs for a few days around its real festival: the Sinhala and
 * Tamil New Year in April, Vesak and Poson on their full moons, the Esala
 * Perahera in the ten days before the Esala full moon, Obon and Tanabata on
 * their Japanese dates, Chuseok on the harvest moon, Deepavali on its new
 * moon, the Lunar New Year, the Lotus Lantern festival, Hanami and the long
 * winter nights. Lunar dates are worked out from the moon itself (a mean
 * synodic month from a known new moon, good to within a day, and the event
 * windows are several days long), so the calendar never needs updating.
 * Festivals of the wider world (W3) join them for players everywhere: the
 * Spring and Mid-Autumn Festivals, Maslenitsa and Carnaval (set from the
 * Orthodox and Western Easter), Kupala Night, Festa Junina, the Winter
 * Markets, All Hallows & Día de Muertos, Hıdrellez and Bonfire Night.
 *
 * While an event runs:
 *  - its land celebrates (the matching in-game festival is offered whatever
 *    the in-game season),
 *  - three limited-time challenges count your play,
 *  - a community goal adds up everyone's contributions on the server (and
 *    your own when offline),
 *  - finishing all three challenges earns the event's seal and shards.
 * Pure rules shared by the game, the server and tests.
 */
import type { ChallengeStat } from './challenges';
import type { FestivalKind } from './festivals';

const DAY = 86_400_000;
/** Mean synodic month (days) and a reference new moon (2000-01-06 18:14 UTC). */
const SYNODIC = 29.530588853;
const NEW_MOON_REF = Date.UTC(2000, 0, 6, 18, 14);

/** New moons between two times (ms), by the mean month. */
export function newMoonsBetween(a: number, b: number): number[] {
  const out: number[] = [];
  let k = Math.floor((a - NEW_MOON_REF) / (SYNODIC * DAY));
  for (;;) {
    const t = NEW_MOON_REF + k * SYNODIC * DAY;
    if (t > b) break;
    if (t >= a) out.push(t);
    k++;
  }
  return out;
}

export function fullMoonsBetween(a: number, b: number): number[] {
  return newMoonsBetween(a - 15 * DAY, b).map((t) => t + (SYNODIC / 2) * DAY).filter((t) => t >= a && t <= b);
}

export interface EventChallenge {
  id: string;
  stat: ChallengeStat;
  goal: number;
  text: string;
  /** Counts only in this land (zone id), when set. */
  zone?: number;
}

export interface CommunityGoal {
  stat: ChallengeStat;
  target: number;
  text: string;
}

export interface LiveEventDef {
  id: string;
  name: string;
  blurb: string;
  /** The land that celebrates; none = every land of Hela (festivals of the wider world, W3). */
  zone?: number;
  /** The in-game festival offered while it runs, if any. */
  festival?: FestivalKind;
  challenges: EventChallenge[];
  community: CommunityGoal;
  reward: { shards: number; seal: string };
  /** The event's window in a given year: [start, end) in ms (UTC dates). */
  window(year: number): [number, number] | null;
}

const d = (y: number, m: number, day: number): number => Date.UTC(y, m - 1, day);
/** A fixed-date window: from (m1, d1) to the end of (m2, d2). */
const fixed = (m1: number, d1: number, m2: number, d2: number) => (y: number): [number, number] => {
  const a = d(y, m1, d1);
  let b = d(y, m2, d2) + DAY;
  if (b <= a) b = d(y + 1, m2, d2) + DAY;
  return [a, b];
};
/** Around the full (or new) moon that falls between two dates. */
const lunar = (kind: 'full' | 'new', from: [number, number], to: [number, number], before: number, after: number, shift = 0) => (y: number): [number, number] | null => {
  const moons = (kind === 'full' ? fullMoonsBetween : newMoonsBetween)(d(y, from[0], from[1]), d(y, to[0], to[1]) + DAY);
  if (!moons.length) return null;
  const day = Math.floor(moons[0] / DAY) * DAY + shift * DAY;
  return [day - before * DAY, day + (after + 1) * DAY];
};
const C = (id: string, stat: ChallengeStat, goal: number, text: string, zone?: number): EventChallenge => ({ id, stat, goal, text, zone });

/** Western (Gregorian) Easter Sunday of a year, as a UTC day (the anonymous Gregorian algorithm). */
export function westernEaster(y: number): number {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, dd = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - dd - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return d(y, month, day);
}

/** Orthodox Easter Sunday (the Julian computus, given as a Gregorian UTC day; good for 1900–2099). */
export function orthodoxEaster(y: number): number {
  const a = y % 4, b = y % 7, c = y % 19, dd = (19 * c + 15) % 30, e = (2 * a + 4 * b - dd + 34) % 7;
  const month = Math.floor((dd + e + 114) / 31), day = ((dd + e + 114) % 31) + 1;
  return d(y, month, day) + 13 * DAY;
}

/** A window set from an Easter: from `from` to `to` days after it (negative = before), whole days. */
const fromEaster = (easter: (y: number) => number, from: number, to: number) => (y: number): [number, number] => {
  const e = easter(y);
  return [e + from * DAY, e + (to + 1) * DAY];
};

export const LIVE_EVENTS: LiveEventDef[] = [
  {
    id: 'seollal', name: 'Seollal — the Lunar New Year', zone: 5,
    blurb: 'The new year comes to the Joseon Valley: rice cakes, kites and the first sunrise.',
    challenges: [C('seollal-banish', 'banish', 120, 'Banish 120 Yakshas in the Joseon Valley', 5), C('seollal-mission', 'mission', 3, 'Complete 3 missions'), C('seollal-perfect', 'perfect', 40, 'Loose 40 perfect-draw arrows')],
    community: { stat: 'banish', target: 300_000, text: 'Together: banish 300,000 Yakshas for a lucky year' },
    reward: { shards: 400, seal: 'Seal of the First Sunrise' },
    window: lunar('new', [1, 21], [2, 20], 1, 3),
  },
  {
    id: 'hanami', name: 'Hanami — Blossom Viewing', zone: 4,
    blurb: 'The cherry trees of Yamato are in flower. Look up, for once.',
    challenges: [C('hanami-parkour', 'parkour', 40, 'Climb, vault and wall-run 40 times'), C('hanami-head', 'headshot', 40, 'Land 40 headshots in Yamato', 4), C('hanami-mission', 'mission', 2, 'Complete 2 missions')],
    community: { stat: 'headshot', target: 150_000, text: 'Together: land 150,000 headshots beneath the blossom' },
    reward: { shards: 350, seal: 'Seal of the Falling Petal' },
    window: fixed(3, 27, 4, 9),
  },
  {
    id: 'avurudu', name: 'Aluth Avurudu — the Sinhala & Tamil New Year', zone: 1,
    blurb: 'The koel calls, the hearths are lit at the auspicious hour, and the games begin.',
    challenges: [C('avurudu-banish', 'banish', 150, 'Banish 150 Yakshas in the Lanka Highlands', 1), C('avurudu-banner', 'banner', 2, 'Reclaim 2 banner sites'), C('avurudu-craft', 'craft', 4, 'Craft or upgrade 4 times')],
    community: { stat: 'banish', target: 300_000, text: 'Together: clear the island of 300,000 Yakshas for the new year' },
    reward: { shards: 450, seal: 'Seal of the Auspicious Hour' },
    window: fixed(4, 12, 4, 16),
  },
  {
    id: 'yeondeung', name: 'Yeondeunghoe — the Lotus Lantern Festival', zone: 5,
    blurb: 'Lanterns fill the valley for the Buddha’s birthday.',
    festival: 'yeondeung',
    challenges: [C('yeon-react', 'reaction', 40, 'Set off 40 ink reactions'), C('yeon-banish', 'banish', 100, 'Banish 100 Yakshas in the Joseon Valley', 5), C('yeon-mission', 'mission', 2, 'Complete 2 missions')],
    community: { stat: 'reaction', target: 120_000, text: 'Together: set off 120,000 ink reactions' },
    reward: { shards: 350, seal: 'Seal of the Lotus Lantern' },
    window: lunar('new', [4, 8], [5, 8], 6, 1, 7),
  },
  {
    id: 'vesak', name: 'Vesak', zone: 1,
    blurb: 'Lanterns and pandals light the island on the full moon of Vesak.',
    festival: 'vesak',
    challenges: [C('vesak-banish', 'banish', 200, 'Banish 200 Yakshas'), C('vesak-banner', 'banner', 3, 'Reclaim 3 banner sites'), C('vesak-react', 'reaction', 30, 'Set off 30 ink reactions')],
    community: { stat: 'banish', target: 500_000, text: 'Together: banish 500,000 Yakshas so every lantern stays lit' },
    reward: { shards: 500, seal: 'Seal of the Vesak Lantern' },
    window: lunar('full', [4, 30], [5, 29], 2, 4),
  },
  {
    id: 'poson', name: 'Poson', zone: 6,
    blurb: 'Pilgrims climb Mihintale on the June full moon, where the Dhamma first came to the island.',
    challenges: [C('poson-banish', 'banish', 120, 'Banish 120 Yakshas in Anuradhapura', 6), C('poson-mission', 'mission', 3, 'Complete 3 missions'), C('poson-head', 'headshot', 30, 'Land 30 headshots')],
    community: { stat: 'mission', target: 40_000, text: 'Together: complete 40,000 missions' },
    reward: { shards: 400, seal: 'Seal of Mihintale' },
    window: lunar('full', [5, 30], [6, 28], 2, 3),
  },
  {
    id: 'tanabata', name: 'Tanabata — the Star Festival', zone: 4,
    blurb: 'The weaver and the herdsman meet across the river of stars. Write your wish.',
    festival: 'tanabata',
    challenges: [C('tana-perfect', 'perfect', 50, 'Loose 50 perfect-draw arrows'), C('tana-head', 'headshot', 30, 'Land 30 headshots in Yamato', 4), C('tana-wave', 'wave', 8, 'Reach wave 8 in Endless Siege')],
    community: { stat: 'perfect', target: 200_000, text: 'Together: loose 200,000 perfect arrows across the sky' },
    reward: { shards: 300, seal: 'Seal of the Star River' },
    window: fixed(7, 6, 7, 8),
  },
  {
    id: 'perahera', name: 'Esala Perahera', zone: 13,
    blurb: 'Ten nights of drums, whip-crackers and torch-bearers, and the great tusker carrying the casket.',
    festival: 'perahera',
    challenges: [C('pera-banish', 'banish', 250, 'Banish 250 Yakshas in the Hill Country', 13), C('pera-brute', 'brute', 15, 'Banish 15 brutes'), C('pera-mission', 'mission', 4, 'Complete 4 missions')],
    community: { stat: 'banish', target: 600_000, text: 'Together: keep the procession safe — banish 600,000 Yakshas' },
    reward: { shards: 600, seal: 'Seal of the Tusker' },
    window: lunar('full', [7, 15], [8, 14], 10, 1),
  },
  {
    id: 'obon', name: 'Obon', zone: 4,
    blurb: 'The ancestors come home to Yamato. Dance for them, and light their way back.',
    festival: 'obon',
    challenges: [C('obon-banish', 'banish', 150, 'Banish 150 Yakshas in Yamato', 4), C('obon-mask', 'mask', 10, 'Shatter 10 Sanni masks'), C('obon-mission', 'mission', 2, 'Complete 2 missions')],
    community: { stat: 'banish', target: 300_000, text: 'Together: banish 300,000 Yakshas so the dead may rest' },
    reward: { shards: 400, seal: 'Seal of the Returning Lantern' },
    window: fixed(8, 13, 8, 16),
  },
  {
    id: 'chuseok', name: 'Chuseok — the Harvest Moon', zone: 5,
    blurb: 'The harvest moon rises full over the valley. Set a table for the ancestors.',
    festival: 'chuseok',
    challenges: [C('chu-banish', 'banish', 150, 'Banish 150 Yakshas in the Joseon Valley', 5), C('chu-craft', 'craft', 5, 'Craft or upgrade 5 times'), C('chu-banner', 'banner', 2, 'Reclaim 2 banner sites')],
    community: { stat: 'banish', target: 300_000, text: 'Together: guard the harvest — banish 300,000 Yakshas' },
    reward: { shards: 400, seal: 'Seal of the Harvest Moon' },
    window: lunar('full', [9, 8], [10, 8], 2, 2),
  },
  {
    id: 'deepavali', name: 'Deepavali — the Festival of Lights', zone: 1,
    blurb: 'Oil lamps on every step: light over darkness, on the new moon of Aippasi.',
    challenges: [C('deep-react', 'reaction', 50, 'Set off 50 ink reactions'), C('deep-head', 'headshot', 50, 'Land 50 headshots'), C('deep-wave', 'wave', 10, 'Reach wave 10 in Endless Siege')],
    community: { stat: 'reaction', target: 150_000, text: 'Together: 150,000 bursts of light — set off ink reactions' },
    reward: { shards: 450, seal: 'Seal of the Thousand Lamps' },
    window: lunar('new', [10, 17], [11, 15], 1, 2),
  },
  {
    id: 'longnight', name: 'The Long Night', zone: 9,
    blurb: 'Butter lamps in the high monasteries through the longest nights of the year.',
    challenges: [C('long-banish', 'banish', 200, 'Banish 200 Yakshas in the High Himalaya', 9), C('long-xp', 'xp', 8000, 'Earn 8,000 hero XP'), C('long-mask', 'mask', 12, 'Shatter 12 Sanni masks')],
    community: { stat: 'banish', target: 400_000, text: 'Together: keep the lamps burning — banish 400,000 Yakshas' },
    reward: { shards: 500, seal: 'Seal of the Butter Lamp' },
    window: fixed(12, 20, 1, 3),
  },
  // Festivals of the wider world (W3), for players everywhere. Those with no land of their own yet are kept in every land;
  // Phase 8's new lands give them a home (the Spring and Mid-Autumn festivals live in the Middle Kingdom, Maslenitsa and Kupala Night in the Birch Kingdom, the Festa Junina in the Green Sea, the Winter Markets in the Rhineland, Hıdrellez in Anatolia).
  {
    id: 'chunjie', name: 'Chūn Jié — the Spring Festival', zone: 15,
    blurb: 'Red lanterns, firecrackers and dumplings. The Nian beast hates noise and the colour red, so all of Hela drives it off with both, until the Lantern Festival.',
    challenges: [C('chun-react', 'reaction', 60, 'Set off 60 ink reactions — firecrackers for the new year'), C('chun-banish', 'banish', 150, 'Banish 150 Yakshas'), C('chun-mission', 'mission', 3, 'Complete 3 missions')],
    community: { stat: 'banish', target: 400_000, text: 'Together: drive off the Nian — banish 400,000 Yakshas' },
    reward: { shards: 450, seal: 'Seal of the Red Lantern' },
    // From the eve of the new year to the Lantern Festival, fifteen days later.
    window: lunar('new', [1, 21], [2, 20], 1, 15),
  },
  {
    id: 'zhongqiu', name: 'Zhōngqiū — the Mid-Autumn Festival', zone: 15,
    blurb: 'Mooncakes under the fullest moon. Hou Yi the archer shot nine suns from the sky; tonight every archer looks up at Chang’e.',
    challenges: [C('zq-perfect', 'perfect', 60, 'Loose 60 perfect-draw arrows'), C('zq-head', 'headshot', 40, 'Land 40 headshots'), C('zq-craft', 'craft', 4, 'Craft or upgrade 4 times')],
    community: { stat: 'perfect', target: 200_000, text: 'Together: loose 200,000 perfect arrows, as Hou Yi did' },
    reward: { shards: 400, seal: 'Seal of the Moon Rabbit' },
    window: lunar('full', [9, 8], [10, 8], 2, 2),
  },
  {
    id: 'maslenitsa', name: 'Maslenitsa — Butter Week', zone: 16,
    blurb: 'A week of blini, sledging and snow forts. On the last day the straw winter burns and spring is let in.',
    challenges: [C('masl-brute', 'brute', 12, 'Banish 12 brutes — storm the snow fort'), C('masl-banish', 'banish', 150, 'Banish 150 Yakshas'), C('masl-parkour', 'parkour', 30, 'Climb, vault and wall-run 30 times')],
    community: { stat: 'banish', target: 300_000, text: 'Together: burn the winter — banish 300,000 Yakshas' },
    reward: { shards: 400, seal: 'Seal of the Straw Winter' },
    // The week before Orthodox Lent: Monday to Forgiveness Sunday, seven weeks before Easter.
    window: fromEaster(orthodoxEaster, -55, -49),
  },
  {
    id: 'kupala', name: 'Kupala Night', zone: 16,
    blurb: 'On the shortest night, wreaths float down the rivers, the young leap over bonfires, and somewhere in the forest the fern flowers.',
    challenges: [C('kup-parkour', 'parkour', 40, 'Leap, climb and vault 40 times — over the bonfires'), C('kup-react', 'reaction', 40, 'Set off 40 ink reactions'), C('kup-mask', 'mask', 8, 'Shatter 8 Sanni masks')],
    community: { stat: 'reaction', target: 120_000, text: 'Together: light 120,000 ink reactions on the shortest night' },
    reward: { shards: 350, seal: 'Seal of the Fern Flower' },
    window: fixed(6, 21, 6, 24),
  },
  {
    id: 'carnaval', name: 'Carnaval',
    blurb: 'Five days of samba, drums and feathers before Lent. The whole of Hela dances in the streets.',
    challenges: [C('carn-parkour', 'parkour', 50, 'Climb, vault and wall-run 50 times — dance in the streets'), C('carn-react', 'reaction', 50, 'Set off 50 ink reactions'), C('carn-banish', 'banish', 200, 'Banish 200 Yakshas')],
    community: { stat: 'reaction', target: 200_000, text: 'Together: 200,000 bursts of colour — set off ink reactions' },
    reward: { shards: 500, seal: 'Seal of the Bateria' },
    // Friday before to Ash Wednesday (Easter − 46).
    window: fromEaster(westernEaster, -51, -46),
  },
  {
    id: 'festajunina', zone: 17, name: 'Festa Junina',
    blurb: 'Bonfires, quadrilha dances, paper flags and corn cakes for São João.',
    challenges: [C('jun-craft', 'craft', 5, 'Craft or upgrade 5 times — corn cakes and paper flags'), C('jun-mission', 'mission', 3, 'Complete 3 missions'), C('jun-perfect', 'perfect', 40, 'Loose 40 perfect-draw arrows at the fair')],
    community: { stat: 'mission', target: 40_000, text: 'Together: complete 40,000 missions' },
    reward: { shards: 400, seal: 'Seal of São João' },
    window: fixed(6, 22, 6, 29),
  },
  {
    id: 'wintermarkets', zone: 18, name: 'The Winter Markets',
    blurb: 'Christmas market season: mulled cider, carved toys and candle-lit stalls in every city square.',
    challenges: [C('wm-craft', 'craft', 6, 'Craft or upgrade 6 times'), C('wm-banner', 'banner', 2, 'Reclaim 2 banner sites'), C('wm-banish', 'banish', 150, 'Banish 150 Yakshas')],
    community: { stat: 'banish', target: 350_000, text: 'Together: keep the markets safe — banish 350,000 Yakshas' },
    reward: { shards: 450, seal: 'Seal of the Candle Arch' },
    window: fixed(11, 27, 12, 19),
  },
  {
    id: 'hallows', name: 'All Hallows & Día de Muertos',
    blurb: 'Carved lanterns, marigold paths and altars for the dead. The veil between the worlds is thin.',
    challenges: [C('hal-mask', 'mask', 12, 'Shatter 12 Sanni masks'), C('hal-banish', 'banish', 150, 'Banish 150 Yakshas'), C('hal-head', 'headshot', 30, 'Land 30 headshots')],
    community: { stat: 'banish', target: 300_000, text: 'Together: send 300,000 Yakshas back beyond the veil' },
    reward: { shards: 400, seal: 'Seal of the Marigold' },
    window: fixed(10, 29, 11, 2),
  },
  {
    id: 'hidrellez', zone: 19, name: 'Hıdrellez',
    blurb: 'Spring returns: wishes are tied to the rose tree, and everyone leaps over the fire for luck.',
    challenges: [C('hid-parkour', 'parkour', 30, 'Leap, climb and vault 30 times — over the fire'), C('hid-mission', 'mission', 2, 'Complete 2 missions'), C('hid-react', 'reaction', 30, 'Set off 30 ink reactions')],
    community: { stat: 'mission', target: 30_000, text: 'Together: complete 30,000 missions for a good year' },
    reward: { shards: 300, seal: 'Seal of the Rose Tree' },
    window: fixed(5, 4, 5, 6),
  },
  {
    id: 'bonfire', name: 'Bonfire Night', zone: 3,
    blurb: 'Remember, remember the fifth of November: bonfires and fireworks over the Northern Highlands.',
    challenges: [C('bon-react', 'reaction', 40, 'Set off 40 ink reactions — fireworks'), C('bon-banish', 'banish', 120, 'Banish 120 Yakshas in the Northern Highlands', 3), C('bon-head', 'headshot', 25, 'Land 25 headshots')],
    community: { stat: 'reaction', target: 100_000, text: 'Together: 100,000 fireworks over Hela' },
    reward: { shards: 300, seal: 'Seal of the Fifth' },
    window: fixed(11, 4, 11, 6),
  },
];

export function eventById(id: string): LiveEventDef | undefined {
  return LIVE_EVENTS.find((e) => e.id === id);
}

export interface EventRun {
  def: LiveEventDef;
  start: number;
  end: number;
  /** A key for this year's running (progress is kept per run). */
  run: string;
}

/** Every event's run that overlaps [a, b). */
export function runsBetween(a: number, b: number): EventRun[] {
  const out: EventRun[] = [];
  const y0 = new Date(a).getUTCFullYear() - 1, y1 = new Date(b).getUTCFullYear();
  for (let y = y0; y <= y1; y++) {
    for (const def of LIVE_EVENTS) {
      const w = def.window(y);
      if (w && w[1] > a && w[0] < b) out.push({ def, start: w[0], end: w[1], run: `${def.id}-${y}` });
    }
  }
  return out.sort((x, y) => x.start - y.start);
}

/** The events running now. */
export function activeEvents(now: number): EventRun[] {
  return runsBetween(now, now + 1);
}

/** The next events to start after now. */
export function upcomingEvents(now: number, n = 3): EventRun[] {
  return runsBetween(now + 1, now + 400 * DAY).filter((r) => r.start > now).slice(0, n);
}

/** "3 days", "5 h", "40 min": how long until a time. */
export function timeLeft(ms: number): string {
  if (ms <= 0) return 'now';
  const h = ms / 3_600_000;
  if (h >= 48) return `${Math.floor(h / 24)} days`;
  if (h >= 1) return `${Math.floor(h)} h`;
  return `${Math.max(1, Math.round(h * 60))} min`;
}

/** Does a challenge count this bump (its stat, in its land if it has one)? */
export function counts(c: { stat: ChallengeStat; zone?: number }, stat: ChallengeStat, zone: number): boolean {
  return c.stat === stat && (c.zone === undefined || c.zone === zone);
}

/** Community contributions: the most one install may add to a goal in a day (anything above is dropped). */
export const COMMUNITY_DAILY_CAP = 2000;

/** A community goal's progress (0..1). */
export function communityProgress(total: number, target: number): number {
  return target > 0 ? Math.max(0, Math.min(1, total / target)) : 0;
}

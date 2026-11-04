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
  /** The land that celebrates. */
  zone: number;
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

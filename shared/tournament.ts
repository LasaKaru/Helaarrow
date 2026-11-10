/**
 * The tournament circuit (Phase 10, X10). Nine archery contests across the
 * lands, from Kyōhana in the east to Cologne on the Rhine, each held on a
 * field outside the city walls and each with a famous rival to beat:
 *
 * - **Butts:** six arrows at three boards, near, middle and far; the farther
 *   board scores double and triple.
 * - **Running target:** a painted board slides along a rail and comes back
 *   faster every time you hit it.
 * - **Popinjay:** a wooden bird on a tall pole. Each hit knocks off a piece;
 *   bring down the body for the big score, with the seconds left as a bonus.
 *
 * Beat the rival's score to win the stop. Win every other stop and Cologne's
 * Schützenfest, the final, opens; win that and you are Champion of the Circuit.
 *
 * Pure rules shared by the game and tests.
 */
import { CITIES, VILLAGES, ZoneId, terrainHeight } from './terrain';
import { ZONES } from './zones';

export type ContestKind = 'butts' | 'running' | 'popinjay';

export interface Stop {
  id: string;
  zone: ZoneId;
  city: string;
  title: string;
  kind: ContestKind;
  rival: { name: string; title: string; line: string };
  /** The score to beat. */
  par: number;
  /** Shards for winning the stop the first time. */
  prize: number;
}

export const CONTEST = {
  butts: { arrows: 6, time: 90, boards: [22, 40, 60] as const, mul: [1, 2, 3] as const, w: 0.7 },
  running: { time: 60, dist: 30, rail: 22, speed: 3.2, faster: 0.6, w: 0.55 },
  popinjay: { time: 60, dist: 18, pole: 12, pieces: 5, piece: 10, body: 30, hit: 0.75 },
  /** The field: the shooting line is here, the targets lie out ahead of it (m). */
  field: { clear: 70, width: 30 },
  /** Stand within this of the judge's table to talk (m), and stay within `line` of the shooting line during a round. */
  judge: 3.5,
  line: 4,
} as const;

export const STOPS: Stop[] = [
  { id: 'kyohana', zone: ZoneId.Yamato, city: 'Kyōhana', title: 'The Plum-Blossom Butts', kind: 'butts', rival: { name: 'Tomoe Asagiri', title: 'the Plum-Blossom Bow', line: 'One breath, one arrow. Show me you can be still.' }, par: 48, prize: 220 },
  { id: 'hanyang', zone: ZoneId.Joseon, city: 'Hanyang', title: 'The Willow Pavilion', kind: 'running', rival: { name: 'Yi Seo-yeon', title: 'of the Willow Bow', line: 'The board runs like a startled deer. So did my last opponent.' }, par: 42, prize: 240 },
  { id: 'changan', zone: ZoneId.China, city: 'Chang’an', title: 'The Hundred Paces', kind: 'butts', rival: { name: 'Gao Lian', title: 'who Pierces the Willow Leaf', line: 'At a hundred paces I split a willow leaf. At sixty, I am merely bored.' }, par: 60, prize: 260 },
  { id: 'vijithapura', zone: ZoneId.Anuradhapura, city: 'Vijithapura', title: 'The Dunu Shilpa Field', kind: 'running', rival: { name: 'Dunuvila Mahinda', title: 'Master of the Bow-Art', line: 'My grandfather taught the king’s archers. Today I teach you.' }, par: 52, prize: 280 },
  { id: 'marakanda', zone: ZoneId.SilkRoad, city: 'Marakanda', title: 'The Qabaq Pole', kind: 'popinjay', rival: { name: 'Bahram Tir', title: 'the Golden Gourd', line: 'On the steppe we shoot the gourd from the pole at a gallop. Standing still is a gift.' }, par: 68, prize: 300 },
  { id: 'istanbul', zone: ZoneId.Anatolia, city: 'Istanbul', title: 'The Okmeydanı', kind: 'butts', rival: { name: 'Mehmed Tozkoparan', title: 'the Dust-Raiser', line: 'On the Arrow Field the stones mark every record shot. None of them are yours.' }, par: 76, prize: 320 },
  { id: 'krakow', zone: ZoneId.Poland, city: 'Kraków', title: 'The Fowler Brotherhood’s Rooster', kind: 'popinjay', rival: { name: 'Jan Kurek', title: 'King of the Fowlers', line: 'Whoever brings down the silver rooster is king for a year. I have been king for three.' }, par: 80, prize: 340 },
  { id: 'paris', zone: ZoneId.France, city: 'Paris', title: 'The Papegai', kind: 'popinjay', rival: { name: 'Mathilde Archambault', title: 'of the Company of the Bow', line: 'The parrot has stood on its pole since spring. It is waiting for someone worthy. Not you, I think.' }, par: 86, prize: 360 },
  { id: 'cologne', zone: ZoneId.Rhine, city: 'Cologne', title: 'The Schützenfest', kind: 'running', rival: { name: 'Gottfried Adler', title: 'King of the Marksmen', line: 'Every archer on the circuit, and only one of us goes home a king.' }, par: 72, prize: 600 },
];

export const FINAL = 'cologne';

/**
 * Where a stop's field lies: the shooting line just outside the city, with
 * the targets out ahead along `yaw`. The whole strip must be open, near
 * level, on the map and clear of villages, banner sites, the camp, the
 * Warden's ring and the fort (`blocked` adds buildings, water and the fort).
 */
export function fieldSpot(zone: ZoneId, blocked: (x: number, z: number) => boolean = () => false): { x: number; z: number; yaw: number } | null {
  const city = CITIES[zone], def = ZONES[zone], F = CONTEST.field;
  const away = (x: number, z: number): boolean => {
    if (Math.abs(x) > 385 || Math.abs(z) > 385) return false;
    if (Math.hypot(x - city.x, z - city.z) < city.r + 6) return false;
    if (Math.hypot(x - def.spawn[0], z - def.spawn[1]) < 30 || Math.hypot(x - def.boss[0], z - def.boss[1]) < 50) return false;
    if (def.sites.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 36)) return false;
    return !VILLAGES[zone].some((v) => Math.hypot(x - v.x, z - v.z) < v.r + 10);
  };
  for (const extra of [18, 30, 44, 60]) {
    for (let k = 0; k < 32; k++) {
      // Try the side facing the middle of the map first, then swing round both ways.
      const toMid = Math.atan2(-city.x, -city.z);
      const a = toMid + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 16);
      const x = city.x + Math.sin(a) * (city.r + extra), z = city.z + Math.cos(a) * (city.r + extra);
      // The targets run out tangentially to the walls, so the strip hugs the town without crossing it.
      for (const yaw of [a + Math.PI / 2, a - Math.PI / 2]) {
        let ok = true, lo = Infinity, hi = -Infinity;
        for (let d = -6; d <= F.clear && ok; d += 6) {
          for (const side of [-F.width / 2, 0, F.width / 2]) {
            const px = x + Math.sin(yaw) * d + Math.cos(yaw) * side, pz = z + Math.cos(yaw) * d - Math.sin(yaw) * side;
            if (!away(px, pz) || blocked(px, pz)) { ok = false; break; }
            const hh = terrainHeight(px, pz);
            lo = Math.min(lo, hh);
            hi = Math.max(hi, hh);
          }
        }
        if (ok && hi - lo < 5) return { x: Math.round(x), z: Math.round(z), yaw };
      }
    }
  }
  return null;
}

/** The champion's prize, once Cologne is won. */
export const CHAMPION = { shards: 1500, item: 'charm-sun', xp: 2000 } as const;

export function stopIn(zone: ZoneId): Stop | null {
  return STOPS.find((s) => s.zone === zone) ?? null;
}

/** The final opens once every other stop is won. */
export function finalOpen(won: string[]): boolean {
  return STOPS.every((s) => s.id === FINAL || won.includes(s.id));
}

/** Can you enter this stop? */
export function canEnter(stop: Stop, won: string[]): boolean {
  return stop.id !== FINAL || finalOpen(won);
}

/** Points for an arrow on a butts board (face score × the board's multiplier). */
export function buttsPoints(board: number, face: number): number {
  return face * (CONTEST.butts.mul[board] ?? 1);
}

/** Where the running target is along its rail (-1 one end, 1 the other) after `t` seconds at `speed` m/s, back and forth. */
export function railPos(t: number, speed: number): number {
  const period = (CONTEST.running.rail * 2) / Math.max(0.1, speed);
  const ph = (((t % period) + period) % period) / period;
  return ph < 0.5 ? ph * 4 - 1 : 3 - ph * 4;
}

/** Points for knocking off popinjay piece `k` (0-based; the last is the body), and the time bonus with it. */
export function popinjayPoints(k: number, secondsLeft: number): number {
  const P = CONTEST.popinjay;
  return k >= P.pieces - 1 ? P.body + Math.max(0, Math.floor(secondsLeft)) : P.piece;
}

/** The best a round could possibly score (to keep pars fair). */
export function bestPossible(kind: ContestKind): number {
  if (kind === 'butts') return CONTEST.butts.arrows * 10 * CONTEST.butts.mul[2];
  if (kind === 'popinjay') return (CONTEST.popinjay.pieces - 1) * CONTEST.popinjay.piece + CONTEST.popinjay.body + CONTEST.popinjay.time;
  // Running: a hit every two seconds at the centre.
  return Math.round((CONTEST.running.time / 2) * 10);
}

export interface CircuitState {
  won: string[];
  best: Record<string, number>;
  champion: boolean;
}

export const NEW_CIRCUIT: CircuitState = { won: [], best: {}, champion: false };

/** The circuit table: each stop, its rival and par, and your best and whether you beat it. */
export function standings(s: CircuitState): { stop: Stop; best: number; won: boolean }[] {
  return STOPS.map((stop) => ({ stop, best: s.best[stop.id] ?? 0, won: s.won.includes(stop.id) }));
}

/** A saved circuit, cleaned of anything malformed. */
export function parseCircuit(raw: unknown): CircuitState {
  const out: CircuitState = { won: [], best: {}, champion: false };
  if (!raw || typeof raw !== 'object') return out;
  const o = raw as Record<string, unknown>;
  const ids = STOPS.map((s) => s.id);
  if (Array.isArray(o.won)) out.won = [...new Set(o.won.filter((x): x is string => typeof x === 'string' && ids.includes(x)))];
  if (o.best && typeof o.best === 'object') {
    for (const [k, v] of Object.entries(o.best as Record<string, unknown>)) if (ids.includes(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0) out.best[k] = Math.floor(v);
  }
  out.champion = o.champion === true && out.won.includes(FINAL);
  return out;
}

/** Text the circuit shows (translated with the content). */
export const TOURNAMENT_TEXT = [
  ...STOPS.flatMap((s) => [s.title, s.rival.title, s.rival.line]),
  'Butts', 'Running target', 'Popinjay',
  'Six arrows at three boards. The middle board scores double, the far board triple.',
  'A painted board slides along the rail. Hit it as it runs; it comes back faster every time.',
  'A wooden bird on a tall pole. Each hit knocks off a piece; bring down the body for the big score and the seconds left as a bonus.',
  'Rival', 'Score to beat', 'Your best', 'Step up to the line',
  'The final opens once you have won every other stop on the circuit', 'You beat', 'Stop won!', 'The rival keeps the prize — try again',
  'You left the line — the round is void', 'Champion of the Circuit', 'arrows', 'seconds',
] as const;

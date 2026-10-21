/**
 * The weekly photo contest (G20). Each week has a theme; every picture you
 * take in photo mode is judged against it on the spot — is the subject in
 * frame and not hidden, how many, how well placed on the thirds, how big in
 * the frame, and is the light or weather right — for a score out of 1000.
 * Your best of the week goes up on the weekly photo board. Pure rules
 * shared by the game and tests.
 */

export type Subject = 'boss' | 'yaksha' | 'animal' | 'townsfolk' | 'companion' | 'city';
export type When = 'night' | 'rain' | 'snow' | 'day';

export interface PhotoTheme {
  id: string;
  name: string;
  text: string;
  subject: Subject;
  /** Count bonus for more subjects in frame (up to this many). */
  crowd: number;
  /** Subjects farther than this are too small to count. */
  range: number;
  when?: When;
}

export const THEMES: PhotoTheme[] = [
  { id: 'warden', name: 'Face of the Warden', text: 'A Warden, close and in the frame', subject: 'boss', crowd: 1, range: 40 },
  { id: 'horde', name: 'The Horde', text: 'As many Yakshas in one picture as you dare', subject: 'yaksha', crowd: 10, range: 70 },
  { id: 'wild', name: 'Wild Hearts', text: 'An animal of the land, near enough to see its eyes', subject: 'animal', crowd: 3, range: 35 },
  { id: 'market', name: 'Market Day', text: 'A street full of townsfolk', subject: 'townsfolk', crowd: 12, range: 45 },
  { id: 'lanterns', name: 'Lanterns at Night', text: 'A city by night', subject: 'city', crowd: 1, range: 140, when: 'night' },
  { id: 'rain', name: 'Ink in the Rain', text: 'Yakshas in the rain', subject: 'yaksha', crowd: 5, range: 60, when: 'rain' },
  { id: 'friends', name: 'Side by Side', text: 'Your companion, pet or fellow archer beside you', subject: 'companion', crowd: 2, range: 25 },
  { id: 'snow', name: 'First Snow', text: 'An animal in the snow', subject: 'animal', crowd: 2, range: 40, when: 'snow' },
  { id: 'golden', name: 'Golden Hour', text: 'A city in daylight, framed from afar', subject: 'city', crowd: 1, range: 220, when: 'day' },
];

/** This week's theme (the same for everyone). */
export function themeFor(week: number): PhotoTheme {
  return THEMES[((week * 7 + 3) % THEMES.length + THEMES.length) % THEMES.length];
}

/** A subject the camera can see: where it lands on screen (-1..1) and how far away it is. */
export interface Seen {
  x: number;
  y: number;
  dist: number;
}

/**
 * Score a picture out of 1000: 400 for having the subject at all, up to
 * 200 more for numbers, 200 for placing the best one near a thirds point,
 * 120 for filling the frame, and 80 for the right light or weather (a theme
 * that asks for night, rain or snow scores nothing without it).
 */
export function scorePhoto(theme: PhotoTheme, seen: Seen[], cond: { night: boolean; rain: boolean; snow: boolean }): { score: number; parts: Record<string, number> } {
  const inRange = seen.filter((s) => s.dist <= theme.range && Math.abs(s.x) <= 1 && Math.abs(s.y) <= 1);
  const ok = theme.when === undefined || (theme.when === 'night' ? cond.night : theme.when === 'rain' ? cond.rain : theme.when === 'snow' ? cond.snow : !cond.night);
  if (!inRange.length || !ok) return { score: 0, parts: { subject: 0, count: 0, thirds: 0, size: 0, light: 0 } };
  const count = Math.round(200 * Math.min(1, (inRange.length - 1) / Math.max(1, theme.crowd - 1)) * (theme.crowd > 1 ? 1 : 0)) + (theme.crowd <= 1 ? 200 : 0);
  // The thirds points sit at ±1/3 of the frame from centre.
  const thirdsDist = (s: Seen): number => Math.min(...[[-1 / 3, -1 / 3], [1 / 3, -1 / 3], [-1 / 3, 1 / 3], [1 / 3, 1 / 3]].map(([tx, ty]) => Math.hypot(s.x - tx, s.y - ty)));
  const best = inRange.reduce((a, b) => (thirdsDist(b) < thirdsDist(a) ? b : a));
  const thirds = Math.round(200 * Math.max(0, 1 - thirdsDist(best) / 0.6));
  const nearest = Math.min(...inRange.map((s) => s.dist));
  const size = Math.round(120 * Math.max(0, 1 - nearest / theme.range));
  const light = theme.when ? 80 : 40;
  const parts = { subject: 400, count, thirds, size, light };
  return { score: Math.min(1000, Object.values(parts).reduce((a, b) => a + b, 0)), parts };
}

export interface PhotoBest {
  week: number;
  score: number;
  /** A small JPEG of the picture (data URL). */
  thumb: string;
}

export function parsePhotoBest(raw: unknown, week: number): PhotoBest | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (o.week !== week || typeof o.score !== 'number' || typeof o.thumb !== 'string' || !o.thumb.startsWith('data:image/')) return null;
  return { week, score: Math.max(0, Math.min(1000, Math.floor(o.score))), thumb: o.thumb.slice(0, 200_000) };
}

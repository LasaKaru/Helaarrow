/**
 * Squad tactics (D1). Yakshas near the same target act as a squad: the two
 * holding attack tokens press in, the rest take flanking slots instead of
 * milling about in front, throwers duck behind cover and lead their shots,
 * and the badly hurt fall back to regroup. Each family fights its own way
 * (its doctrine). Pure rules, so they are testable; src/ai/EnemyManager.ts
 * moves the bodies.
 */

export type Advance = 'normal' | 'rush' | 'line' | 'pack' | 'harass' | 'ambush';

export interface Doctrine {
  id: string;
  /** How they fight, in a few words (codex, field guide). */
  style: string;
  advance: Advance;
  /** Share of the squad (beyond the attackers) sent round the sides. */
  flank: number;
  /** Flankers try for your back first. */
  behind: boolean;
  /** Fall back to regroup below this share of health (0 = never). */
  retreatAt: number;
  /** How many may attack one target at once. */
  attackers: number;
  /** Throwers hide behind cover between throws. */
  cover: boolean;
}

export const DOCTRINES: Record<string, Doctrine> = {
  // The Sanni Yakshas of Lanka: a balanced warband.
  sanni: { id: 'sanni', style: 'A warband: two press in while the others circle to your sides; stone throwers keep to cover', advance: 'normal', flank: 0.5, behind: false, retreatAt: 0.25, attackers: 2, cover: true },
  // Oni: berserkers — they never retreat and crowd in three at a time.
  oni: { id: 'oni', style: 'Berserkers: they rush, crowd in three at a time and never fall back', advance: 'rush', flank: 0.2, behind: false, retreatAt: 0, attackers: 3, cover: false },
  // Dokkaebi: tricksters who surround you and blink to your back.
  dokkaebi: { id: 'dokkaebi', style: 'Tricksters: they surround you and blink round to your back', advance: 'normal', flank: 1, behind: true, retreatAt: 0.2, attackers: 2, cover: false },
  // Ghuls: pack hunters — they ring you, then all pounce together.
  ghul: { id: 'ghul', style: 'Pack hunters: they ring you at a distance, then all pounce at once', advance: 'pack', flank: 1, behind: true, retreatAt: 0.3, attackers: 2, cover: false },
  // Naga: ambushers — spitters hide, biters strike from behind.
  naga: { id: 'naga', style: 'Ambushers: spitters stay hidden, biters slip round behind you', advance: 'ambush', flank: 0.8, behind: true, retreatAt: 0.25, attackers: 2, cover: true },
  // Bilu: a shield wall — they advance abreast behind their brutes and never flank.
  bilu: { id: 'bilu', style: 'A shield wall: they advance abreast behind their brutes, slow and steady', advance: 'line', flank: 0, behind: false, retreatAt: 0, attackers: 2, cover: true },
  // Migoi: hit and run — strike, fall back into the snow, strike again.
  migoi: { id: 'migoi', style: 'Hit and run: they strike, melt back into the snow, and strike again', advance: 'harass', flank: 0.6, behind: false, retreatAt: 0.35, attackers: 2, cover: false },
  // The newest lands' families (X5).
  jiangshi: { id: 'jiangshi', style: 'The hopping dead: they come straight on, never fall back and get up again', advance: 'rush', flank: 0.1, behind: false, retreatAt: 0, attackers: 3, cover: false },
  leshy: { id: 'leshy', style: 'Forest masters: they come at you from the trees on every side, then melt back to heal', advance: 'ambush', flank: 0.9, behind: true, retreatAt: 0.4, attackers: 2, cover: true },
  curupira: { id: 'curupira', style: 'Hit and run: a bite, a dart, and back into the green', advance: 'harass', flank: 0.7, behind: true, retreatAt: 0.3, attackers: 2, cover: true },
  kobold: { id: 'kobold', style: 'A swarm: they ring you, then all rush in at once — and burst', advance: 'pack', flank: 1, behind: true, retreatAt: 0, attackers: 3, cover: false },
  nahual: { id: 'nahual', style: 'Stalkers: they creep in low and slow, then pounce all at once from the edges', advance: 'pack', flank: 2, behind: true, retreatAt: 0, attackers: 2, cover: true },
  phipop: { id: 'phipop', style: 'Drifters: they come in loose and scattered out of the mist, and melt back into it when hurt', advance: 'harass', flank: 0.8, behind: true, retreatAt: 0.3, attackers: 2, cover: false },
  ka: { id: 'ka', style: 'A procession: they come on slow and in step like a funeral, gold masks to the front — get round behind them', advance: 'line', flank: 0.2, behind: false, retreatAt: 0, attackers: 2, cover: false },
  loupgarou: { id: 'loupgarou', style: 'A wolf pack: they circle wide, then two come in from behind while one holds your eye', advance: 'pack', flank: 2, behind: true, retreatAt: 0.2, attackers: 3, cover: false },
  strzyga: { id: 'strzyga', style: 'Night hunters: they spread out in the dark and close from every side at once', advance: 'pack', flank: 2, behind: true, retreatAt: 0, attackers: 3, cover: false },
  div: { id: 'div', style: 'Giants: slow and steady, side by side, boulders flying overhead', advance: 'line', flank: 0, behind: false, retreatAt: 0, attackers: 2, cover: false },
  // Human factions (X2).
  'f-bandits': { id: 'f-bandits', style: 'Highwaymen: they dart in, cut and fall back, and only fight while the odds are theirs', advance: 'harass', flank: 0.6, behind: true, retreatAt: 0.35, attackers: 2, cover: true },
  'f-redquill': { id: 'f-redquill', style: 'The Red Quill: shields at the front, blades round the sides, archers behind cover', advance: 'normal', flank: 0.5, behind: false, retreatAt: 0.2, attackers: 2, cover: true },
  'f-mercs': { id: 'f-mercs', style: 'Sellswords: a drilled line of shields and spears that advances abreast, crossbows behind', advance: 'line', flank: 0.2, behind: false, retreatAt: 0.25, attackers: 2, cover: true },
  'f-poachers': { id: 'f-poachers', style: 'Poachers: hunters who lie in wait and come at you from behind while their archers hide', advance: 'ambush', flank: 0.8, behind: true, retreatAt: 0.3, attackers: 2, cover: true },
  'f-guild': { id: 'f-guild', style: 'The Black Fletchers: archers who keep their distance, take cover and duel you shot for shot', advance: 'normal', flank: 0.4, behind: false, retreatAt: 0.3, attackers: 1, cover: true },
};

/** A human faction's way of fighting (X2). */
export function factionDoctrine(faction: string): Doctrine {
  return DOCTRINES[`f-${faction}`] ?? DOCTRINES.sanni;
}

export function doctrineFor(family: string | null | undefined): Doctrine {
  return (family && DOCTRINES[family]) || DOCTRINES.sanni;
}

/**
 * Slot angles (radians) around the target, measured from the squad's
 * front (the side they came from): sides first, then the back — or the
 * back first for doctrines that go for it. A shield wall stays abreast.
 */
export function flankSlots(n: number, d: Doctrine): number[] {
  const out: number[] = [];
  if (d.advance === 'line') {
    for (let i = 0; i < n; i++) out.push(((i % 2 ? -1 : 1) * Math.ceil(i / 2 + 0.5) * 0.35));
    return out;
  }
  const order = d.behind ? [Math.PI, 1.9, -1.9, 1.3, -1.3, 2.6, -2.6] : [1.4, -1.4, 2.2, -2.2, Math.PI, 0.9, -0.9];
  for (let i = 0; i < n; i++) out.push(order[i % order.length] + Math.floor(i / order.length) * 0.25);
  return out;
}

/** Wrap an angle to (-π, π]. */
export function wrap(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Give each member the free slot nearest its own bearing (greedy, nearest
 * pair first), so nobody runs across the target to reach theirs.
 * Returns, per member, the index of its slot.
 */
export function assignSlots(bearings: readonly number[], slots: readonly number[]): number[] {
  const out = new Array<number>(bearings.length).fill(-1);
  const pairs: [number, number, number][] = [];
  bearings.forEach((b, i) => slots.forEach((s, j) => pairs.push([Math.abs(wrap(b - s)), i, j])));
  pairs.sort((a, b) => a[0] - b[0]);
  const used = new Set<number>();
  for (const [, i, j] of pairs) {
    if (out[i] >= 0 || used.has(j)) continue;
    out[i] = j;
    used.add(j);
  }
  return out;
}

type V3 = { x: number; y: number; z: number };

/**
 * Where to throw so a projectile with flight time `flight(distance)`
 * meets a moving target: aim ahead along its velocity, refined a few
 * times (the flight time changes with the distance to the lead point).
 */
export function leadAim(from: V3, target: V3, vel: V3, flight: (dist: number) => number, skill = 1): V3 {
  let aim = { x: target.x, y: target.y, z: target.z };
  for (let i = 0; i < 3; i++) {
    const t = flight(Math.hypot(aim.x - from.x, aim.y - from.y, aim.z - from.z)) * skill;
    aim = { x: target.x + vel.x * t, y: target.y + Math.max(0, vel.y) * t * 0.3, z: target.z + vel.z * t };
  }
  return aim;
}

/** Whether a Yaksha should fall back to regroup (only once, and never the big ones). */
export function shouldRetreat(hp01: number, d: Doctrine, heavy: boolean, already: boolean): boolean {
  return !heavy && !already && d.retreatAt > 0 && hp01 > 0 && hp01 < d.retreatAt;
}

/** Health a Yaksha binds back while it regroups (share of max). */
export const REGROUP_HEAL = 0.25;
/** Seconds spent falling back before it returns. */
export const RETREAT_TIME = 4.5;

/**
 * How good a hiding place is for a thrower: hidden from the target, at
 * throwing range (14–26 m), and not too far to run to.
 */
export function coverScore(distToTarget: number, hidden: boolean, travel: number): number {
  const band = distToTarget < 12 ? -2 : distToTarget > 28 ? -1.5 : 1 - Math.abs(distToTarget - 20) / 10;
  return (hidden ? 3 : 0) + band - travel * 0.08;
}

/** A pack pounces once this many of its members are in their ring slots. */
export const PACK_READY = 3;

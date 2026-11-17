/**
 * Field battles (W5). In every land but the Margin, the land's warlord keeps a
 * host in the field, and a war standard stands at the near end of a wide open
 * field where they will meet you. Raise it and you are the commander: your
 * army musters behind you in two ranks (spears in front, bows behind), and
 * across the field the warlord's host forms up in theirs (shields and blades
 * in front, archers, crossbows and guns behind, a drummer, a brute or two,
 * and in a big host a cannon), with the warlord at the back.
 *
 * Your orders are the siege's: hold the line or charge (tap), and a volley
 * wherever you aim (hold). The enemy commander gives his own: his shooters
 * loose first, then his line advances, and when the battle turns against him
 * he wades in himself. Each army has a morale: it falls as its people fall
 * and its commander is hurt. Break theirs — or bring their commander down —
 * and the host routs; if yours breaks, or you fall, the day is theirs.
 *
 * Pure rules shared by the game and tests.
 */
import { CITIES, ZoneId, terrainHeight, VILLAGES } from './terrain';
import { ZONES } from './zones';
import { FACTIONS, ROLE_DEFS, type FactionId, type HumanRole } from './factions';
import { WARLORDS, type WarlordDef } from './forts';
import { MILITIA, militiaCount } from './militia';
import { EnemyKind } from './rules';

export const BATTLE = {
  /** The two lines start this far apart (m), and the field must be this wide and clear beyond them. */
  apart: 64,
  width: 34,
  margin: 14,
  /** Ground no steeper than this rise across the field (m). */
  slope: 7,
  /** Raise the standard within this of it (m). */
  standard: 4,
  /** Seconds to form up before the first order. */
  deploy: 8,
  /** Your army: a core of this many, and the land's volunteers on top (as at a siege), at most `maxArmy`. */
  army: 8,
  maxArmy: 16,
  /** Their host: this many, and one more for each `perLevel` hero levels, at most `maxHost`. */
  host: 12,
  perLevel: 6,
  maxHost: 18,
  /** The enemy commander: a captain this many times over, with a warlord's guard of nerve. */
  commanderHp: 6,
  /** The enemy commander's orders (s after the deploy): his shooters loose, then the line advances. */
  volleyAt: 1,
  advanceAt: 8,
  /** He joins the fight himself once his morale falls below this, or this long after the advance. */
  joinMorale: 55,
  joinAfter: 30,
  /** An army breaks at or below this morale. */
  breakFoe: 25,
  breakYou: 20,
  /** How much of morale is the commander's health (the rest is how many still stand). */
  commanderShare: 0.3,
  /** A routed host runs for this long before it is gone; a lost field clears after this long. */
  routFor: 6,
  clearAfter: 5,
  /** The battle is given up if you go this far from the field's middle (m). */
  leave: 130,
  /** Before you can raise the standard again after a defeat (s). */
  retry: 60,
  /** What a victory pays: a purse, and more for a bigger host; and the land's goodwill. */
  reward: { coins: 300, perFoe: 25, reputation: 6, xp: 600 },
} as const;

export type BattlePhase = 'idle' | 'deploy' | 'fight' | 'won' | 'lost';
export type EnemyOrder = 'form' | 'volley' | 'advance' | 'all-in';

export interface FieldSpot {
  /** The middle of the field. */
  x: number;
  z: number;
  /** From your line toward theirs. */
  yaw: number;
}

/** A point `along` the field (toward the enemy) and `across` it from the middle. */
export function fieldPoint(f: FieldSpot, along: number, across: number): { x: number; z: number } {
  return { x: f.x + Math.sin(f.yaw) * along + Math.cos(f.yaw) * across, z: f.z + Math.cos(f.yaw) * along - Math.sin(f.yaw) * across };
}

/** Where your standard stands (a little behind your line) and theirs. */
export function standards(f: FieldSpot): { yours: { x: number; z: number }; theirs: { x: number; z: number } } {
  return { yours: fieldPoint(f, -BATTLE.apart / 2 - 6, 0), theirs: fieldPoint(f, BATTLE.apart / 2 + 8, 0) };
}

/**
 * The battlefield of a land: open ground the size of the field plus its margins, off the city, the villages,
 * the banner sites, the spawn and the Warden's arena, and not too steep. Searched in rings round the land's city
 * (the warlord marches on the town); `blocked` adds the game's own obstacles (walls, trees, water).
 */
export function battleSpot(zone: ZoneId, blocked: (x: number, z: number) => boolean = () => false): FieldSpot | null {
  if (!WARLORDS[zone]) return null;
  const city = CITIES[zone], def = ZONES[zone];
  const L = BATTLE.apart / 2 + BATTLE.margin, Wd = BATTLE.width / 2;
  const clear = (x: number, z: number): boolean => {
    if (Math.abs(x) > 400 || Math.abs(z) > 400) return false;
    if (Math.hypot(x - city.x, z - city.z) < city.r + 10) return false;
    if (Math.hypot(x - def.spawn[0], z - def.spawn[1]) < 25 || Math.hypot(x - def.boss[0], z - def.boss[1]) < 60) return false;
    if (def.sites.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 30)) return false;
    if (VILLAGES[zone].some((v) => Math.hypot(x - v.x, z - v.z) < v.r + 8)) return false;
    return !blocked(x, z);
  };
  const tryAt = (x: number, z: number, yaw: number): boolean => {
    const f = { x, z, yaw };
    let lo = Infinity, hi = -Infinity;
    for (let a = -L; a <= L; a += 8) {
      for (const c of [-Wd, 0, Wd]) {
        const p = fieldPoint(f, a, c);
        if (!clear(p.x, p.z)) return false;
        const h = terrainHeight(p.x, p.z);
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
        if (hi - lo > BATTLE.slope) return false;
      }
    }
    return true;
  };
  for (const ring of [40, 60, 85, 115, 150]) {
    for (let k = 0; k < 24; k++) {
      // Start on the side facing the middle of the land and swing round both ways.
      const toMid = Math.atan2(-city.x, -city.z);
      const a = toMid + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 12);
      const x = city.x + Math.sin(a) * (city.r + ring), z = city.z + Math.cos(a) * (city.r + ring);
      // Your line nearer the town, the enemy marching in from the far side; or across, if that is what fits.
      for (const yaw of [a, a + Math.PI / 2, a - Math.PI / 2]) if (tryAt(x, z, yaw)) return { x, z, yaw };
    }
  }
  return null;
}

/** How many march with you: the core, and the land's volunteers once it counts you a Friend. */
export function armySize(points: number): number {
  return Math.min(BATTLE.maxArmy, BATTLE.army + militiaCount(points));
}

/** How big the warlord's host is against a hero of this level. */
export function hostSize(level: number): number {
  return Math.min(BATTLE.maxHost, BATTLE.host + Math.floor(Math.max(0, level - 1) / BATTLE.perLevel));
}

/** Roles that fight at range (they form the rear rank). */
export const RANGED_ROLES: ReadonlySet<HumanRole> = new Set<HumanRole>(['archer', 'crossbow', 'gunner', 'grenadier', 'cannoneer']);

/**
 * The warlord's host: a deterministic draw from the faction's own mix, with the backbone a battle needs —
 * at least a third of it shooting, a drummer, a brute in a host of ten or more, a cannon in one of fourteen or more.
 * Never a captain (the warlord is the only officer) and never a hound or a rider (they don't hold a line).
 */
export function enemyHost(faction: FactionId, n: number, seed: number): HumanRole[] {
  const mix = Object.entries(FACTIONS[faction].roles).filter(([r]) => r !== 'captain' && r !== 'hound' && r !== 'rider') as [HumanRole, number][];
  const out: HumanRole[] = [];
  out.push('drummer');
  if (n >= 10) out.push('brute');
  if (n >= 14) out.push('cannoneer');
  let s = (seed >>> 0) || 1;
  const rnd = (): number => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const total = mix.reduce((a, [, w]) => a + w, 0);
  const pick = (only?: (r: HumanRole) => boolean): HumanRole => {
    const pool = only ? mix.filter(([r]) => only(r)) : mix;
    const sum = only ? pool.reduce((a, [, w]) => a + w, 0) : total;
    let x = rnd() * sum;
    for (const [r, w] of pool) if ((x -= w) <= 0) return r;
    return pool[pool.length - 1][0];
  };
  const wantRanged = Math.ceil(n / 3);
  const hasRanged = mix.some(([r]) => RANGED_ROLES.has(r));
  while (out.length < n) {
    const ranged = out.filter((r) => RANGED_ROLES.has(r)).length;
    out.push(hasRanged && ranged < wantRanged ? pick((r) => RANGED_ROLES.has(r)) : pick());
  }
  return out.slice(0, n);
}

/** The engine kind each role is spawned as (ranged roles throw, brutes and captains are big). */
export function roleKind(role: HumanRole): EnemyKind {
  return ROLE_DEFS[role].kind;
}

export interface LinePlace {
  x: number;
  z: number;
  yaw: number;
}

/**
 * Your army in two ranks across the field, facing the enemy: the spears in front, the bows behind. Places come
 * back in muster order, where every third volunteer carries a bow (as the militia always has).
 */
export function yourLine(f: FieldSpot, n: number): LinePlace[] {
  const spears: number[] = [], bows: number[] = [];
  for (let i = 0; i < n; i++) (i % MILITIA.archerEvery === MILITIA.archerEvery - 1 ? bows : spears).push(i);
  const out: LinePlace[] = new Array(n);
  const rank = (ids: number[], along: number): void => {
    const gap = Math.min(2.6, (BATTLE.width - 6) / Math.max(1, ids.length));
    ids.forEach((id, k) => {
      const p = fieldPoint(f, along, (k - (ids.length - 1) / 2) * gap);
      out[id] = { x: p.x, z: p.z, yaw: f.yaw };
    });
  };
  rank(spears, -BATTLE.apart / 2);
  rank(bows, -BATTLE.apart / 2 - 3.2);
  return out;
}

/** The host in its two ranks facing you (the shooters behind), and the commander behind the middle. */
export function theirLine(f: FieldSpot, roles: HumanRole[]): { places: LinePlace[]; commander: LinePlace } {
  const back = f.yaw + Math.PI;
  const melee: number[] = [], ranged: number[] = [];
  roles.forEach((r, i) => (RANGED_ROLES.has(r) ? ranged : melee).push(i));
  const out: LinePlace[] = new Array(roles.length);
  const rank = (ids: number[], along: number): void => {
    const gap = Math.min(2.8, (BATTLE.width - 4) / Math.max(1, ids.length));
    ids.forEach((id, k) => {
      const p = fieldPoint(f, along, (k - (ids.length - 1) / 2) * gap);
      out[id] = { x: p.x, z: p.z, yaw: back };
    });
  };
  rank(melee, BATTLE.apart / 2);
  rank(ranged, BATTLE.apart / 2 + 3.6);
  const c = fieldPoint(f, BATTLE.apart / 2 + 7, 0);
  return { places: out, commander: { x: c.x, z: c.z, yaw: back } };
}

/** An army's morale, 0–100: how many of it still stand, and how its commander fares. */
export function morale(standing: number, total: number, commanderHp01: number): number {
  if (total <= 0) return 0;
  const share = Math.max(0, Math.min(1, standing / total));
  const cmd = Math.max(0, Math.min(1, commanderHp01));
  return Math.round(100 * ((1 - BATTLE.commanderShare) * share + BATTLE.commanderShare * cmd));
}

/** The enemy commander's order `t` seconds after the standard was raised, given his army's morale. */
export function enemyOrder(t: number, foeMorale: number): EnemyOrder {
  if (t < BATTLE.deploy) return 'form';
  const since = t - BATTLE.deploy;
  if (foeMorale < BATTLE.joinMorale || since >= BATTLE.advanceAt + BATTLE.joinAfter) return 'all-in';
  if (since >= BATTLE.advanceAt) return 'advance';
  return since >= BATTLE.volleyAt ? 'volley' : 'form';
}

/** How the day stands: won when their commander falls or their morale breaks; lost when yours breaks or you fall. */
export function battleOutcome(s: { commanderDown: boolean; foeMorale: number; yourMorale: number; youDown: boolean; left: boolean }): 'won' | 'lost' | null {
  if (s.youDown || s.left) return 'lost';
  if (s.commanderDown || s.foeMorale <= BATTLE.breakFoe) return 'won';
  if (s.yourMorale <= BATTLE.breakYou) return 'lost';
  return null;
}

/** The purse for beating a host of this size. */
export function battlePurse(host: number): number {
  return BATTLE.reward.coins + BATTLE.reward.perFoe * host;
}

/** The land's warlord, who leads the host. */
export function battleWarlord(zone: ZoneId): WarlordDef | null {
  return WARLORDS[zone] ?? null;
}

/** Fields won, by land (saved). */
export function parseBattles(raw: unknown): ZoneId[] {
  if (!Array.isArray(raw)) return [];
  const out: ZoneId[] = [];
  for (const v of raw) if (typeof v === 'number' && Number.isInteger(v) && v in ZoneId && WARLORDS[v as ZoneId] && !out.includes(v as ZoneId)) out.push(v as ZoneId);
  return out;
}

/** Text the battles show (translated with the content). */
export const BATTLE_TEXT = [
  'Raise the standard — call your army to battle', 'Battle', 'Your army', 'The battle is lost', 'The field is won',
  'His host routs!', 'Your line breaks', 'They loose!', 'They advance!', 'He rides in himself!', 'Form up — they are watching you',
  'You left the field', 'The army is not ready to march again yet', 'Field orders: hold / charge (tap) · volley where you aim (hold)',
  'A host in the field', 'Field won', 'Morale',
] as const;

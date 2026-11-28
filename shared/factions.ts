import { EnemyKind } from './rules';
import { CITIES, ROADS, VILLAGES, ZoneId, terrainHeight, type CityStyle } from './terrain';
import { ZONES } from './zones';
import { campsFor } from './outposts';
import { civilianLook, rng } from './civilians';
import type { PlayerLook, WornModel } from './protocol';
import type { WeaponId } from './weapons';

/**
 * Human enemies (Phase 10, X1): the people who prey on Hela while the Yakshas
 * spill out of the page. Five factions, each with its own dress, weapons and
 * home lands, built from nine fighter roles. Warbands camp beside the roads
 * between the villages; a co-op client rebuilds the same body from a small
 * code (faction and role) and the enemy's id. Pure data so it can be tested.
 */

export type FactionId = 'bandits' | 'redquill' | 'mercs' | 'poachers' | 'guild';
export type HumanRole = 'blade' | 'archer' | 'shield' | 'spear' | 'rider' | 'crossbow' | 'scout' | 'fire' | 'captain' | 'hound' | 'gunner'
  | 'grenadier' | 'drummer' | 'brute' | 'cannoneer';

export const FACTION_IDS: readonly FactionId[] = ['bandits', 'redquill', 'mercs', 'poachers', 'guild'];
// New roles go on the end: the network code is the index.
export const HUMAN_ROLES: readonly HumanRole[] = ['blade', 'archer', 'shield', 'spear', 'rider', 'crossbow', 'scout', 'fire', 'captain', 'hound', 'gunner',
  'grenadier', 'drummer', 'brute', 'cannoneer'];

export interface RoleDef {
  name: string;
  /** Which Yaksha brain and body it borrows (melee, heavy, ranged). */
  kind: EnemyKind;
  weapon: WeaponId | null;
  /** Health against the borrowed kind's. */
  hp: number;
  /** Move speed against the borrowed kind's. */
  speed: number;
  /** Ranged roles: damage of each shot (arrows and bolts fly flat, pots arc). */
  shot?: number;
  height: number;
  build: number;
}

export const ROLE_DEFS: Record<HumanRole, RoleDef> = {
  blade: { name: 'Swordsman', kind: EnemyKind.Grunt, weapon: 'kastane', hp: 0.9, speed: 1, height: 1, build: 1 },
  archer: { name: 'Archer', kind: EnemyKind.Thrower, weapon: 'bow', hp: 0.8, speed: 1.05, shot: 13, height: 1, build: 0.95 },
  shield: { name: 'Shield-bearer', kind: EnemyKind.Grunt, weapon: 'gada', hp: 1.3, speed: 0.85, height: 1.04, build: 1.15 },
  spear: { name: 'Spearman', kind: EnemyKind.Grunt, weapon: 'vel', hp: 1, speed: 0.95, height: 1.05, build: 1 },
  rider: { name: 'Rider', kind: EnemyKind.Grunt, weapon: 'woldo', hp: 1.1, speed: 1.45, height: 1, build: 1.05 },
  crossbow: { name: 'Crossbowman', kind: EnemyKind.Thrower, weapon: 'bow', hp: 1, speed: 0.85, shot: 22, height: 1, build: 1.1 },
  scout: { name: 'Scout', kind: EnemyKind.Grunt, weapon: 'kastane', hp: 0.65, speed: 1.3, height: 0.97, build: 0.9 },
  fire: { name: 'Fire-thrower', kind: EnemyKind.Thrower, weapon: null, hp: 0.85, speed: 1, shot: 16, height: 1, build: 1 },
  captain: { name: 'Captain', kind: EnemyKind.Brute, weapon: 'katana', hp: 0.75, speed: 1.05, height: 1.08, build: 1.15 },
  // A scout's tracking dog (X2): quick, fragile, bites low.
  hound: { name: 'Hound', kind: EnemyKind.Grunt, weapon: null, hp: 0.4, speed: 1.6, height: 1, build: 1 },
  // A musketeer (V6): a long gun held like a drawn bow. One heavy, fast ball, then a long reload.
  gunner: { name: 'Musketeer', kind: EnemyKind.Thrower, weapon: 'bow', hp: 0.9, speed: 0.85, shot: 30, height: 1.02, build: 1.1 },
  // W4. A grenadier lobs fused powder bombs that burst where they land.
  grenadier: { name: 'Grenadier', kind: EnemyKind.Thrower, weapon: null, hp: 0.95, speed: 0.95, height: 1.02, build: 1.15 },
  // A war-drummer keeps to the back and beats the band on: faster, and harder-hitting, while the drum sounds.
  drummer: { name: 'War-drummer', kind: EnemyKind.Thrower, weapon: null, hp: 0.8, speed: 0.95, height: 1, build: 1.05 },
  // An armoured brute: huge, slow, plated, with a tower shield and a heavy mace.
  brute: { name: 'Armoured Brute', kind: EnemyKind.Brute, weapon: 'gada', hp: 2.4, speed: 0.72, height: 1.22, build: 1.45 },
  // A cannoneer stays at his gun and lobs cannonballs from long range.
  cannoneer: { name: 'Cannoneer', kind: EnemyKind.Thrower, weapon: null, hp: 1, speed: 0, height: 1, build: 1.1 },
};

/**
 * How each role fights (X2). Shields and pavises turn arrows from the front;
 * spears brace against a charge; riders strike in passing and come down
 * from the saddle when badly hurt; crossbows reload slowly behind a pavise;
 * archers sidestep when you draw on them; scouts see further and bring a
 * hound; fire-throwers lob pots that burn the ground; captains steady
 * everyone near them.
 */
export const ROLE_TUNING = {
  shield: { front: 0.2, hp: 140, cos: 0.35 },
  spear: { reach: 1.3, closing: 4.5, windup: 0.18, damage: 1.6 },
  rider: { dismountAt: 0.5, footSpeed: 0.9, passAway: 1.6, saddle: 1.68 },
  crossbow: { reload: 2.6, pavise: 0.15, paviseHp: 120 },
  archer: { reload: 1.1, dodgeEvery: 3.2, dodge: 3.4, dodgeRange: 34 },
  scout: { detect: 1.6 },
  fire: { radius: 2.2, burn: 4, dps: 14, reload: 3.4 },
  captain: { rally: 14, guard: 0.85, callEvery: 7 },
  hound: { reach: 1.4 },
  /** Seconds to reload, and how fast the ball flies against an arrow's 42 m/s. */
  gunner: { reload: 3.8, speed: 78 },
  /** W4. A powder bomb: seconds between throws, blast radius (m) and damage at its heart. */
  grenadier: { reload: 4.4, radius: 3.4, damage: 34 },
  /** The drum: a beat every few seconds lifts everyone of the band within `radius` for `lasts` seconds. */
  drummer: { every: 4.5, radius: 16, lasts: 6, speed: 1.22, damage: 1.3 },
  /** Plate turns a share of every body shot; the tower shield is far tougher than a shield-bearer's. */
  brute: { armour: 0.6, shieldHp: 300, hits: 1.7 },
  /** The cannon: reload, reach (m), shell flight time, blast radius and damage. */
  cannon: { reload: 7.5, range: 80, flight: [1.4, 3.4] as const, radius: 4.4, damage: 46 },
} as const;

/**
 * Whether a blow arriving along `dir` (the way the arrow flies) meets the
 * front of someone facing `yaw` — what a shield or a pavise covers.
 */
export function fromFront(yaw: number, dir: { x: number; z: number }, cosMin: number = ROLE_TUNING.shield.cos): boolean {
  const len = Math.hypot(dir.x, dir.z);
  if (len < 1e-6) return false;
  // The arrow flies toward the face: against the facing direction.
  const c = -(Math.sin(yaw) * dir.x + Math.cos(yaw) * dir.z) / len;
  return c > cosMin;
}

export interface FactionDef {
  id: FactionId;
  name: string;
  /** One line for the codex and the map. */
  lore: string;
  /** How often each role turns up in a warband (relative). */
  roles: Partial<Record<HumanRole, number>>;
  /** Warband size before co-op scaling. */
  size: [number, number];
  /** Lands it works in ('all' for everywhere but the Margin). */
  zones: ZoneId[] | 'all';
  /** Likelihood a roadside camp in one of its lands is theirs. */
  weight: number;
  reward: { xp: number; shards: number };
}

const ALL_REAL = 'all' as const;

export const FACTIONS: Record<FactionId, FactionDef> = {
  bandits: {
    id: 'bandits', name: 'Highwaymen',
    lore: 'Hungry men and women who took to the roads when the Yakshas emptied the fields: they rob caravans, hold travellers for ransom and run when the fight turns.',
    roles: { blade: 4, archer: 2, spear: 2, scout: 2, fire: 1, gunner: 1, grenadier: 1, captain: 1 },
    size: [3, 5], zones: ALL_REAL, weight: 4, reward: { xp: 60, shards: 40 },
  },
  redquill: {
    id: 'redquill', name: 'The Red Quill',
    lore: 'The cult that wants the story rewritten in red. Its army now marches beyond the cities: masked blades, slingers of the corrupted Watch, zealots with maces and their officers.',
    roles: { blade: 3, shield: 2, archer: 2, crossbow: 1, gunner: 1, grenadier: 1, drummer: 1, brute: 1, fire: 1, captain: 1 },
    size: [4, 6], zones: ALL_REAL, weight: 2, reward: { xp: 90, shards: 60 },
  },
  mercs: {
    id: 'mercs', name: 'Sellswords',
    lore: 'Each Warden pays a company of hired soldiers in stolen colour. Every land has its own: drilled, armoured and loyal only to the purse.',
    roles: { shield: 3, spear: 3, crossbow: 2, gunner: 2, archer: 1, rider: 2, drummer: 1, brute: 1, cannoneer: 1, captain: 1 },
    size: [4, 6], zones: ALL_REAL, weight: 3, reward: { xp: 110, shards: 75 },
  },
  poachers: {
    id: 'poachers', name: 'Poachers',
    lore: 'Trappers who sell tusks, pelts and feathers, and worse: the cages in their camps sometimes hold people. Free the captives and the land remembers.',
    roles: { archer: 3, scout: 3, blade: 2, fire: 1, captain: 1 },
    size: [3, 5], zones: [ZoneId.Lanka, ZoneId.Angkor, ZoneId.Yala, ZoneId.Amazon, ZoneId.Rus, ZoneId.Himalaya, ZoneId.Kandy], weight: 3, reward: { xp: 80, shards: 55 },
  },
  guild: {
    id: 'guild', name: 'The Black Fletchers',
    lore: 'A guild of archers for hire who mean to prove the Crow is no better than they are. They shoot back, they take cover and their masters wear gold fletching.',
    roles: { archer: 5, crossbow: 2, scout: 2, captain: 1 },
    size: [3, 4], zones: ALL_REAL, weight: 1, reward: { xp: 140, shards: 90 },
  },
};

/** The hired company in each land (X1): its name and colours. */
export const MERC_COMPANIES: Record<ZoneId, { name: string; colours: [string, string] }> = {
  [ZoneId.Meadows]: { name: 'The Grey Company', colours: ['#5a5a62', '#2a2a32'] },
  [ZoneId.Lanka]: { name: 'The Hill Spears', colours: ['#7a2a1e', '#e8d8b0'] },
  [ZoneId.Wonders]: { name: 'The Company of Many Flags', colours: ['#2a4a8a', '#d8b03a'] },
  [ZoneId.Highlands]: { name: 'The Black Watch of the Glens', colours: ['#1e3a2a', '#2a2a4a'] },
  [ZoneId.Yamato]: { name: 'The Ronin of the Broken Fan', colours: ['#2a2a3a', '#a8321e'] },
  [ZoneId.Joseon]: { name: 'The Tiger Hunters', colours: ['#3a2a1a', '#d8a83a'] },
  [ZoneId.Anuradhapura]: { name: 'The Tank Guards', colours: ['#e8e0d0', '#a8222a'] },
  [ZoneId.SilkRoad]: { name: 'The Caravan Swords', colours: ['#c8a46a', '#1e4a6a'] },
  [ZoneId.Angkor]: { name: 'The Lotus Spears', colours: ['#6a2a5a', '#d8b03a'] },
  [ZoneId.Himalaya]: { name: 'The Snow Leopards', colours: ['#e8e8e8', '#5a3a2a'] },
  [ZoneId.Margin]: { name: 'The Unwritten', colours: ['#888888', '#222222'] },
  [ZoneId.Bagan]: { name: 'The Gilded Fifty', colours: ['#c8902a', '#4a1a1a'] },
  [ZoneId.Lankapura]: { name: 'The Ten-Headed Guard', colours: ['#3a0a1a', '#d8b03a'] },
  [ZoneId.Kandy]: { name: 'The Kandyan Lances', colours: ['#f4f0e6', '#c8281e'] },
  [ZoneId.Yala]: { name: 'The Salt Company', colours: ['#d8c8a0', '#2a5a7a'] },
  [ZoneId.China]: { name: 'The Iron Crossbow Corps', colours: ['#2a2a2a', '#b8281e'] },
  [ZoneId.Rus]: { name: 'The Druzhina of the Black Boyar', colours: ['#3a2a1e', '#8a1a1a'] },
  [ZoneId.Amazon]: { name: 'The River Pirates of the Black Fork', colours: ['#2a3a2a', '#c8a03a'] },
  [ZoneId.Rhine]: { name: 'The Landsknechts of the Red Banner', colours: ['#c8281e', '#f2e6c8'] },
  [ZoneId.Anatolia]: { name: 'The Raiders of the Steppe', colours: ['#2a4a8a', '#e8d8b0'] },
  [ZoneId.Poland]: { name: 'The Black Cross Brethren', colours: ['#f2ede0', '#1a1a1a'] },
  [ZoneId.France]: { name: 'The Free Company of the Black Hound', colours: ['#1a1a2a', '#c8a03a'] },
  [ZoneId.Mexico]: { name: 'The Obsidian Company', colours: ['#1a1a1a', '#2aa8a0'] },
  [ZoneId.Ayutthaya]: { name: 'The Red Sail Junks', colours: ['#a8201e', '#e8c02a'] },
  [ZoneId.Nile]: { name: 'The Medjay Deserters', colours: ['#3a2a1e', '#e8c02a'] },
};

/** Text the camps show around those names (translated with the content). */
export const FACTION_TEXT = [
  'The road is clear for now',
  // Prisoners and cloaks (X3).
  'Question the prisoner', 'They hand over their purse', 'A camp is marked on your map',
  'You wear their cloak: their kind will not notice you from afar', 'Your borrowed cloak is no use now',
  'A fighter yields, question them before they run',
] as const;

/** A faction's name as it is known in a land (sellswords go by their company). */
export function factionName(f: FactionId, zone: ZoneId): string {
  return f === 'mercs' ? MERC_COMPANIES[zone].name : FACTIONS[f].name;
}

/** Whether a faction works in a land. The Margin (the sketch) has no people to hire. */
export function inZone(f: FactionId, zone: ZoneId): boolean {
  if (zone === ZoneId.Margin) return false;
  const z = FACTIONS[f].zones;
  return z === 'all' || z.includes(zone);
}

// --- Bodies -----------------------------------------------------------------------------------

const CITY_STYLE = (zone: ZoneId): CityStyle => CITIES[zone].style;

/** What a member of a faction wears in a land: local clothes for outlaws, uniforms for armies. */
/** The masked warrior (reference art: the oni on the temple stair). */
const ONI_WARRIOR: Partial<PlayerLook> = {
  headgear: 'oni', outfit: 'samurai', hairStyle: 'long', hair: '#141218', top: '#2a2630', skirt: '#221e28', legs: '#18161c', capeStyle: 'none', face: undefined,
};

export function humanLook(f: FactionId, role: HumanRole, zone: ZoneId, seed: number): PlayerLook {
  const look = dressHuman(f, role, zone, seed);
  // Rigged models: the oni-masked samurai (the cult's and Yamato's captains, and their swordsmen); the
  // black ronin who leads the Black Fletchers and scouts for them; the old warrior who leads every other
  // band; and the Sellswords' armoured swordsmen and spearmen.
  const model: WornModel | undefined =
    look.headgear === 'oni' || (role === 'blade' && (f === 'redquill' || zone === ZoneId.Yamato)) ? 'samurai'
      : f === 'guild' && (role === 'captain' || role === 'scout') ? 'ronin'
        : role === 'captain' ? 'elder'
        : f === 'mercs' && (role === 'blade' || role === 'spear') ? 'guard'
          : undefined;
  return model ? { ...look, model } : look;
}

function dressHuman(f: FactionId, role: HumanRole, zone: ZoneId, seed: number): PlayerLook {
  const r = rng(seed * 2654435761 + FACTION_IDS.indexOf(f) * 977 + HUMAN_ROLES.indexOf(role) * 131);
  const base = civilianLook(CITY_STYLE(zone), Math.floor(seed * 13 + 7)).look;
  const rd = ROLE_DEFS[role];
  const pick = <T>(a: readonly T[]): T => a[Math.floor(r() * a.length) % a.length];
  // Fighters are adults; give the body the role's height and build.
  const body = { height: rd.height * (0.97 + r() * 0.06), build: rd.build * (0.95 + r() * 0.1) };
  const look: PlayerLook = { ...base, ...body, inkReactive: false, pet: undefined, petOutfit: undefined, outfit: base.outfit === 'skirt' ? 'pants' : base.outfit };
  switch (f) {
    case 'bandits':
      // Local clothes gone ragged, a scarf over the face, earth-coloured cloaks.
      return { ...look, cape: pick(['#4a3a2a', '#3a3a2a', '#5a4a3a', '#2a2a22']), capeStyle: role === 'captain' ? 'long' : pick(['scarf', 'short', 'scarf']), headgear: role === 'captain' ? 'hat' : pick(['hood', 'mask', 'none', 'hood']), legs: pick(['#3a3026', '#2a2a2a', '#4a3a2a']) };
    case 'redquill':
      // Their captains are the masked warriors of the cult: an oni mask, long black hair, a dark robe and lacquered armour.
      if (role === 'captain') return { ...look, ...ONI_WARRIOR, cape: '#e0102f' };
      return { ...look, top: pick(['#5a0a10', '#3a0a0a']), skirt: '#1a0505', legs: '#111111', cape: '#8a0a14', capeStyle: 'scarf', headgear: role === 'archer' || role === 'crossbow' ? 'hood' : 'mask', outfit: 'robe' };
    case 'mercs': {
      const [a, b] = MERC_COMPANIES[zone].colours;
      // The Ronin of the Broken Fan follow a masked captain.
      if (role === 'captain' && zone === ZoneId.Yamato) return { ...look, ...ONI_WARRIOR, cape: b };
      return { ...look, top: a, skirt: b, legs: '#2a2a2a', cape: role === 'captain' ? b : a, capeStyle: role === 'captain' ? 'long' : 'short', headgear: role === 'scout' ? 'hood' : 'hat', outfit: 'pants' };
    }
    case 'poachers':
      return { ...look, top: pick(['#3a4a2a', '#4a3a22', '#5a5a3a']), skirt: pick(['#2a2a1a', '#3a3022']), legs: '#2a2418', cape: pick(['#4a5a2a', '#3a2a1a']), capeStyle: pick(['scarf', 'short']), headgear: pick(['hat', 'hood', 'none']), outfit: 'pants' };
    case 'guild':
      return { ...look, top: '#141414', skirt: '#1e1e1e', legs: '#111111', cape: role === 'captain' ? '#d8b03a' : '#2a2a2a', capeStyle: role === 'captain' ? 'long' : 'short', headgear: 'hood', outfit: 'pants', bow: '#d8b03a' };
  }
}

/** The weapon it carries (fire-throwers keep their hands free for the pots). */
export function roleWeapon(role: HumanRole): WeaponId | null {
  return ROLE_DEFS[role].weapon;
}

/** A small code for the network: 0 is "not a faction human". */
export function packHuman(f: FactionId, role: HumanRole): number {
  return 1 + FACTION_IDS.indexOf(f) * 16 + HUMAN_ROLES.indexOf(role);
}

export function unpackHuman(code: number): { faction: FactionId; role: HumanRole } | null {
  if (!Number.isInteger(code) || code < 1) return null;
  const f = FACTION_IDS[Math.floor((code - 1) / 16)];
  const role = HUMAN_ROLES[(code - 1) % 16];
  return f && role ? { faction: f, role } : null;
}

// --- Warbands ---------------------------------------------------------------------------------

/** Roadside camps per land, how near a player brings a band out, and when it comes back. */
export const WARBAND = {
  perZone: 5,
  /** Along the road, at least this far from the city edge, a village, the start, a banner site, a camp or the Warden. */
  clearCity: 45, clearVillage: 40, clearSpawn: 80, clearSite: 40, clearBoss: 70, clearCamp: 45,
  /** Two camps at least this far apart. */
  apart: 110,
  /** Spawned when a player comes this close; put away when every player is this far and none is hunting. */
  near: 120, far: 190,
  /** Seconds before a scattered band camps on the road again. */
  respawn: 600,
  /** Extra members per extra player (co-op). */
  perPlayer: 1,
} as const;

export interface WarbandSpot {
  id: string;
  x: number;
  z: number;
  /** Direction of the road here (for the patrol). */
  yaw: number;
  faction: FactionId;
}

/** Road points of a land with the clearances camps and forts need (shared by both). */
function roadCandidates(zone: ZoneId, cityClear: number, villageClear: number, spawnClear: number, siteClear: number, bossClear: number, campClear: number): { x: number; z: number; yaw: number }[] {
  const city = CITIES[zone];
  const zd = ZONES[zone];
  const villages = VILLAGES[zone] ?? [];
  const camps = campsFor(zone);
  const out: { x: number; z: number; yaw: number }[] = [];
  for (const road of ROADS[zone] ?? []) {
    for (let i = 0; i + 1 < road.length; i++) {
      const [ax, az] = road[i], [bx, bz] = road[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      for (let t = 0; t < len; t += 30) {
        const x = ax + ((bx - ax) * t) / len, z = az + ((bz - az) * t) / len;
        if (Math.hypot(x - city.x, z - city.z) < city.r + cityClear) continue;
        if (villages.some((v) => Math.hypot(x - v.x, z - v.z) < v.r + villageClear)) continue;
        if (Math.hypot(x - zd.spawn[0], z - zd.spawn[1]) < spawnClear) continue;
        if (zd.sites.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < siteClear)) continue;
        if (Math.hypot(x - zd.boss[0], z - zd.boss[1]) < bossClear) continue;
        if (camps.some((c) => Math.hypot(x - c.x, z - c.z) < campClear)) continue;
        if (Math.hypot(x, z) > 380) continue;
        out.push({ x, z, yaw: Math.atan2(bx - ax, bz - az) });
      }
    }
  }
  return out;
}

/** Forts (X4): one per land, beside a road far from the city; camps keep this far off. */
export const FORT_SITE = { cityClear: 90, villageClear: 55, spawnClear: 130, siteClear: 60, bossClear: 90, campClear: 60, offRoad: 24, campsApart: 100, radius: 15, slope: 3 } as const;

/** Where a land's fort stands: the road point furthest from the city that has room (null if none). */
export function fortSpot(zone: ZoneId, blocked: (x: number, z: number) => boolean = () => false): { x: number; z: number; yaw: number } | null {
  if (zone === ZoneId.Margin) return null;
  const F = FORT_SITE;
  const city = CITIES[zone];
  let best: { x: number; z: number; yaw: number } | null = null, bd = -1;
  for (const c of roadCandidates(zone, F.cityClear, F.villageClear, F.spawnClear, F.siteClear, F.bossClear, F.campClear)) {
    // Set back from the road, on its left.
    const x = c.x + Math.cos(c.yaw) * F.offRoad, z = c.z - Math.sin(c.yaw) * F.offRoad;
    if (Math.hypot(x, z) > 370 || blocked(c.x, c.z)) continue;
    // The whole footprint must be clear (no cliff, rock, tree, building or water) and near level.
    let ok = true, lo = Infinity, hi = -Infinity;
    for (let k = 0; k < 24 && ok; k++) {
      const a = (k / 16) * Math.PI * 2;
      const r = k < 16 ? F.radius + 1 : k < 20 ? F.radius * 0.6 : F.radius * 0.25;
      const px = x + Math.sin(a + (k >= 16 ? 0.4 : 0)) * r, pz = z + Math.cos(a + (k >= 16 ? 0.4 : 0)) * r;
      if (blocked(px, pz)) ok = false;
      const h = terrainHeight(px, pz);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    if (!ok || blocked(x, z) || hi - lo > F.slope) continue;
    const d = Math.hypot(x - city.x, z - city.z);
    if (d > bd) {
      bd = d;
      best = { x: Math.round(x), z: Math.round(z), yaw: c.yaw };
    }
  }
  return best;
}

/** The roadside camps of a land: deterministic, off the city, villages and battle grounds. */
export function warbandSpots(zone: ZoneId, blocked: (x: number, z: number) => boolean = () => false, fortAt?: { x: number; z: number } | null): WarbandSpot[] {
  if (zone === ZoneId.Margin) return [];
  const fort = fortAt === undefined ? fortSpot(zone, blocked) : fortAt;
  const city = CITIES[zone];
  const zd = ZONES[zone];
  const villages = VILLAGES[zone] ?? [];
  const camps = campsFor(zone);
  const cands: { x: number; z: number; yaw: number }[] = [];
  for (const road of ROADS[zone] ?? []) {
    for (let i = 0; i + 1 < road.length; i++) {
      const [ax, az] = road[i], [bx, bz] = road[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      for (let t = 0; t < len; t += 30) {
        const x = ax + ((bx - ax) * t) / len, z = az + ((bz - az) * t) / len;
        if (Math.hypot(x - city.x, z - city.z) < city.r + WARBAND.clearCity) continue;
        if (villages.some((v) => Math.hypot(x - v.x, z - v.z) < v.r + WARBAND.clearVillage)) continue;
        if (Math.hypot(x - zd.spawn[0], z - zd.spawn[1]) < WARBAND.clearSpawn) continue;
        if (zd.sites.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < WARBAND.clearSite)) continue;
        if (Math.hypot(x - zd.boss[0], z - zd.boss[1]) < WARBAND.clearBoss) continue;
        if (camps.some((c) => Math.hypot(x - c.x, z - c.z) < WARBAND.clearCamp)) continue;
        if (Math.hypot(x, z) > 380) continue;
        if (fort && Math.hypot(x - fort.x, z - fort.z) < FORT_SITE.campsApart) continue;
        if (blocked(x, z)) continue;
        cands.push({ x, z, yaw: Math.atan2(bx - ax, bz - az) });
      }
    }
  }
  // Spread them out: a seeded walk through the candidates, keeping the ones far from those taken.
  const r = rng(zone * 7349 + 11);
  for (let i = cands.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [cands[i], cands[j]] = [cands[j], cands[i]];
  }
  const picked: typeof cands = [];
  for (const c of cands) {
    if (picked.length >= WARBAND.perZone) break;
    if (picked.every((p) => Math.hypot(p.x - c.x, p.z - c.z) >= WARBAND.apart)) picked.push(c);
  }
  const pool = FACTION_IDS.filter((f) => inZone(f, zone));
  return picked.map((c, i) => {
    // Every land has highwaymen on its first road; the rest are weighted draws.
    let faction: FactionId = 'bandits';
    if (i > 0) {
      const total = pool.reduce((s, f) => s + FACTIONS[f].weight, 0);
      let k = r() * total;
      for (const f of pool) {
        k -= FACTIONS[f].weight;
        if (k <= 0) { faction = f; break; }
      }
    }
    return { id: `wb-${zone}-${i}`, x: Math.round(c.x), z: Math.round(c.z), yaw: c.yaw, faction };
  });
}

/** Who is in a band: a captain leads every band of four or more; the rest drawn from the faction's roles. */
export function warbandRoles(f: FactionId, seed: number, players = 1): HumanRole[] {
  const def = FACTIONS[f];
  const r = rng(seed * 31 + 5);
  const n = def.size[0] + Math.floor(r() * (def.size[1] - def.size[0] + 1)) + Math.max(0, players - 1) * WARBAND.perPlayer;
  const out: HumanRole[] = [];
  if (n >= 4 && def.roles.captain) out.push('captain');
  const entries = (Object.entries(def.roles) as [HumanRole, number][]).filter(([role]) => role !== 'captain');
  const total = entries.reduce((s, [, w]) => s + w, 0);
  while (out.length < n) {
    let k = r() * total;
    for (const [role, w] of entries) {
      k -= w;
      if (k <= 0) { out.push(role); break; }
    }
  }
  // Every scout brings a hound (X2), on top of the band.
  for (const role of out.slice()) if (role === 'scout') out.push('hound');
  return out;
}

/** Shards and XP for scattering a band (bigger bands pay a little more). */
export function warbandReward(f: FactionId, members: number): { xp: number; shards: number } {
  const base = FACTIONS[f].reward;
  const k = 1 + Math.max(0, members - FACTIONS[f].size[0]) * 0.15;
  return { xp: Math.round(base.xp * k), shards: Math.round(base.shards * k) };
}

import { isPetId, isPetOutfit, type PetId, type PetOutfit } from './pets';
/**
 * Wire protocol between game clients and the room server.
 *
 * Topology (co-op phase, see README §14.8): the server owns rooms, membership
 * and host election and relays traffic. The elected *host* client is
 * authoritative for enemies, banner sites and the director; every client is
 * authoritative for its own avatar. Messages are small JSON objects; the
 * `t` field is the discriminator.
 */

import { EMOTES, CHAT_MAX } from './emotes';
import { ZoneId } from './terrain';
import { isRegion } from './regions';
import { sanitizeOffer, type TradeOffer } from './trade';
import { isPlan, type Plan } from './raidplan';

export const PROTOCOL_VERSION = 1;
export const MAX_ROOM_PLAYERS = 4;

/** Public room listing info (README §14.10). */
export interface RoomMeta {
  mode: string;
  zone: number;
  pub: boolean;
  /** The server simulates the Yakshas (dedicated host; campaign/endless only). */
  ded?: boolean;
  /** Where the host plays from and their interface language (W4): matchmaking prefers players nearby who share it. */
  region?: string;
  lang?: string;
}

export interface RoomListing {
  code: string;
  host: string;
  mode: string;
  zone: number;
  players: number;
  max: number;
  region?: string;
  lang?: string;
}

export function sanitizeMeta(raw: unknown): RoomMeta | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const mode = typeof r.mode === 'string' && ['campaign', 'endless', 'war', 'wanted', 'duel', 'race'].includes(r.mode) ? r.mode : null;
  if (!mode || typeof r.zone !== 'number' || !Number.isInteger(r.zone) || ZoneId[r.zone] === undefined) return null;
  const out: RoomMeta = { mode, zone: r.zone, pub: r.pub === true, ded: r.ded === true && (mode === 'campaign' || mode === 'endless') };
  if (isRegion(r.region)) out.region = r.region;
  if (typeof r.lang === 'string' && /^[a-z]{2}(-[a-z]{2,4})?$/.test(r.lang)) out.lang = r.lang;
  return out;
}
export const MAX_MESSAGE_BYTES = 16 * 1024;

export const HAIR_STYLES = ['bob', 'ponytail', 'long', 'twin', 'short', 'bun'] as const;
export const OUTFITS = ['skirt', 'pants', 'robe', 'tunic', 'wrap', 'rags', 'drape', 'samurai'] as const;
export const CAPE_STYLES = ['long', 'short', 'scarf', 'none'] as const;
export const HEADGEAR = ['none', 'circlet', 'hood', 'mask', 'hat', 'cap', 'oni'] as const;
/** Something carried or worn: a clay pendant on a cord, or a toy rattle in hand. */
export const CHARMS = ['pendant', 'rattle'] as const;
export type Charm = (typeof CHARMS)[number];
/** Ear shape: round (hidden under the hair) or pointed, elf ears. */
export const EARS = ['round', 'pointed'] as const;
/** Face details (X6): a scar, war paint, a tattoo or freckles. */
export const FACE_MARKS = ['none', 'scar', 'paint', 'tattoo', 'freckles'] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];
export type Outfit = (typeof OUTFITS)[number];
export type CapeStyle = (typeof CAPE_STYLES)[number];
export type Headgear = (typeof HEADGEAR)[number];
export type FaceMark = (typeof FACE_MARKS)[number];
export type Ears = (typeof EARS)[number];

/**
 * Rigged 3D models a character can wear instead of the figure built in code (public/models/<id>.glb,
 * src/characters/RiggedBody.ts). Only these names are accepted from a save or another player.
 */
export const BODY_MODELS = ['arun', 'ranger', 'elowen', 'mei'] as const;
export type BodyModel = (typeof BODY_MODELS)[number];
/** What the wardrobe calls each model. */
export const BODY_MODEL_NAMES: Record<BodyModel, string> = { arun: 'Arun', ranger: 'Kumara', elowen: 'Elowen', mei: 'Mei' };
/** Models only the people of the world wear (villagers, warband captains): never taken from a save or a player. */
export const NPC_MODELS = ['baby', 'fisherman', 'elder', 'boy', 'woman', 'monk', 'musician', 'guard', 'samurai', 'ronin', 'oldman', 'grandma'] as const;
export type WornModel = BodyModel | (typeof NPC_MODELS)[number];

export interface PlayerLook {
  hair: string;
  skin: string;
  cape: string;
  top: string;
  skirt: string;
  legs: string;
  bow: string;
  inkReactive: boolean;
  /** Body proportions: 0.9..1.1 height, 0.85..1.2 build. */
  height: number;
  build: number;
  hairStyle: HairStyle;
  outfit: Outfit;
  capeStyle: CapeStyle;
  headgear: Headgear;
  /** Face detail and its colour (X6); absent = none. */
  face?: FaceMark;
  faceColor?: string;
  /** Pointed, elf ears; absent = round. */
  ears?: Ears;
  /** Bare feet instead of boots. */
  barefoot?: boolean;
  /** Eye colour (absent = the heroes' violet). */
  eyes?: string;
  /** A child or a toddler (townsfolk and villagers only; never sent for a player). */
  age?: 'child' | 'toddler';
  /** A clay pendant or a toy rattle. */
  charm?: Charm;
  /** Companion pet (README §15.4); absent = none. */
  pet?: PetId;
  /** The pet's outfit; absent = none. */
  petOutfit?: PetOutfit;
  /** A rigged model worn over the skeleton (its own clothes and colours); absent = the one that fits (shared/dress.ts). */
  model?: WornModel;
  /** Keep the figure built in code (an ink silhouette, a test); never sent for a player. */
  ownFigure?: boolean;
}

/** Compact avatar state sent ~20 Hz. */
export interface AvatarState {
  /** position x, y, z */
  p: [number, number, number];
  /** body yaw */
  y: number;
  /** aim pitch */
  ap: number;
  /** horizontal speed */
  sp: number;
  /** flags bitfield: 1 grounded, 2 aiming, 4 crow, 8 crouch, 16 sprint, 32 dead, 64 glide, 128 dodge */
  f: number;
  /** draw amount 0..1 */
  d: number;
  /** active ink */
  i: number;
  /** health 0..100 */
  h: number;
  /** Driving: [vehicleId, x, y, z, yaw, pitch, roll, steer, speed]. */
  v?: number[];
  /** Equipped weapon (index into WEAPON_ORDER in shared/weapons.ts; 0 = bow). */
  w?: number;
  /** The gun carried in the bow's place (W3): 1 musket, 2 pistol (index into RANGED in shared/firearms.ts); absent for the bow. */
  g?: number;
  /** How far through a reload the gun is, 0..1; absent when it is not being reloaded. */
  rl?: number;
}

/** Enemy snapshot row: [id, kind, x, y, z, yaw, hp01, state, burning(0/1), siteId] */
/** [id, kind, x, y, z, yaw, hp01, state, burning, siteId, mask?] (mask: see shared/masks packMask). */
/** id, kind, x, y, z, yaw, hp01, state, status bits, site, mask, faction human code (X1). */
export type EnemyRow = [number, number, number, number, number, number, number, number, number, number, number?, number?];

export interface SiteRow {
  id: number;
  /** 0 corrupted, 1 siege running, 2 captured */
  s: number;
  wave: number;
}

export interface WorldSnapshot {
  enemies: EnemyRow[];
  sites: SiteRow[];
  kills: number;
  boss: number; // 0 none, 1 alive, 2 defeated
  phase: string;
  mode: string;
  /** Zone id (see shared/zones.ts). */
  zone?: number;
  /** Endless Siege curses in play (README §6.4). */
  curses?: string[];
  /** Banner War state (README §14.9). */
  war?: unknown;
  /** Wanted (hide-and-hunt) state (README §14.9b). */
  wanted?: unknown;
  /** Duel or yabusame race state (F44). */
  duel?: unknown;
  /** The host's play clock in seconds (G10): guests follow it, so crowds, market days and the day cycle match. */
  clock?: number;
}

/** Largest damage a melee swing event may carry. */
export const MAX_EVENT_DMG = 3000;

export const FX_KINDS = ['explode', 'flowers', 'shards', 'slam', 'rain', 'decoy', 'wall', 'swarm', 'thunder', 'bwave', 'bbone', 'bpool', 'bline', 'bleap', 'bphase', 'storm', 'react', 'bring', 'step', 'frost', 'mend', 'vortex'] as const;
export type FxKind = (typeof FX_KINDS)[number];

/** Gameplay events relayed to everyone in the room. */
export type GameEvent =
  | { k: 'arrow'; o: [number, number, number]; v: [number, number, number]; i: number; g?: number }
  | { k: 'hit'; e: number; dmg: number; i: number; head: boolean; dir: [number, number, number] }
  | { k: 'hurt'; to: string; dmg: number; from: [number, number, number] }
  | { k: 'fx'; f: FxKind; p: [number, number, number]; c?: number }
  | { k: 'rock'; o: [number, number, number]; v: [number, number, number]; f?: 1 | 2 | 3 }
  | { k: 'plant'; site: number }
  | { k: 'revive'; to: string }
  | { k: 'kill'; by: string; kind: number }
  | { k: 'chat'; text: string }
  | { k: 'spawn'; kind: number; p: [number, number] }
  | { k: 'emote'; e: number }
  | { k: 'ping'; p: [number, number, number] }
  | { k: 'mission'; id: string }
  | { k: 'paint'; kind: 'bridge' | 'vine'; v: number[] }
  | { k: 'colossus'; v: number[] }
  /** PvP: the victim reports a hit (and whether it banished them). Wanted adds how it landed (0 arrow, 1 melee, 2 thrown) and whether they saw it coming. */
  | { k: 'pvp'; by: string; dmg: number; dead: boolean; head: boolean; w?: number; u?: boolean }
  /** A melee swing: weapon index, combo step (-1 heavy), position, facing, and its damage (for Banner War victims). */
  | { k: 'swing'; w: number; s: number; p: [number, number, number]; d: [number, number]; dmg: number }
  /** A thrown weapon (chakram / vel javelin). */
  | { k: 'throw'; w: number; o: [number, number, number]; v: [number, number, number]; h: boolean }
  /** Rescue raids (host → all): start with cage street nodes, a cage freed (anyone), the end. */
  | { k: 'raid'; s: 'start'; n: number[] }
  | { k: 'raid'; s: 'free'; i: number }
  | { k: 'raid'; s: 'end'; won: boolean }
  /** Assassination contracts (host → all): the named target's enemy id appears, falls or escapes. */
  | { k: 'contract'; s: 'spawn' | 'done' | 'escape'; e: number; n: string }
  /** Co-op contracts (README §12.6): a partner takes one at the board (ask → host); the host starts it with the marks' enemy ids, then reports the end (b: both marks fell together). */
  | { k: 'bounty'; s: 'ask' | 'start' | 'done' | 'fail'; id: string; e?: number[]; b?: boolean }
  /** A player switched companion pet mid-session. */
  | { k: 'pet'; p: PetId; o?: PetOutfit }
  /** Co-op boss raid (F41): a gong struck (ask), the boss up, the raid over. */
  | { k: 'bossraid'; s: 'ask' | 'start' | 'end'; e?: number; won?: boolean }
  /** Duels (F44): 'hi' carries your rating to the host, 'race' your heat score. */
  | { k: 'duel'; s: 'hi' | 'race'; r: number }
  /** Player trading (G19), addressed to one peer: invite, accept, a new offer (o, revision r), a lock against their revision r, or cancel. */
  | { k: 'trade'; s: 'invite' | 'accept' | 'offer' | 'lock' | 'cancel'; to: string; o?: TradeOffer; r?: number }
  /** Co-op fort raids (X10): a vote at the planning table (anyone → host), the count (host → all), the raid begins with the plan, the silent plan is blown, the raid ends (m: the reward multiplier, 0 called off). */
  | { k: 'fortplan'; s: 'vote' | 'tally' | 'go' | 'blown' | 'end'; v?: Plan; c?: [number, number]; m?: number }
  /** Props (X8): a player set off prop i (a jar, lantern, hive, bell, logs, crate or pot). */
  | { k: 'prop'; i: number };

export type ClientMessage =
  | { t: 'hello'; v: number; room: string; name: string; look: PlayerLook; token?: string; meta?: RoomMeta }
  /** Host: update the room's listing (mode, zone, public). */
  | { t: 'meta'; meta: RoomMeta }
  | { t: 'state'; s: AvatarState }
  | { t: 'world'; w: WorldSnapshot }
  | { t: 'ev'; e: GameEvent }
  | { t: 'ping'; n: number };

export interface PeerInfo {
  id: string;
  name: string;
  look: PlayerLook;
}

export type ServerMessage =
  | { t: 'welcome'; id: string; room: string; host: string; peers: PeerInfo[]; token?: string; resumed?: boolean }
  | { t: 'join'; peer: PeerInfo }
  | { t: 'leave'; id: string }
  | { t: 'host'; id: string }
  | { t: 'state'; id: string; s: AvatarState }
  | { t: 'world'; w: WorldSnapshot }
  | { t: 'ev'; id: string; e: GameEvent }
  | { t: 'pong'; n: number }
  | { t: 'error'; message: string };

/** Nila, the Sigil-Archer: violet hair, a blue ranger's tunic and feathered cap, the red cape and scarf, a longbow. */
export const DEFAULT_LOOK: PlayerLook = {
  hair: '#6a44b8',
  skin: '#f3c9a8',
  cape: '#d0202e',
  top: '#2c5aa6',
  skirt: '#264f92',
  legs: '#2a2833',
  bow: '#6e4426',
  inkReactive: true,
  height: 1,
  build: 1,
  hairStyle: 'long',
  outfit: 'tunic',
  capeStyle: 'long',
  headgear: 'cap',
};

const HEX = /^#[0-9a-fA-F]{6}$/;

function num(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

function oneOf<T extends string>(v: unknown, list: readonly T[], fallback: T): T {
  return typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : fallback;
}

export function sanitizeName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw : '';
  const clean = s.replace(/[^\p{L}\p{N} _\-.]/gu, '').trim().slice(0, 16);
  return clean.length > 0 ? clean : 'Archer';
}

export function sanitizeRoom(raw: unknown): string {
  const s = typeof raw === 'string' ? raw : '';
  return s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function sanitizeLook(raw: unknown): PlayerLook {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pick = (k: 'hair' | 'skin' | 'cape' | 'top' | 'skirt' | 'legs' | 'bow'): string => {
    const v = src[k];
    return typeof v === 'string' && HEX.test(v) ? v : (DEFAULT_LOOK[k] as string);
  };
  return {
    hair: pick('hair'),
    skin: pick('skin'),
    cape: pick('cape'),
    top: pick('top'),
    skirt: pick('skirt'),
    legs: pick('legs'),
    bow: pick('bow'),
    inkReactive: typeof src.inkReactive === 'boolean' ? src.inkReactive : true,
    height: num(src.height, 0.9, 1.1, 1),
    build: num(src.build, 0.85, 1.2, 1),
    hairStyle: oneOf(src.hairStyle, HAIR_STYLES, DEFAULT_LOOK.hairStyle),
    outfit: oneOf(src.outfit, OUTFITS, DEFAULT_LOOK.outfit),
    capeStyle: oneOf(src.capeStyle, CAPE_STYLES, DEFAULT_LOOK.capeStyle),
    headgear: oneOf(src.headgear, HEADGEAR, DEFAULT_LOOK.headgear),
    ...(src.face !== 'none' && (FACE_MARKS as readonly unknown[]).includes(src.face) ? { face: src.face as FaceMark } : {}),
    ...(typeof src.faceColor === 'string' && HEX.test(src.faceColor) ? { faceColor: src.faceColor } : {}),
    ...(src.ears === 'pointed' ? { ears: 'pointed' as const } : {}),
    ...(src.barefoot === true ? { barefoot: true } : {}),
    ...(typeof src.eyes === 'string' && HEX.test(src.eyes) ? { eyes: src.eyes } : {}),
    ...((CHARMS as readonly unknown[]).includes(src.charm) ? { charm: src.charm as Charm } : {}),
    ...(isPetId(src.pet) && src.pet !== 'none' ? { pet: src.pet } : {}),
    ...(isPetOutfit(src.petOutfit) && src.petOutfit !== 'none' ? { petOutfit: src.petOutfit } : {}),
    ...((BODY_MODELS as readonly unknown[]).includes(src.model) ? { model: src.model as BodyModel } : {}),
  };
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isVec3(v: unknown): v is [number, number, number] {
  return Array.isArray(v) && v.length === 3 && v.every(isNum);
}

export function isAvatarState(s: unknown): s is AvatarState {
  if (!s || typeof s !== 'object') return false;
  const a = s as Record<string, unknown>;
  const vehicleOk = a.v === undefined || (Array.isArray(a.v) && a.v.length === 9 && a.v.every(isNum));
  const weaponOk = a.w === undefined || (isNum(a.w) && a.w >= 0 && a.w < 8);
  const gunOk = (a.g === undefined || a.g === 1 || a.g === 2) && (a.rl === undefined || (isNum(a.rl) && a.rl >= 0 && a.rl <= 1));
  return isVec3(a.p) && isNum(a.y) && isNum(a.ap) && isNum(a.sp) && isNum(a.f) && isNum(a.d) && isNum(a.i) && isNum(a.h) && vehicleOk && weaponOk && gunOk;
}

export function isGameEvent(e: unknown): e is GameEvent {
  if (!e || typeof e !== 'object') return false;
  const k = (e as { k?: unknown }).k;
  switch (k) {
    case 'trade': {
      const a = e as Record<string, unknown>;
      if (typeof a.to !== 'string' || a.to.length < 1 || a.to.length > 40) return false;
      if (typeof a.s !== 'string' || !['invite', 'accept', 'offer', 'lock', 'cancel'].includes(a.s)) return false;
      if (a.r !== undefined && (typeof a.r !== 'number' || !Number.isInteger(a.r) || a.r < 0 || a.r > 1e6)) return false;
      if (a.s === 'offer') return a.r !== undefined && sanitizeOffer(a.o) !== null;
      if (a.s === 'lock') return a.r !== undefined;
      return a.o === undefined;
    }
    case 'arrow': {
      const a = e as Record<string, unknown>;
      return isVec3(a.o) && isVec3(a.v) && isNum(a.i) && (a.g === undefined || a.g === 1 || a.g === 2);
    }
    case 'hit': {
      const a = e as Record<string, unknown>;
      return isNum(a.e) && isNum(a.dmg) && a.dmg >= 0 && a.dmg <= 3000 && isNum(a.i) && typeof a.head === 'boolean' && isVec3(a.dir);
    }
    case 'hurt': {
      const a = e as Record<string, unknown>;
      // Damage between players is bounded like a hit (security audit: no one-shot from a tampered client).
      return typeof a.to === 'string' && a.to.length <= 40 && isNum(a.dmg) && a.dmg >= 0 && a.dmg <= 3000 && isVec3(a.from);
    }
    case 'fx': {
      const a = e as Record<string, unknown>;
      return typeof a.f === 'string' && (FX_KINDS as readonly string[]).includes(a.f) && isVec3(a.p) && (a.c === undefined || isNum(a.c));
    }
    case 'rock': {
      const a = e as Record<string, unknown>;
      return isVec3(a.o) && isVec3(a.v) && (a.f === undefined || a.f === 1 || a.f === 2 || a.f === 3);
    }
    case 'plant':
      return isNum((e as Record<string, unknown>).site);
    case 'prop': {
      const i = (e as Record<string, unknown>).i;
      return isNum(i) && Number.isInteger(i) && i >= 0 && i < 4096;
    }
    case 'revive':
      return typeof (e as Record<string, unknown>).to === 'string';
    case 'kill':
      return typeof (e as Record<string, unknown>).by === 'string';
    case 'spawn': {
      const a = e as Record<string, unknown>;
      return isNum(a.kind) && [0, 1, 2].includes(a.kind as number) && Array.isArray(a.p) && a.p.length === 2 && a.p.every(isNum);
    }
    case 'emote': {
      const v = (e as Record<string, unknown>).e;
      return isNum(v) && Number.isInteger(v) && v >= 0 && v < EMOTES.length;
    }
    case 'chat': {
      const t = (e as Record<string, unknown>).text;
      return typeof t === 'string' && t.length > 0 && t.length <= CHAT_MAX;
    }
    case 'ping':
      return isVec3((e as Record<string, unknown>).p);
    case 'colossus': {
      const v = (e as Record<string, unknown>).v;
      return Array.isArray(v) && v.length === 7 && v.every(isNum);
    }
    case 'paint': {
      const a = e as Record<string, unknown>;
      return (a.kind === 'bridge' || a.kind === 'vine') && Array.isArray(a.v) && a.v.length === 6 && a.v.every(isNum);
    }
    case 'swing': {
      const a = e as Record<string, unknown>;
      return isNum(a.w) && a.w >= 0 && a.w < 8 && isNum(a.s) && a.s >= -1 && a.s < 8 && isVec3(a.p)
        && Array.isArray(a.d) && a.d.length === 2 && a.d.every(isNum) && isNum(a.dmg) && a.dmg >= 0 && a.dmg <= MAX_EVENT_DMG;
    }
    case 'throw': {
      const a = e as Record<string, unknown>;
      return isNum(a.w) && a.w >= 0 && a.w < 8 && isVec3(a.o) && isVec3(a.v) && typeof a.h === 'boolean';
    }
    case 'pvp': {
      const a = e as Record<string, unknown>;
      return typeof a.by === 'string' && a.by.length <= 40 && isNum(a.dmg) && a.dmg >= 0 && a.dmg <= 500 && typeof a.dead === 'boolean' && typeof a.head === 'boolean'
        && (a.w === undefined || (isNum(a.w) && [0, 1, 2].includes(a.w))) && (a.u === undefined || typeof a.u === 'boolean');
    }
    case 'mission': {
      const id = (e as Record<string, unknown>).id;
      return typeof id === 'string' && /^[a-z0-9-]{1,32}$/.test(id);
    }
    case 'raid': {
      const a = e as Record<string, unknown>;
      if (a.s === 'start') return Array.isArray(a.n) && a.n.length > 0 && a.n.length <= 8 && a.n.every((x) => isNum(x) && Number.isInteger(x) && x >= 0 && x < 512);
      if (a.s === 'free') return isNum(a.i) && Number.isInteger(a.i) && a.i >= 0 && a.i < 8;
      if (a.s === 'end') return typeof a.won === 'boolean';
      return false;
    }
    case 'contract': {
      const a = e as Record<string, unknown>;
      return (a.s === 'spawn' || a.s === 'done' || a.s === 'escape') && isNum(a.e) && Number.isInteger(a.e) && a.e >= 0 && typeof a.n === 'string' && a.n.length > 0 && a.n.length <= 40;
    }
    case 'bounty': {
      const a = e as Record<string, unknown>;
      if (!['ask', 'start', 'done', 'fail'].includes(a.s as string) || typeof a.id !== 'string' || !/^[a-z0-9-]{1,32}$/.test(a.id)) return false;
      if (a.e !== undefined && !(Array.isArray(a.e) && a.e.length <= 4 && a.e.every((x) => isNum(x) && Number.isInteger(x) && x >= 0))) return false;
      if (a.s === 'start' && a.e === undefined) return false;
      return a.b === undefined || typeof a.b === 'boolean';
    }
    case 'pet': {
      const a = e as Record<string, unknown>;
      return isPetId(a.p) && (a.o === undefined || isPetOutfit(a.o));
    }
    case 'bossraid': {
      const a = e as Record<string, unknown>;
      if (!['ask', 'start', 'end'].includes(a.s as string)) return false;
      if (a.e !== undefined && !(isNum(a.e) && Number.isInteger(a.e) && a.e >= 0)) return false;
      return a.won === undefined || typeof a.won === 'boolean';
    }
    case 'fortplan': {
      const a = e as Record<string, unknown>;
      if (!['vote', 'tally', 'go', 'blown', 'end'].includes(a.s as string)) return false;
      if (a.v !== undefined && !isPlan(a.v)) return false;
      if ((a.s === 'vote' || a.s === 'go') && a.v === undefined) return false;
      if (a.c !== undefined && !(Array.isArray(a.c) && a.c.length === 2 && a.c.every((x) => isNum(x) && Number.isInteger(x) && x >= 0 && x <= 4))) return false;
      return a.m === undefined || (isNum(a.m) && a.m >= 0 && a.m <= 3);
    }
    case 'duel': {
      const a = e as Record<string, unknown>;
      return (a.s === 'hi' || a.s === 'race') && isNum(a.r) && a.r >= 0 && a.r <= 5000;
    }
    default:
      return false;
  }
}

export function encodeFlags(f: {
  grounded: boolean; aiming: boolean; crow: boolean; crouch: boolean; sprint: boolean; dead: boolean; glide: boolean; dodge: boolean;
}): number {
  return (f.grounded ? 1 : 0) | (f.aiming ? 2 : 0) | (f.crow ? 4 : 0) | (f.crouch ? 8 : 0) |
    (f.sprint ? 16 : 0) | (f.dead ? 32 : 0) | (f.glide ? 64 : 0) | (f.dodge ? 128 : 0);
}

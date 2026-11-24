/**
 * Clans (F42). Archers band together under a short tag and a colour. Every
 * member's deeds earn the clan weekly points (a banish, a mission, a Warden,
 * a raid), and the clans with the most points this week top the clan board.
 * The store is pure, so the server and tests share it.
 */
import { weekIndex } from './challenges';
import { ITEMS } from './items';
import { tradable } from './trade';

export const CLAN_COLORS = ['#e0102f', '#1e3bd6', '#f2c22e', '#2e7a4a', '#8a2a5a', '#e8752a', '#1a1a1a', '#2a8a9a'] as const;
export const CLAN_MAX_MEMBERS = 30;
/** The clan stash in the guild hall (G19): distinct items, and how many of each. */
export const CLAN_STASH = { lines: 40, perLine: 999, perMove: 99 } as const;

/** Points for each deed. */
export const CLAN_POINTS = { banish: 1, mission: 10, warden: 25, raid: 60 } as const;
export type ClanDeed = keyof typeof CLAN_POINTS;
/** Most points one report can carry (the client batches them). */
export const CLAN_REPORT_MAX = 600;

export interface ClanRecord {
  tag: string;
  name: string;
  color: string;
  members: string[];
  /** Points by week index. */
  weeks: Record<string, number>;
  /** Points per member this week (for the clan card). */
  memberWeek: Record<string, number>;
  week: number;
  /** Items left in the guild hall stash (G19). */
  stash?: Record<string, number>;
}

export function validTag(t: unknown): t is string {
  return typeof t === 'string' && /^[A-Z0-9]{2,4}$/.test(t);
}

export function validClanName(n: unknown): n is string {
  return typeof n === 'string' && /^[\p{L}\p{N} '’-]{3,24}$/u.test(n.trim()) && n.trim().length === n.length;
}

export function validMember(n: unknown): n is string {
  return typeof n === 'string' && n.length >= 1 && n.length <= 20 && !/[<>"]/.test(n);
}

export type ClanResult = { ok: true; clan: ClanRecord } | { ok: false; error: string };

/** In-memory clan store: create, join, leave, report points, and the weekly board. */
export class ClanStore {
  readonly clans = new Map<string, ClanRecord>();

  /** Which clan a member belongs to. */
  of(member: string): ClanRecord | null {
    for (const c of this.clans.values()) if (c.members.includes(member)) return c;
    return null;
  }

  create(tag: unknown, name: unknown, color: unknown, member: unknown): ClanResult {
    if (!validTag(tag)) return { ok: false, error: 'Tags are 2–4 capital letters or digits' };
    if (!validClanName(name)) return { ok: false, error: 'Clan names are 3–24 letters, digits or spaces' };
    if (typeof color !== 'string' || !(CLAN_COLORS as readonly string[]).includes(color)) return { ok: false, error: 'Pick one of the clan colours' };
    if (!validMember(member)) return { ok: false, error: 'Invalid archer name' };
    if (this.clans.has(tag)) return { ok: false, error: 'That tag is taken' };
    this.leaveAll(member);
    const clan: ClanRecord = { tag, name, color, members: [member], weeks: {}, memberWeek: {}, week: -1 };
    this.clans.set(tag, clan);
    return { ok: true, clan };
  }

  join(tag: unknown, member: unknown): ClanResult {
    if (!validTag(tag) || !validMember(member)) return { ok: false, error: 'Invalid tag or name' };
    const c = this.clans.get(tag);
    if (!c) return { ok: false, error: 'No clan with that tag' };
    if (!c.members.includes(member)) {
      if (c.members.length >= CLAN_MAX_MEMBERS) return { ok: false, error: 'That clan is full' };
      this.leaveAll(member);
      c.members.push(member);
    }
    return { ok: true, clan: c };
  }

  leave(member: unknown): boolean {
    if (!validMember(member)) return false;
    return this.leaveAll(member);
  }

  private leaveAll(member: string): boolean {
    let left = false;
    for (const [tag, c] of this.clans) {
      const i = c.members.indexOf(member);
      if (i < 0) continue;
      c.members.splice(i, 1);
      delete c.memberWeek[member];
      left = true;
      // An empty clan is disbanded.
      if (!c.members.length) this.clans.delete(tag);
    }
    return left;
  }

  /** A member reports points earned (capped per report). */
  report(member: unknown, pts: unknown, t: number): ClanResult {
    if (!validMember(member) || typeof pts !== 'number' || !Number.isFinite(pts) || pts <= 0) return { ok: false, error: 'Invalid report' };
    const c = this.of(member);
    if (!c) return { ok: false, error: 'Not in a clan' };
    const w = weekIndex(t);
    if (c.week !== w) {
      c.week = w;
      c.memberWeek = {};
    }
    const p = Math.min(CLAN_REPORT_MAX, Math.floor(pts));
    c.weeks[w] = (c.weeks[w] ?? 0) + p;
    c.memberWeek[member] = (c.memberWeek[member] ?? 0) + p;
    // Keep only recent weeks.
    for (const k of Object.keys(c.weeks)) if (Number(k) < w - 4) delete c.weeks[k];
    return { ok: true, clan: c };
  }

  /** Put items into your clan's stash (G19): only things that can be traded. */
  deposit(member: unknown, item: unknown, n: unknown): ClanResult {
    if (!validMember(member)) return { ok: false, error: 'Invalid archer name' };
    const c = this.of(member);
    if (!c) return { ok: false, error: 'Not in a clan' };
    if (typeof item !== 'string' || !Object.hasOwn(ITEMS, item) || !tradable(ITEMS[item])) return { ok: false, error: 'That cannot go in the stash' };
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > CLAN_STASH.perMove) return { ok: false, error: 'Invalid amount' };
    const st = (c.stash ??= {});
    if (!(item in st) && Object.keys(st).length >= CLAN_STASH.lines) return { ok: false, error: 'The stash is full' };
    if ((st[item] ?? 0) + n > CLAN_STASH.perLine) return { ok: false, error: 'No room for that many' };
    st[item] = (st[item] ?? 0) + n;
    return { ok: true, clan: c };
  }

  /** Take items out of your clan's stash (G19). */
  withdraw(member: unknown, item: unknown, n: unknown): ClanResult {
    if (!validMember(member)) return { ok: false, error: 'Invalid archer name' };
    const c = this.of(member);
    if (!c) return { ok: false, error: 'Not in a clan' };
    if (typeof item !== 'string' || typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > CLAN_STASH.perMove) return { ok: false, error: 'Invalid amount' };
    // Own keys only: a name like 'constructor' must not reach the object's prototype (security audit).
    const have = c.stash && Object.hasOwn(c.stash, item) ? c.stash[item] : 0;
    if (have < n) return { ok: false, error: 'Someone took it first' };
    if (have === n) delete c.stash![item];
    else c.stash![item] = have - n;
    return { ok: true, clan: c };
  }

  /** This week's top clans. */
  top(t: number, n = 20): { tag: string; name: string; color: string; members: number; points: number }[] {
    const w = weekIndex(t);
    return [...this.clans.values()]
      .map((c) => ({ tag: c.tag, name: c.name, color: c.color, members: c.members.length, points: c.weeks[w] ?? 0 }))
      .sort((a, b) => b.points - a.points || a.tag.localeCompare(b.tag))
      .slice(0, n);
  }

  /** Load from storage, dropping anything malformed. */
  load(raw: unknown): void {
    this.clans.clear();
    if (!raw || typeof raw !== 'object') return;
    for (const v of Object.values(raw as Record<string, unknown>)) {
      const c = v as Partial<ClanRecord>;
      if (!c || !validTag(c.tag) || typeof c.name !== 'string' || typeof c.color !== 'string' || !Array.isArray(c.members)) continue;
      const members = c.members.filter(validMember).slice(0, CLAN_MAX_MEMBERS);
      if (!members.length) continue;
      const stash: Record<string, number> = {};
      if (c.stash && typeof c.stash === 'object') {
        for (const [id, n] of Object.entries(c.stash)) if (tradable(ITEMS[id]) && typeof n === 'number' && Number.isInteger(n) && n > 0) stash[id] = Math.min(CLAN_STASH.perLine, n);
      }
      this.clans.set(c.tag, { tag: c.tag, name: c.name, color: c.color, members, weeks: typeof c.weeks === 'object' && c.weeks ? c.weeks : {}, memberWeek: typeof c.memberWeek === 'object' && c.memberWeek ? c.memberWeek : {}, week: typeof c.week === 'number' ? c.week : -1, stash });
    }
  }

  save(): Record<string, ClanRecord> {
    return Object.fromEntries(this.clans);
  }
}

import crypto from 'node:crypto';
import { regionDistance } from '../shared/regions';
import {
  MAX_ROOM_PLAYERS, PROTOCOL_VERSION, sanitizeLook, sanitizeMeta, sanitizeName, sanitizeRoom, isAvatarState, isGameEvent,
  type ClientMessage, type PeerInfo, type RoomListing, type RoomMeta, type ServerMessage,
} from '../shared/protocol';
import { sanitizeChat } from '../shared/emotes';
import { ServerSim, SERVER_HOST_ID } from './sim/ServerSim';
import type { ZoneId } from '../shared/terrain';

/** Transport-agnostic connection, so rooms are unit-testable without sockets. */
export interface Conn {
  send(msg: ServerMessage): void;
  close(): void;
}

export interface Member {
  id: string;
  conn: Conn;
  info: PeerInfo;
  room: Room | null;
  /** Token bucket for rate limiting. */
  tokens: number;
  lastRefill: number;
  /** Recent chat timestamps (ms) for the chat flood limit. */
  chatTimes: number[];
  /** Session token for reconnecting within the grace period. */
  token: string;
  /** Disconnected but held for a reconnect (timer handle). */
  away: ReturnType<typeof setTimeout> | null;
  /** Wrong room codes tried on this connection (security audit: no brute forcing private rooms). */
  misses: number;
  /** The address it connects from (for the per-address limits), when known. */
  ip: string;
}

export class Room {
  readonly members = new Map<string, Member>();
  hostId = '';
  meta: RoomMeta = { mode: 'campaign', zone: 0, pub: false };
  /** Dedicated rooms: the server simulates the world and is the host. */
  sim: ServerSim | null = null;
  constructor(readonly code: string) {}

  broadcast(msg: ServerMessage, except?: string): void {
    for (const m of this.members.values()) if (m.id !== except && !m.away) m.conn.send(msg);
  }
}

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Server limits (security audit); each can be set from the environment. */
export const ROOM_LIMITS = {
  /** Rooms on this server at once. */
  rooms: Number(process.env.MAX_ROOMS ?? 2000),
  /** Rooms whose world the server simulates (each costs CPU every tick). */
  dedicated: Number(process.env.MAX_DEDICATED ?? 64),
  /** Wrong room codes one connection may try before it is closed. */
  misses: 5,
  /** Rooms one address may create per minute. */
  createsPerMinute: 10,
};

/** This server's letter in front of its room codes, when several sit behind one load balancer (INSTANCE=B). */
export function instancePrefix(env = process.env.INSTANCE ?? ''): string {
  const c = env.trim().toUpperCase();
  return c.length === 1 && ROOM_ALPHABET.includes(c) ? c : '';
}

/**
 * Room registry: joins, host election, host migration and relay with
 * validation and per-connection rate limits (README §14.7, §14.9).
 */
export class RoomServer {
  readonly rooms = new Map<string, Room>();
  private nextId = 1;
  /** Messages per second allowed per connection (burst = 2x). */
  readonly rate = 60;
  /** Seconds a dropped player's slot is held for a reconnect. */
  graceMs = 20_000;
  /** Allow rooms whose world the server simulates (README §14.11). */
  allowDedicated = true;
  /** Letter in front of every room code this server makes (load balancing by room, docs/SECURITY-AUDIT.md). */
  prefix = instancePrefix();
  /** Stop making new rooms (the server is draining before a restart); joining existing rooms still works. */
  draining = false;
  private readonly creates = new Map<string, number[]>();

  /** Advance every dedicated room's simulation. */
  tick(dt: number): void {
    for (const r of this.rooms.values()) r.sim?.tick(dt);
  }

  connect(conn: Conn): Member {
    return { id: `p${this.nextId++}`, conn, info: { id: '', name: '', look: sanitizeLook(null) }, room: null, tokens: this.rate * 2, lastRefill: Date.now(), chatTimes: [], token: '', away: null, misses: 0, ip: '' };
  }

  /** A room code from a cryptographic random source (Math.random is predictable), after this server's letter. */
  private newCode(): string {
    for (;;) {
      let c = this.prefix;
      for (let i = 0; i < 4; i++) c += ROOM_ALPHABET[crypto.randomInt(ROOM_ALPHABET.length)];
      if (!this.rooms.has(c)) return c;
    }
  }

  /** Room creations per address per minute. */
  private allowCreate(ip: string): boolean {
    if (!ip) return true;
    const t = Date.now();
    const list = (this.creates.get(ip) ?? []).filter((x) => t - x < 60_000);
    if (list.length >= ROOM_LIMITS.createsPerMinute) return false;
    list.push(t);
    this.creates.set(ip, list);
    if (this.creates.size > 20_000) this.creates.clear();
    return true;
  }

  /** A wrong room code: after a few, the connection is closed (a private room's code cannot be guessed). */
  private miss(m: Member, message: string): void {
    m.misses++;
    m.conn.send({ t: 'error', message });
    if (m.misses >= ROOM_LIMITS.misses) m.conn.close();
  }

  /** At most 5 chat lines per 5 seconds per player. */
  private allowChat(m: Member): boolean {
    const now = Date.now();
    m.chatTimes = m.chatTimes.filter((t) => now - t < 5000);
    if (m.chatTimes.length >= 5) return false;
    m.chatTimes.push(now);
    return true;
  }

  private allow(m: Member): boolean {
    const now = Date.now();
    m.tokens = Math.min(this.rate * 2, m.tokens + ((now - m.lastRefill) / 1000) * this.rate);
    m.lastRefill = now;
    if (m.tokens < 1) return false;
    m.tokens -= 1;
    return true;
  }

  handle(m: Member, raw: unknown): void {
    if (!this.allow(m)) return;
    if (!raw || typeof raw !== 'object') return;
    const msg = raw as ClientMessage;
    if (!m.room) {
      if (msg.t === 'hello') this.join(m, msg);
      else if (msg.t === 'ping') m.conn.send({ t: 'pong', n: Number(msg.n) || 0 });
      return;
    }
    const room = m.room;
    switch (msg.t) {
      case 'state':
        if (isAvatarState(msg.s)) {
          room.broadcast({ t: 'state', id: m.id, s: msg.s }, m.id);
          room.sim?.onState(m.id, msg.s);
        }
        break;
      case 'world':
        // Only the elected host may publish world state.
        if (m.id === room.hostId && msg.w && typeof msg.w === 'object' && Array.isArray(msg.w.enemies) && msg.w.enemies.length <= 300) {
          room.broadcast({ t: 'world', w: msg.w }, m.id);
        }
        break;
      case 'ev':
        if (isGameEvent(msg.e)) {
          if (msg.e.k === 'chat' && !this.allowChat(m)) break;
          const e = msg.e.k === 'chat' ? { k: 'chat' as const, text: sanitizeChat(msg.e.text) } : msg.e;
          if (e.k === 'chat' && !e.text) break;
          room.broadcast({ t: 'ev', id: m.id, e }, m.id);
          room.sim?.onEvent(m.id, e);
        }
        break;
      case 'ping':
        m.conn.send({ t: 'pong', n: Number(msg.n) || 0 });
        break;
      case 'meta': {
        const meta = sanitizeMeta(msg.meta);
        // A migrated host doesn't know whether the room was public: keep the old flag unless told.
        if (meta && m.id === room.hostId && !room.sim) room.meta = { ...meta, pub: typeof (msg.meta as { pub?: unknown }).pub === 'boolean' ? meta.pub : room.meta.pub };
        break;
      }
      default:
        break;
    }
  }

  private join(m: Member, msg: Extract<ClientMessage, { t: 'hello' }>): void {
    if (msg.v !== PROTOCOL_VERSION) {
      m.conn.send({ t: 'error', message: 'Game version mismatch, please refresh.' });
      return;
    }
    let code = sanitizeRoom(msg.room);
    let room: Room | undefined;
    // Reconnect within the grace period: take the held slot back (same id).
    if (code && typeof msg.token === 'string' && msg.token) {
      const held = [...(this.rooms.get(code)?.members.values() ?? [])].find((x) => x.away && x.token === msg.token);
      if (held && held.room) {
        const r = held.room;
        clearTimeout(held.away!);
        r.members.delete(held.id);
        m.id = held.id;
        m.info = held.info;
        m.token = held.token;
        m.room = r;
        r.members.set(m.id, m);
        const peers = [...r.members.values()].filter((x) => x.id !== m.id).map((x) => x.info);
        m.conn.send({ t: 'welcome', id: m.id, room: r.code, host: r.hostId, peers, token: m.token, resumed: true });
        return;
      }
    }
    if (code) {
      room = this.rooms.get(code);
      if (!room) {
        this.miss(m, `Room ${code} does not exist.`);
        return;
      }
    } else {
      if (this.draining) {
        m.conn.send({ t: 'error', message: 'This server is restarting. Please try again in a moment.' });
        return;
      }
      if (this.rooms.size >= ROOM_LIMITS.rooms || !this.allowCreate(m.ip)) {
        m.conn.send({ t: 'error', message: 'The server is busy. Please try again in a moment.' });
        return;
      }
      code = this.newCode();
      room = new Room(code);
      room.meta = sanitizeMeta(msg.meta) ?? room.meta;
      const dedicated = [...this.rooms.values()].filter((x) => x.sim).length;
      if (room.meta.ded && this.allowDedicated && dedicated < ROOM_LIMITS.dedicated && (room.meta.mode === 'campaign' || room.meta.mode === 'endless')) {
        const r = room;
        r.sim = new ServerSim(r.meta.zone as ZoneId, r.meta.mode as 'campaign' | 'endless', { broadcast: (msg) => r.broadcast(msg) });
        r.hostId = SERVER_HOST_ID;
      } else room.meta.ded = false;
      this.rooms.set(code, room);
    }
    if (room.members.size >= MAX_ROOM_PLAYERS) {
      m.conn.send({ t: 'error', message: `Room ${code} is full.` });
      return;
    }
    m.info = { id: m.id, name: sanitizeName(msg.name), look: sanitizeLook(msg.look) };
    // The reconnect token proves who you are for 20 s after a drop: 144 random bits, not Math.random.
    m.token = crypto.randomBytes(18).toString('base64url');
    m.room = room;
    const peers = [...room.members.values()].map((x) => x.info);
    room.members.set(m.id, m);
    if (!room.hostId) room.hostId = m.id;
    m.conn.send({ t: 'welcome', id: m.id, room: code, host: room.hostId, peers, token: m.token });
    room.broadcast({ t: 'join', peer: m.info }, m.id);
  }

  /** Public rooms with space (server browser). */
  list(mode?: string): RoomListing[] {
    const out: RoomListing[] = [];
    for (const r of this.rooms.values()) {
      const players = [...r.members.values()].filter((x) => !x.away).length;
      if (!r.meta.pub || players === 0 || r.members.size >= MAX_ROOM_PLAYERS || (mode && r.meta.mode !== mode)) continue;
      out.push({ code: r.code, host: r.members.get(r.hostId)?.info.name ?? '?', mode: r.meta.mode, zone: r.meta.zone, players, max: MAX_ROOM_PLAYERS, region: r.meta.region, lang: r.meta.lang });
    }
    return out.sort((a, b) => b.players - a.players).slice(0, 50);
  }

  /**
   * Quick match (W4): a public room of this mode with space, nearest first —
   * same region, then a neighbouring one, then anywhere — and among those,
   * one whose host shares the player's language, then the fullest.
   */
  match(mode: string, region?: string, lang?: string, among: RoomListing[] = this.list(mode)): string | null {
    const score = (r: RoomListing): number => regionDistance(region, r.region) * 10 + (lang && r.lang === lang ? 0 : 1);
    return among.filter((r) => r.mode === mode).sort((a, b) => score(a) - score(b) || b.players - a.players)[0]?.code ?? null;
  }

  disconnect(m: Member): void {
    const room = m.room;
    if (!room || m.away) return;
    // A player (not the host) who drops is held for a reconnect.
    if (room.hostId !== m.id && room.members.size > 1 && this.graceMs > 0) {
      m.away = setTimeout(() => {
        m.away = null;
        this.leave(m);
      }, this.graceMs);
      return;
    }
    this.leave(m);
  }

  private leave(m: Member): void {
    const room = m.room;
    if (!room || room.members.get(m.id) !== m) return;
    room.members.delete(m.id);
    room.sim?.onLeave(m.id);
    m.room = null;
    room.broadcast({ t: 'leave', id: m.id });
    const present = [...room.members.values()].filter((x) => !x.away);
    if (present.length === 0) {
      for (const x of room.members.values()) if (x.away) clearTimeout(x.away);
      this.rooms.delete(room.code);
      return;
    }
    if (room.hostId === m.id && !room.sim) {
      // Host migration: promote the longest-connected player still here.
      room.hostId = present[0].id;
      room.broadcast({ t: 'host', id: room.hostId });
    }
  }
}

import {
  MAX_ROOM_PLAYERS, PROTOCOL_VERSION, sanitizeLook, sanitizeName, sanitizeRoom, isAvatarState, isGameEvent,
  type ClientMessage, type PeerInfo, type ServerMessage,
} from '../shared/protocol';
import { sanitizeChat } from '../shared/emotes';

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
}

export class Room {
  readonly members = new Map<string, Member>();
  hostId = '';
  constructor(readonly code: string) {}

  broadcast(msg: ServerMessage, except?: string): void {
    for (const m of this.members.values()) if (m.id !== except) m.conn.send(msg);
  }
}

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Room registry: joins, host election, host migration and relay with
 * validation and per-connection rate limits (README §14.7, §14.9).
 */
export class RoomServer {
  readonly rooms = new Map<string, Room>();
  private nextId = 1;
  /** Messages per second allowed per connection (burst = 2x). */
  readonly rate = 60;

  connect(conn: Conn): Member {
    return { id: `p${this.nextId++}`, conn, info: { id: '', name: '', look: sanitizeLook(null) }, room: null, tokens: this.rate * 2, lastRefill: Date.now(), chatTimes: [] };
  }

  private newCode(): string {
    for (;;) {
      let c = '';
      for (let i = 0; i < 4; i++) c += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
      if (!this.rooms.has(c)) return c;
    }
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
        if (isAvatarState(msg.s)) room.broadcast({ t: 'state', id: m.id, s: msg.s }, m.id);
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
        }
        break;
      case 'ping':
        m.conn.send({ t: 'pong', n: Number(msg.n) || 0 });
        break;
      default:
        break;
    }
  }

  private join(m: Member, msg: Extract<ClientMessage, { t: 'hello' }>): void {
    if (msg.v !== PROTOCOL_VERSION) {
      m.conn.send({ t: 'error', message: 'Game version mismatch — please refresh.' });
      return;
    }
    let code = sanitizeRoom(msg.room);
    let room: Room | undefined;
    if (code) {
      room = this.rooms.get(code);
      if (!room) {
        m.conn.send({ t: 'error', message: `Room ${code} does not exist.` });
        return;
      }
    } else {
      code = this.newCode();
      room = new Room(code);
      this.rooms.set(code, room);
    }
    if (room.members.size >= MAX_ROOM_PLAYERS) {
      m.conn.send({ t: 'error', message: `Room ${code} is full.` });
      return;
    }
    m.info = { id: m.id, name: sanitizeName(msg.name), look: sanitizeLook(msg.look) };
    m.room = room;
    const peers = [...room.members.values()].map((x) => x.info);
    room.members.set(m.id, m);
    if (!room.hostId) room.hostId = m.id;
    m.conn.send({ t: 'welcome', id: m.id, room: code, host: room.hostId, peers });
    room.broadcast({ t: 'join', peer: m.info }, m.id);
  }

  disconnect(m: Member): void {
    const room = m.room;
    if (!room) return;
    room.members.delete(m.id);
    m.room = null;
    room.broadcast({ t: 'leave', id: m.id });
    if (room.members.size === 0) {
      this.rooms.delete(room.code);
      return;
    }
    if (room.hostId === m.id) {
      // Host migration: promote the longest-connected remaining player.
      room.hostId = room.members.keys().next().value as string;
      room.broadcast({ t: 'host', id: room.hostId });
    }
  }
}

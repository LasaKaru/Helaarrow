import {
  PROTOCOL_VERSION, type ClientMessage, type ServerMessage, type PlayerLook, type AvatarState, type GameEvent,
  type WorldSnapshot, type PeerInfo, type RoomMeta,
} from '../../shared/protocol';
import { native } from '../platform/Native';
import { SOCKET_OPEN, SteamSocket, type SocketLike } from './SteamSocket';

export interface NetHandlers {
  onWelcome(id: string, room: string, host: string, peers: PeerInfo[], resumed: boolean): void;
  /** The connection dropped and we are trying again (attempt 1..). */
  onReconnecting?(attempt: number): void;
  onJoin(peer: PeerInfo): void;
  onLeave(id: string): void;
  onHost(id: string): void;
  onState(id: string, s: AvatarState): void;
  onWorld(w: WorldSnapshot): void;
  onEvent(id: string, e: GameEvent): void;
  onClose(reason: string): void;
  onError(message: string): void;
}

/**
 * Thin WebSocket client for the room server. JSON over WebSocket keeps the
 * co-op phase simple and debuggable; the message layer is isolated here so
 * a WebTransport/binary transport (README §14.3) can replace it later.
 */
export class NetClient {
  private ws: SocketLike | null = null;
  id = '';
  room = '';
  hostId = '';
  ping = 0;
  private pingTimer = 0;
  private closedByUser = false;
  /** Session token from the server, used to reclaim our slot after a drop. */
  private token = '';
  private args: { name: string; look: PlayerLook; url?: string; meta?: RoomMeta } | null = null;
  private attempts = 0;
  private retryTimer = 0;
  /** True from the first welcome until close(). */
  private joined = false;
  reconnecting = false;

  constructor(private readonly handlers: NetHandlers) {}

  get connected(): boolean {
    return this.ws?.readyState === SOCKET_OPEN;
  }

  get isHost(): boolean {
    return this.id !== '' && this.id === this.hostId;
  }

  connect(room: string, name: string, look: PlayerLook, url?: string, meta?: RoomMeta): void {
    this.args = { name, look, url, meta };
    this.closedByUser = false;
    this.open(room);
  }

  private open(room: string): void {
    const a = this.args!;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const base = a.url ?? `${proto}//${location.host}/ws`;
    // The room code in the address too, so a load balancer in front of several servers can send everyone
    // in one room to the same server (its first letter names the server: docs/SECURITY-AUDIT.md).
    const target = room && !base.startsWith('steam:') ? `${base}${base.includes('?') ? '&' : '?'}room=${encodeURIComponent(room)}` : base;
    // "steam:<SteamID64>": a friend's game, reached through Steam's relay (L1).
    const bridge = native()?.steamNet;
    const ws: SocketLike = target.startsWith('steam:') && bridge ? new SteamSocket(bridge, target.slice(6)) : (new WebSocket(target) as unknown as SocketLike);
    this.ws = ws;
    ws.onopen = () => {
      this.send({ t: 'hello', v: PROTOCOL_VERSION, room, name: a.name, look: a.look, token: this.token || undefined, meta: a.meta });
      this.pingTimer = window.setInterval(() => this.send({ t: 'ping', n: performance.now() }), 2000);
    };
    ws.onmessage = (ev) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(ev.data)) as ServerMessage;
      } catch {
        return;
      }
      this.dispatch(msg);
    };
    ws.onerror = () => {
      if (!this.reconnecting) this.handlers.onError(target.startsWith('steam:') ? 'Could not reach your friend through Steam.' : 'Could not reach the game server.');
    };
    ws.onclose = () => {
      window.clearInterval(this.pingTimer);
      if (this.closedByUser || this.ws !== ws) return;
      // Dropped mid-game: retry with backoff (1, 2, 4, 8, 8 s), keeping our room and token.
      // A Steam link closed for a known reason (the host left) is over: no retries.
      if (this.joined && this.attempts < 5 && !(ws as SteamSocket).reason) {
        this.reconnecting = true;
        this.attempts++;
        this.handlers.onReconnecting?.(this.attempts);
        this.retryTimer = window.setTimeout(() => this.open(this.room), Math.min(8000, 1000 * 2 ** (this.attempts - 1)));
        return;
      }
      this.reconnecting = false;
      this.handlers.onClose((ws as SteamSocket).reason || 'Disconnected from the server.');
    };
  }

  private dispatch(msg: ServerMessage): void {
    switch (msg.t) {
      case 'welcome': {
        const resumed = this.reconnecting;
        this.id = msg.id;
        this.room = msg.room;
        this.hostId = msg.host;
        if (msg.token) this.token = msg.token;
        this.joined = true;
        this.reconnecting = false;
        this.attempts = 0;
        this.handlers.onWelcome(msg.id, msg.room, msg.host, msg.peers, resumed);
      }
        break;
      case 'join':
        this.handlers.onJoin(msg.peer);
        break;
      case 'leave':
        this.handlers.onLeave(msg.id);
        break;
      case 'host':
        this.hostId = msg.id;
        this.handlers.onHost(msg.id);
        break;
      case 'state':
        this.handlers.onState(msg.id, msg.s);
        break;
      case 'world':
        this.handlers.onWorld(msg.w);
        break;
      case 'ev':
        this.handlers.onEvent(msg.id, msg.e);
        break;
      case 'pong':
        this.ping = Math.round(performance.now() - msg.n);
        break;
      case 'error':
        this.handlers.onError(msg.message);
        break;
    }
  }

  send(msg: ClientMessage): void {
    if (this.ws?.readyState === SOCKET_OPEN) this.ws.send(JSON.stringify(msg));
  }

  sendState(s: AvatarState): void {
    this.send({ t: 'state', s });
  }

  sendWorld(w: WorldSnapshot): void {
    this.send({ t: 'world', w });
  }

  /** Host: keep the room's public listing current. */
  sendMeta(meta: RoomMeta): void {
    this.send({ t: 'meta', meta });
  }

  sendEvent(e: GameEvent): void {
    this.send({ t: 'ev', e });
  }

  close(): void {
    this.closedByUser = true;
    this.joined = false;
    this.reconnecting = false;
    window.clearTimeout(this.retryTimer);
    window.clearInterval(this.pingTimer);
    this.ws?.close();
    this.ws = null;
    this.id = '';
    this.hostId = '';
  }
}

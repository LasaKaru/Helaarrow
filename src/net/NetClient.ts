import {
  PROTOCOL_VERSION, type ClientMessage, type ServerMessage, type PlayerLook, type AvatarState, type GameEvent,
  type WorldSnapshot, type PeerInfo,
} from '../../shared/protocol';

export interface NetHandlers {
  onWelcome(id: string, room: string, host: string, peers: PeerInfo[]): void;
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
  private ws: WebSocket | null = null;
  id = '';
  room = '';
  hostId = '';
  ping = 0;
  private pingTimer = 0;
  private closedByUser = false;

  constructor(private readonly handlers: NetHandlers) {}

  get connected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  get isHost(): boolean {
    return this.id !== '' && this.id === this.hostId;
  }

  connect(room: string, name: string, look: PlayerLook, url?: string): void {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const target = url ?? `${proto}//${location.host}/ws`;
    this.closedByUser = false;
    const ws = new WebSocket(target);
    this.ws = ws;
    ws.onopen = () => {
      this.send({ t: 'hello', v: PROTOCOL_VERSION, room, name, look });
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
    ws.onerror = () => this.handlers.onError('Could not reach the game server.');
    ws.onclose = () => {
      window.clearInterval(this.pingTimer);
      if (!this.closedByUser) this.handlers.onClose('Disconnected from the server.');
    };
  }

  private dispatch(msg: ServerMessage): void {
    switch (msg.t) {
      case 'welcome':
        this.id = msg.id;
        this.room = msg.room;
        this.hostId = msg.host;
        this.handlers.onWelcome(msg.id, msg.room, msg.host, msg.peers);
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
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  sendState(s: AvatarState): void {
    this.send({ t: 'state', s });
  }

  sendWorld(w: WorldSnapshot): void {
    this.send({ t: 'world', w });
  }

  sendEvent(e: GameEvent): void {
    this.send({ t: 'ev', e });
  }

  close(): void {
    this.closedByUser = true;
    window.clearInterval(this.pingTimer);
    this.ws?.close();
    this.ws = null;
    this.id = '';
    this.hostId = '';
  }
}

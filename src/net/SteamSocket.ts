import type { SteamNetBridge } from '../platform/Native';

/** The part of the WebSocket API NetClient uses, so a Steam link can stand in for one. */
export interface SocketLike {
  readonly readyState: number;
  onopen: (() => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
  send(text: string): void;
  close(): void;
}

export const SOCKET_OPEN = 1;
const CLOSED = 3;

/**
 * Steam relay co-op, friend side (L1): talks to a friend's room server over
 * Steam P2P through the desktop shell, with the same events as a WebSocket.
 * Only one Steam link is open at a time.
 */
export class SteamSocket implements SocketLike {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  /** Why the link closed, when the shell said (shown instead of the generic message). */
  reason = '';
  private readonly off: (() => void)[] = [];

  constructor(private readonly bridge: SteamNetBridge, host: string) {
    this.off.push(bridge.on('steamnet:data', (text) => {
      if (this.readyState === SOCKET_OPEN) this.onmessage?.({ data: text });
    }));
    this.off.push(bridge.on('steamnet:closed', (reason) => this.finish(reason)));
    void bridge.open(host).then((ok) => {
      if (this.readyState !== 0) return;
      if (!ok) {
        this.onerror?.();
        this.finish('');
        return;
      }
      this.readyState = SOCKET_OPEN;
      this.onopen?.();
    }, () => {
      this.onerror?.();
      this.finish('');
    });
  }

  send(text: string): void {
    if (this.readyState === SOCKET_OPEN) this.bridge.send(text);
  }

  close(): void {
    if (this.readyState === CLOSED) return;
    this.bridge.close();
    this.finish('');
  }

  private finish(reason: string): void {
    if (this.readyState === CLOSED) return;
    this.readyState = CLOSED;
    this.reason = reason;
    for (const f of this.off) f();
    this.off.length = 0;
    this.onclose?.();
  }
}

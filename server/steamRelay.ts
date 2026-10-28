import type { ServerMessage } from '../shared/protocol';
import { MAX_MESSAGE_BYTES } from '../shared/protocol';
import type { Conn } from './rooms';

/**
 * Steam relay co-op, host side (L1). Friends reach the host's own room
 * server through Steam's P2P relay (Steam Datagram Relay) instead of a
 * public game server: each friend's packets arrive here and are fed to
 * the room server as one more connection, exactly like a WebSocket.
 *
 * The wire format is the room protocol's JSON, one message per packet,
 * plus one control message: `{"t":"_bye"}` (the other side is leaving).
 * Pure: Steam itself is behind `RelayNet`, so this is unit-testable.
 */

/** A friend's line into the room server (the shape `startServer().attach` returns). */
export interface RelayLink {
  receive(raw: unknown): void;
  close(): void;
}

export interface RelayNet {
  /** Send one packet to a Steam user (reliable). False if Steam refused it. */
  send(peer: string, text: string): boolean;
}

/** Seconds of silence before a friend counts as gone (clients ping every 2 s). */
export const RELAY_TIMEOUT = 20;
export const BYE = '{"t":"_bye"}';

interface Peer {
  link: RelayLink;
  last: number;
}

export class SteamRelayHost {
  private readonly peers = new Map<string, Peer>();
  private closed = false;

  /**
   * @param attach  opens a connection on the room server for a friend
   * @param allowed whether a Steam user may talk to us (members of our lobby only)
   */
  constructor(
    private readonly net: RelayNet,
    private readonly attach: (conn: Conn) => RelayLink,
    private readonly allowed: (peer: string) => boolean,
  ) {}

  get size(): number {
    return this.peers.size;
  }

  has(peer: string): boolean {
    return this.peers.has(peer);
  }

  /** A packet from a friend. Returns false when it was ignored. */
  receive(peer: string, text: string, now: number): boolean {
    if (this.closed || typeof text !== 'string' || text.length > MAX_MESSAGE_BYTES) return false;
    if (text === BYE) {
      this.drop(peer, false);
      return true;
    }
    let p = this.peers.get(peer);
    if (!p) {
      if (!this.allowed(peer)) return false;
      const link = this.attach({
        send: (msg: ServerMessage) => {
          this.net.send(peer, JSON.stringify(msg));
        },
        // The room server closing us (a bad version, a full room) ends the friend's session too.
        close: () => this.drop(peer, true),
      });
      p = { link, last: now };
      this.peers.set(peer, p);
    }
    p.last = now;
    let msg: unknown;
    try {
      msg = JSON.parse(text);
    } catch {
      return false;
    }
    p.link.receive(msg);
    return true;
  }

  /** Drop friends that went silent (crashed, lost their connection). */
  tick(now: number): string[] {
    const gone: string[] = [];
    for (const [peer, p] of this.peers) if (now - p.last > RELAY_TIMEOUT) gone.push(peer);
    for (const peer of gone) this.drop(peer, false);
    return gone;
  }

  /** A friend left (or the lobby says so). `tell`: send them a goodbye first. */
  drop(peer: string, tell: boolean): void {
    const p = this.peers.get(peer);
    if (!p) return;
    this.peers.delete(peer);
    if (tell) this.net.send(peer, BYE);
    p.link.close();
  }

  /** The host stops hosting: everyone is told and let go. */
  close(): void {
    for (const peer of [...this.peers.keys()]) this.drop(peer, true);
    this.closed = true;
  }
}

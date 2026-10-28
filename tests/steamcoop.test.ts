import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import { RoomServer, type Conn } from '../server/rooms';
import { BYE, RELAY_TIMEOUT, SteamRelayHost, type RelayLink } from '../server/steamRelay';
import { DEFAULT_LOOK, PROTOCOL_VERSION, type ServerMessage } from '../shared/protocol';

// L1: co-op with Steam friends through Steam's relay, no game server of our own.

const require = createRequire(import.meta.url);
const { createSteamNet, lobbyFromArgs } = require('../desktop/steamnet.cjs');
type Net = { send(peer: string, text: string): boolean };

const hello = (room = '', name = 'A') => JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, room, name, look: DEFAULT_LOOK });
const state = JSON.stringify({ t: 'state', s: { p: [1, 2, 3], y: 0, ap: 0, sp: 0, f: 1, d: 0, i: 0, h: 100 } });

/** The room server the way startServer().attach exposes it. */
function roomServer(): { rs: RoomServer; attach: (c: Conn) => RelayLink } {
  const rs = new RoomServer();
  return { rs, attach: (conn) => {
    const m = rs.connect(conn);
    return { receive: (raw) => rs.handle(m, raw), close: () => rs.disconnect(m) };
  } };
}

describe('Steam relay, host side (L1)', () => {
  it('a friend over Steam joins the host’s room and trades state with the host', () => {
    const { rs, attach } = roomServer();
    // The host plays on its own room server, as always.
    const hostInbox: ServerMessage[] = [];
    const hostMember = rs.connect({ send: (m) => hostInbox.push(m), close: () => undefined });
    rs.handle(hostMember, JSON.parse(hello('', 'Host')));
    const welcome = hostInbox[0] as Extract<ServerMessage, { t: 'welcome' }>;
    expect(welcome.t).toBe('welcome');

    const sent: [string, string][] = [];
    const relay = new SteamRelayHost({ send: (peer, text) => (sent.push([peer, text]), true) }, attach, (peer) => peer === '7656119800000001');
    expect(relay.receive('7656119800000001', hello(welcome.room, 'Friend'), 0)).toBe(true);
    const toFriend = sent.map(([, t]) => JSON.parse(t) as ServerMessage);
    expect(toFriend[0]).toMatchObject({ t: 'welcome', room: welcome.room, host: hostMember.id });
    expect(hostInbox.some((m) => m.t === 'join')).toBe(true);

    relay.receive('7656119800000001', state, 1);
    expect(hostInbox.some((m) => m.t === 'state')).toBe(true);
    rs.handle(hostMember, JSON.parse(state));
    expect(sent.map(([, t]) => JSON.parse(t).t)).toContain('state');
  });

  it('only lobby members get in; goodbyes, silence and closing let friends go', () => {
    const { rs, attach } = roomServer();
    const hostInbox: ServerMessage[] = [];
    const hostMember = rs.connect({ send: (m) => hostInbox.push(m), close: () => undefined });
    rs.handle(hostMember, JSON.parse(hello()));
    const room = (hostInbox[0] as Extract<ServerMessage, { t: 'welcome' }>).room;
    const sent: [string, string][] = [];
    const relay = new SteamRelayHost({ send: (p, t) => (sent.push([p, t]), true) }, attach, (p) => p !== 'stranger');

    expect(relay.receive('stranger', hello(room), 0)).toBe(false);
    expect(relay.size).toBe(0);

    relay.receive('a', hello(room, 'A'), 0);
    relay.receive('b', hello(room, 'B'), 0);
    expect(relay.size).toBe(2);
    relay.receive('a', BYE, 1);
    expect(relay.has('a')).toBe(false);

    // B goes quiet (crashed): dropped after the timeout.
    expect(relay.tick(RELAY_TIMEOUT - 1)).toEqual([]);
    expect(relay.tick(RELAY_TIMEOUT + 1)).toEqual(['b']);

    relay.receive('c', hello(room, 'C'), 30);
    relay.close();
    expect(sent.filter(([p, t]) => p === 'c' && t === BYE)).toHaveLength(1);
    expect(relay.receive('c', hello(room, 'C'), 31)).toBe(false);
  });
});

/** A stand-in for the steamworks.js API: lobbies, P2P packets and callbacks. */
function fakeSteam() {
  const callbacks = new Map<number, (v: unknown) => void>();
  const queue: { data: Buffer; size: number; steamId: { steamId64: bigint } }[] = [];
  const sent: { to: string; text: string }[] = [];
  const accepted: string[] = [];
  const presence: Record<string, string | null> = {};
  const lobbyData: Record<string, string> = {};
  let members = ['100000001'];
  let joinData: Record<string, string> = { room: 'ABCD', v: String(PROTOCOL_VERSION), name: 'Nimal', mode: 'endless', zone: '3' };
  const lobby = {
    id: 999000111n,
    getMembers: () => members.map((m) => ({ steamId64: BigInt(m) })),
    mergeFullData: (d: Record<string, string>) => (Object.assign(lobbyData, d), true),
    setJoinable: () => true,
    openInviteDialog: vi.fn(),
    leave: vi.fn(),
    getOwner: () => ({ steamId64: 555000555n }),
    getFullData: () => joinData,
  };
  const client = {
    matchmaking: { createLobby: vi.fn(async () => lobby), joinLobby: vi.fn(async () => lobby) },
    networking: {
      sendP2PPacket: (id: bigint, _t: number, data: Buffer) => (sent.push({ to: String(id), text: data.toString('utf8') }), true),
      isP2PPacketAvailable: () => queue[0]?.size ?? 0,
      readP2PPacket: () => queue.shift()!,
      acceptP2PSession: (id: bigint) => accepted.push(String(id)),
    },
    localplayer: { getName: () => 'Host', setRichPresence: (k: string, v?: string | null) => { presence[k] = v ?? null; } },
    callback: { register: (cb: number, fn: (v: unknown) => void) => (callbacks.set(cb, fn), { disconnect: () => undefined }) },
  };
  return {
    client, lobby, sent, accepted, presence, lobbyData,
    fire: (cb: number, v: unknown) => callbacks.get(cb)?.(v),
    packet: (from: string, text: string) => {
      const data = Buffer.from(text, 'utf8');
      queue.push({ data, size: data.length, steamId: { steamId64: BigInt(from) } });
    },
    setMembers: (m: string[]) => { members = m; },
    setJoinData: (d: Record<string, string>) => { joinData = d; },
  };
}

describe('Steam relay, desktop bridge (L1)', () => {
  it('hosts on a friends-only lobby and routes members’ packets into the room server', async () => {
    const steam = fakeSteam();
    const { rs, attach } = roomServer();
    const hostInbox: ServerMessage[] = [];
    const hostMember = rs.connect({ send: (m) => hostInbox.push(m), close: () => undefined });
    rs.handle(hostMember, JSON.parse(hello()));
    const room = (hostInbox[0] as Extract<ServerMessage, { t: 'welcome' }>).room;

    let t = 0;
    const net = createSteamNet({ client: steam.client, protocol: PROTOCOL_VERSION, relayFor: (n: Net, allowed: (p: string) => boolean) => new SteamRelayHost(n, attach, allowed), toPage: () => undefined, now: () => t });
    const r = await net.host(room, { mode: 'campaign', zone: 0 });
    expect(r).toEqual({ ok: true, lobby: '999000111' });
    expect(steam.client.matchmaking.createLobby).toHaveBeenCalledWith(1, 4);
    expect(steam.lobbyData).toMatchObject({ room, v: String(PROTOCOL_VERSION), name: 'Host' });
    expect(steam.presence.connect).toBe('+connect_lobby 999000111');
    expect(net.invite()).toBe(true);
    expect(steam.lobby.openInviteDialog).toHaveBeenCalled();

    // A lobby member asks for a P2P session: accepted. A stranger: refused.
    steam.setMembers(['100000001', '200000002']);
    steam.fire(6, { remote: 200000002n });
    steam.fire(6, { remote: 300000003n });
    expect(steam.accepted).toEqual(['200000002']);

    steam.packet('200000002', hello(room, 'Friend'));
    steam.packet('300000003', hello(room, 'Stranger'));
    net.pump();
    expect(rs.rooms.get(room)?.members.size).toBe(2);
    expect(steam.sent.find((s) => s.to === '200000002' && JSON.parse(s.text).t === 'welcome')).toBeTruthy();
    expect(steam.sent.some((s) => s.to === '300000003')).toBe(false);

    // The friend leaves the lobby: their slot is held for a reconnect, then freed.
    steam.fire(5, { lobby: 999000111n, user_changed: 200000002n, member_state_change: 1 });
    t = 100;
    net.stopHost();
    expect(steam.lobby.leave).toHaveBeenCalled();
    expect(steam.presence.connect).toBeNull();
    expect(net.role).toBeNull();
  });

  it('joins a friend: an invite becomes a join for the page, then packets flow both ways', async () => {
    const steam = fakeSteam();
    const page: [string, unknown][] = [];
    let t = 0;
    const net = createSteamNet({ client: steam.client, protocol: PROTOCOL_VERSION, relayFor: () => { throw new Error('not hosting'); }, toPage: (c: string, p: unknown) => page.push([c, p]), now: () => t });

    // Launched from an invite before the page was ready: kept until it asks.
    await net.joinLobby('999000111');
    expect(page).toEqual([]);
    expect(net.takePending()).toEqual({ lobby: '999000111', room: 'ABCD', host: '555000555', hostName: 'Nimal', mode: 'endless', zone: 3 });
    expect(net.takePending()).toBeNull();
    // Once the page is listening, an invite goes straight to it.
    steam.fire(8, { lobby_steam_id: 999000111n, friend_steam_id: 555000555n });
    await Promise.resolve();
    await Promise.resolve();
    expect(page.at(-1)?.[0]).toBe('steamnet:join');

    expect(net.open('555000555')).toBe(true);
    expect(net.send(hello('ABCD', 'Me'))).toBe(true);
    expect(steam.sent.at(-1)).toEqual({ to: '555000555', text: hello('ABCD', 'Me') });
    steam.packet('555000555', '{"t":"pong","n":1}');
    steam.packet('100000009', '{"t":"pong","n":2}');
    net.pump();
    expect(page.filter(([c]) => c === 'steamnet:data').map(([, p]) => p)).toEqual(['{"t":"pong","n":1}']);

    // The host stops: the page hears why.
    steam.packet('555000555', BYE);
    net.pump();
    expect(page.at(-1)).toEqual(['steamnet:closed', 'Your friend stopped hosting.']);
    expect(net.role).toBeNull();

    // A silent host times out.
    net.open('555000555');
    t = 25;
    net.pump();
    expect(page.at(-1)).toEqual(['steamnet:closed', 'Lost the connection to your friend.']);
  });

  it('refuses a friend on another version, and reads +connect_lobby', async () => {
    const steam = fakeSteam();
    const page: [string, unknown][] = [];
    const net = createSteamNet({ client: steam.client, protocol: PROTOCOL_VERSION, relayFor: () => { throw new Error('x'); }, toPage: (c: string, p: unknown) => page.push([c, p]) });
    net.takePending();
    steam.setJoinData({ room: 'ABCD', v: String(PROTOCOL_VERSION + 1) });
    expect(await net.joinLobby('999000111')).toBeNull();
    expect(String(page.at(-1)?.[1])).toContain('different version');
    expect(lobbyFromArgs(['HELARROW.exe', '+connect_lobby', '109775241234567890'])).toBe('109775241234567890');
    expect(lobbyFromArgs(['HELARROW.exe', '+connect_lobby', 'x; rm'])).toBeNull();
    expect(lobbyFromArgs(['HELARROW.exe'])).toBeNull();
  });
});

describe('Steam relay, game side (L1)', () => {
  const listeners = new Map<string, (p: unknown) => void>();
  const bridge = {
    available: async () => true,
    host: async () => ({ ok: true }),
    invite: async () => true,
    stopHost: async () => undefined,
    open: vi.fn(async () => true),
    pending: async () => null,
    send: vi.fn(),
    close: vi.fn(),
    on: (channel: string, cb: (p: unknown) => void) => { listeners.set(channel, cb); return () => listeners.delete(channel); },
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    listeners.clear();
  });

  it('NetClient talks to a friend through Steam like it would over a WebSocket', async () => {
    vi.stubGlobal('window', { helarrowNative: { platform: 'desktop', steamNet: bridge }, setInterval: () => 0, clearInterval: () => undefined, setTimeout: () => 0, clearTimeout: () => undefined });
    vi.stubGlobal('location', { protocol: 'http:', host: 'x' });
    const { NetClient } = await import('../src/net/NetClient');
    const events: string[] = [];
    let closed = '';
    const nc = new NetClient({
      onWelcome: (id, room) => events.push(`welcome ${id} ${room}`),
      onJoin: () => undefined, onLeave: () => undefined, onHost: () => undefined, onState: () => undefined,
      onWorld: () => undefined, onEvent: () => undefined, onClose: (r) => { closed = r; }, onError: (m) => events.push(`error ${m}`),
    });
    nc.connect('ABCD', 'Me', DEFAULT_LOOK, 'steam:555000555');
    await Promise.resolve();
    await Promise.resolve();
    expect(bridge.open).toHaveBeenCalledWith('555000555');
    expect(nc.connected).toBe(true);
    expect(JSON.parse(bridge.send.mock.calls[0][0])).toMatchObject({ t: 'hello', room: 'ABCD', name: 'Me' });

    listeners.get('steamnet:data')!(JSON.stringify({ t: 'welcome', id: 'p2', room: 'ABCD', host: 'p1', peers: [], token: 'tok' }));
    expect(events).toEqual(['welcome p2 ABCD']);

    // The host leaves: the reason reaches the game and nothing retries.
    listeners.get('steamnet:closed')!('Your friend stopped hosting.');
    expect(closed).toBe('Your friend stopped hosting.');
    expect(nc.reconnecting).toBe(false);
  });
});

describe('Steam relay through the real server (L1)', () => {
  it('startServer().attach opens a room-server connection a Steam friend can use', async () => {
    const os = await import('node:os');
    const path = await import('node:path');
    const fs = await import('node:fs');
    const { startServer } = await import('../server/app');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'helarrow-steam-'));
    const srv = await startServer({ port: 0, root: dir, dataDir: dir, host: '127.0.0.1', dedicated: false });
    try {
      const inbox: ServerMessage[] = [];
      const hostLink = srv.attach({ send: (m) => inbox.push(m), close: () => undefined });
      hostLink.receive(JSON.parse(hello('', 'Host')));
      const room = (inbox[0] as Extract<ServerMessage, { t: 'welcome' }>).room;
      const sent: string[] = [];
      const relay = new SteamRelayHost({ send: (_p, t) => (sent.push(t), true) }, srv.attach, () => true);
      relay.receive('42', hello(room, 'Friend'), 0);
      expect(JSON.parse(sent[0])).toMatchObject({ t: 'welcome', room });
      expect(inbox.some((m) => m.t === 'join')).toBe(true);
      relay.close();
    } finally {
      srv.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

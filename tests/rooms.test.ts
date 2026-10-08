import { describe, expect, it } from 'vitest';
import { RoomServer, type Conn } from '../server/rooms';
import { DEFAULT_LOOK, PROTOCOL_VERSION, type ServerMessage } from '../shared/protocol';

function fakeConn(): Conn & { inbox: ServerMessage[] } {
  const inbox: ServerMessage[] = [];
  return { inbox, send: (m) => inbox.push(m), close: () => undefined };
}

const hello = (room = '') => ({ t: 'hello', v: PROTOCOL_VERSION, room, name: 'A', look: DEFAULT_LOOK });

describe('RoomServer', () => {
  it('creates a room, elects the first player host and relays state', () => {
    const rs = new RoomServer();
    const a = fakeConn(), b = fakeConn();
    const ma = rs.connect(a), mb = rs.connect(b);
    rs.handle(ma, hello());
    const welcome = a.inbox[0];
    expect(welcome.t).toBe('welcome');
    if (welcome.t !== 'welcome') return;
    expect(welcome.host).toBe(ma.id);
    rs.handle(mb, hello(welcome.room));
    expect(b.inbox[0].t).toBe('welcome');
    expect(a.inbox.some((m) => m.t === 'join')).toBe(true);
    rs.handle(mb, { t: 'state', s: { p: [0, 0, 0], y: 0, ap: 0, sp: 0, f: 1, d: 0, i: 0, h: 100 } });
    expect(a.inbox.some((m) => m.t === 'state')).toBe(true);
  });

  it('only the host may publish world snapshots', () => {
    const rs = new RoomServer();
    const a = fakeConn(), b = fakeConn();
    const ma = rs.connect(a), mb = rs.connect(b);
    rs.handle(ma, hello());
    const code = (a.inbox[0] as Extract<ServerMessage, { t: 'welcome' }>).room;
    rs.handle(mb, hello(code));
    const world = { t: 'world', w: { enemies: [], sites: [], kills: 0, boss: 0, phase: 'explore', mode: 'campaign' } };
    rs.handle(mb, world);
    expect(a.inbox.some((m) => m.t === 'world')).toBe(false);
    rs.handle(ma, world);
    expect(b.inbox.some((m) => m.t === 'world')).toBe(true);
  });

  it('migrates the host when the host leaves and deletes empty rooms', () => {
    const rs = new RoomServer();
    const a = fakeConn(), b = fakeConn();
    const ma = rs.connect(a), mb = rs.connect(b);
    rs.handle(ma, hello());
    const code = (a.inbox[0] as Extract<ServerMessage, { t: 'welcome' }>).room;
    rs.handle(mb, hello(code));
    rs.disconnect(ma);
    expect(b.inbox.some((m) => m.t === 'host' && m.id === mb.id)).toBe(true);
    rs.disconnect(mb);
    expect(rs.rooms.size).toBe(0);
  });

  it('rejects unknown rooms, full rooms and bad versions', () => {
    const rs = new RoomServer();
    const x = fakeConn();
    rs.handle(rs.connect(x), hello('ZZZZ'));
    expect(x.inbox[0].t).toBe('error');
    const v = fakeConn();
    rs.handle(rs.connect(v), { ...hello(), v: 999 });
    expect(v.inbox[0].t).toBe('error');
    const conns = Array.from({ length: 5 }, fakeConn);
    const ms = conns.map((c) => rs.connect(c));
    rs.handle(ms[0], hello());
    const code = (conns[0].inbox[0] as Extract<ServerMessage, { t: 'welcome' }>).room;
    for (let i = 1; i < 5; i++) rs.handle(ms[i], hello(code));
    expect(conns[4].inbox[0].t).toBe('error');
  });

  it('rate-limits floods', () => {
    const rs = new RoomServer();
    const a = fakeConn(), b = fakeConn();
    const ma = rs.connect(a), mb = rs.connect(b);
    rs.handle(ma, hello());
    const code = (a.inbox[0] as Extract<ServerMessage, { t: 'welcome' }>).room;
    rs.handle(mb, hello(code));
    const before = a.inbox.length;
    for (let i = 0; i < 1000; i++) rs.handle(mb, { t: 'ev', e: { k: 'emote', e: 0 } });
    const relayed = a.inbox.length - before;
    expect(relayed).toBeLessThan(200);
    expect(relayed).toBeGreaterThan(50);
  });

  it('limits chat to a few lines per window and sanitises it', () => {
    const rs = new RoomServer();
    const a = fakeConn(), b = fakeConn();
    const ma = rs.connect(a), mb = rs.connect(b);
    rs.handle(ma, hello());
    const code = (a.inbox[0] as Extract<ServerMessage, { t: 'welcome' }>).room;
    rs.handle(mb, hello(code));
    const before = a.inbox.length;
    for (let i = 0; i < 20; i++) rs.handle(mb, { t: 'ev', e: { k: 'chat', text: `hi\u0007  there ${i}` } });
    const got = a.inbox.slice(before) as Extract<ServerMessage, { t: 'ev' }>[];
    expect(got.length).toBe(5);
    expect(got[0].e).toEqual({ k: 'chat', text: 'hi there 0' });
  });
});

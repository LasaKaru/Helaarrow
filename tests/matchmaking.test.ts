import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomServer, type Conn } from '../server/rooms';
import { DEFAULT_LOOK, PROTOCOL_VERSION, type ServerMessage } from '../shared/protocol';

function fakeConn(): Conn & { inbox: ServerMessage[] } {
  const inbox: ServerMessage[] = [];
  return { inbox, send: (m) => inbox.push(m), close: () => undefined };
}
const hello = (room = '', extra: Record<string, unknown> = {}) => ({ t: 'hello', v: PROTOCOL_VERSION, room, name: 'A', look: DEFAULT_LOOK, ...extra });
const welcomeOf = (c: { inbox: ServerMessage[] }) => c.inbox.find((m) => m.t === 'welcome') as Extract<ServerMessage, { t: 'welcome' }>;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('server browser and quick match', () => {
  it('lists only public rooms with space and matches by mode', () => {
    const rs = new RoomServer();
    const a = fakeConn(), b = fakeConn(), c = fakeConn();
    rs.handle(rs.connect(a), hello('', { meta: { mode: 'war', zone: 1, pub: true } }));
    rs.handle(rs.connect(b), hello('', { meta: { mode: 'campaign', zone: 0, pub: false } }));
    const war = welcomeOf(a).room;
    rs.handle(rs.connect(c), hello(war));
    expect(rs.list()).toEqual([{ code: war, host: 'A', mode: 'war', zone: 1, players: 2, max: 4 }]);
    expect(rs.match('war')).toBe(war);
    expect(rs.match('campaign')).toBeNull();
  });

  it('only the host can change the listing', () => {
    const rs = new RoomServer();
    const a = fakeConn(), b = fakeConn();
    const ma = rs.connect(a), mb = rs.connect(b);
    rs.handle(ma, hello());
    rs.handle(mb, hello(welcomeOf(a).room));
    rs.handle(mb, { t: 'meta', meta: { mode: 'endless', zone: 2, pub: true } });
    expect(rs.list()).toEqual([]);
    rs.handle(ma, { t: 'meta', meta: { mode: 'endless', zone: 2, pub: true } });
    expect(rs.list()[0]).toMatchObject({ mode: 'endless', zone: 2 });
  });
});

describe('reconnect', () => {
  it('holds a dropped player’s slot and gives it back with the token', () => {
    const rs = new RoomServer();
    const a = fakeConn(), b = fakeConn(), b2 = fakeConn();
    const ma = rs.connect(a), mb = rs.connect(b);
    rs.handle(ma, hello());
    const room = welcomeOf(a).room;
    rs.handle(mb, hello(room));
    const wb = welcomeOf(b);
    rs.disconnect(mb);
    vi.advanceTimersByTime(5000);
    expect(a.inbox.some((m) => m.t === 'leave')).toBe(false);
    const mb2 = rs.connect(b2);
    rs.handle(mb2, hello(room, { token: wb.token }));
    const w2 = welcomeOf(b2);
    expect(w2.id).toBe(wb.id);
    expect(w2.resumed).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(a.inbox.some((m) => m.t === 'leave')).toBe(false);
  });

  it('lets the slot go after the grace period, and the host never waits', () => {
    const rs = new RoomServer();
    const a = fakeConn(), b = fakeConn();
    const ma = rs.connect(a), mb = rs.connect(b);
    rs.handle(ma, hello());
    rs.handle(mb, hello(welcomeOf(a).room));
    rs.disconnect(mb);
    vi.advanceTimersByTime(rs.graceMs + 1);
    expect(a.inbox.some((m) => m.t === 'leave')).toBe(true);
    const c = fakeConn(), mc = rs.connect(c);
    rs.handle(mc, hello(welcomeOf(a).room));
    rs.disconnect(ma);
    expect(c.inbox.some((m) => m.t === 'host' && m.id === mc.id)).toBe(true);
  });
});

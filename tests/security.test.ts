import { afterEach, describe, expect, it } from 'vitest';
import { adminAllowed, clientIp, ipMatches, originAllowed, RateLimiter, safeEqual, sameSite, securityHeaders } from '../server/security';
import { RoomServer, ROOM_LIMITS, instancePrefix, type Conn } from '../server/rooms';
import { parseSubmit } from '../shared/challenges';
import { isGameEvent, PROTOCOL_VERSION, sanitizeRoom, type ServerMessage } from '../shared/protocol';
import { ClanStore } from '../shared/clans';

const req = (remoteAddress: string, headers: Record<string, string> = {}) => ({ socket: { remoteAddress }, headers }) as never;
const env = { ...process.env };
afterEach(() => { process.env = { ...env }; });

describe('security audit: client addresses behind a load balancer', () => {
  it('ignores a forwarded address unless the proxy is trusted', () => {
    delete process.env.TRUST_PROXY;
    expect(clientIp(req('203.0.113.5', { 'x-forwarded-for': '1.2.3.4' }))).toBe('203.0.113.5');
  });
  it('takes the rightmost untrusted address from a trusted proxy, so a client cannot spoof it', () => {
    process.env.TRUST_PROXY = '10.0.0.0/8';
    expect(clientIp(req('10.0.0.7', { 'x-forwarded-for': '1.2.3.4, 198.51.100.9' }))).toBe('198.51.100.9');
    expect(clientIp(req('::ffff:10.0.0.7', { 'x-forwarded-for': '198.51.100.9' }))).toBe('198.51.100.9');
    expect(clientIp(req('203.0.113.5', { 'x-forwarded-for': '198.51.100.9' }))).toBe('203.0.113.5');
  });
  it('matches addresses and ranges', () => {
    expect(ipMatches('192.168.4.2', '192.168.0.0/16')).toBe(true);
    expect(ipMatches('192.169.4.2', '192.168.0.0/16')).toBe(false);
    expect(ipMatches('::1', '::1')).toBe(true);
    expect(ipMatches('fd12::1', 'fc00::/7')).toBe(true);
  });
});

describe('security audit: admin access', () => {
  const url = (q = '') => new URL(`http://x/admin/crashes${q}`);
  it('needs the key, from a header or the link, compared in constant time', () => {
    expect(adminAllowed(req('203.0.113.5'), url(), 'k3y')).toBe(false);
    expect(adminAllowed(req('203.0.113.5'), url('?key=nope'), 'k3y')).toBe(false);
    expect(adminAllowed(req('203.0.113.5'), url('?key=k3y'), 'k3y')).toBe(true);
    expect(adminAllowed(req('203.0.113.5', { authorization: 'Bearer k3y' }), url(), 'k3y')).toBe(true);
    expect(adminAllowed(req('203.0.113.5', { 'x-admin-key': 'k3y' }), url(), 'k3y')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
  });
  it('without a key: this machine only, never through a proxy (a load balancer on the same host looks local)', () => {
    expect(adminAllowed(req('127.0.0.1'), url(), '')).toBe(true);
    expect(adminAllowed(req('127.0.0.1', { 'x-forwarded-for': '203.0.113.5' }), url(), '')).toBe(false);
    expect(adminAllowed(req('203.0.113.5'), url(), '')).toBe(false);
    process.env.ADMIN_LOCAL = '0';
    expect(adminAllowed(req('127.0.0.1'), url(), '')).toBe(false);
  });
  it('refuses a cross-site form post (CSRF)', () => {
    expect(sameSite(req('1.1.1.1', { host: 'game.example', origin: 'https://evil.example' }))).toBe(false);
    expect(sameSite(req('1.1.1.1', { host: 'game.example', origin: 'https://game.example' }))).toBe(true);
    expect(sameSite(req('1.1.1.1', { host: 'game.example', origin: 'null' }))).toBe(false);
  });
});

describe('security audit: headers, origins and rate limits', () => {
  it('sends the hardening headers, and the CSP on pages', () => {
    const h = securityHeaders(true);
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['content-security-policy']).toContain("script-src 'self'");
    expect(h['content-security-policy']).toContain("object-src 'none'");
    expect(h['content-security-policy']).toContain("frame-ancestors 'self'");
    expect(securityHeaders(false)['content-security-policy']).toBeUndefined();
  });
  it("lets the model loader read a model's packed textures (blob: for fetch and images)", () => {
    const csp = securityHeaders(true)['content-security-policy'];
    const dir = (name: string): string[] => csp.split(';').map((d) => d.trim().split(/\s+/)).find((d) => d[0] === name)?.slice(1) ?? [];
    // Without these every model drew white in the desktop build (its textures never loaded).
    expect(dir('connect-src')).toContain('blob:');
    expect(dir('img-src')).toContain('blob:');
  });
  it('limits per key, and forgets the oldest keys first', () => {
    let t = 0;
    const r = new RateLimiter(2, 1000, 3, () => t);
    expect([r.allow('a'), r.allow('a'), r.allow('a')]).toEqual([true, true, false]);
    t = 1500;
    expect(r.allow('a')).toBe(true);
  });
  it('accepts any origin unless a list is set', () => {
    expect(originAllowed('https://evil.example', '')).toBe(true);
    expect(originAllowed('https://evil.example', 'https://helarrow.game')).toBe(false);
    expect(originAllowed('https://helarrow.game', 'https://helarrow.game')).toBe(true);
  });
});

describe('security audit: co-op rooms', () => {
  const conn = (): Conn & { msgs: ServerMessage[]; closed: boolean } => {
    const c = { msgs: [] as ServerMessage[], closed: false, send: (m: ServerMessage) => c.msgs.push(m), close: () => { c.closed = true; } };
    return c;
  };
  it('closes a connection that keeps guessing room codes', () => {
    const rs = new RoomServer();
    const c = conn();
    const m = rs.connect(c);
    for (let i = 0; i < ROOM_LIMITS.misses; i++) rs.handle(m, { t: 'hello', v: PROTOCOL_VERSION, room: `ZZ${i}Q`, name: 'x' });
    expect(c.closed).toBe(true);
  });
  it('caps rooms one address can create, and the server-simulated ones', () => {
    const rs = new RoomServer();
    const made: boolean[] = [];
    for (let i = 0; i < ROOM_LIMITS.createsPerMinute + 3; i++) {
      const c = conn();
      const m = rs.connect(c);
      m.ip = '203.0.113.5';
      rs.handle(m, { t: 'hello', v: PROTOCOL_VERSION, name: 'x' });
      made.push(c.msgs.some((x) => x.t === 'welcome'));
    }
    expect(made.filter(Boolean)).toHaveLength(ROOM_LIMITS.createsPerMinute);
    for (const r of rs.rooms.values()) r.sim = null;
  });
  it('makes codes from a secure random source, with the server letter in front when load balanced', () => {
    process.env.INSTANCE = 'b';
    expect(instancePrefix()).toBe('B');
    const rs = new RoomServer();
    const c = conn();
    rs.handle(rs.connect(c), { t: 'hello', v: PROTOCOL_VERSION, name: 'x' });
    const w = c.msgs.find((x) => x.t === 'welcome') as Extract<ServerMessage, { t: 'welcome' }>;
    expect(w.room).toMatch(/^B[A-Z2-9]{4}$/);
    expect(sanitizeRoom(w.room)).toBe(w.room);
    expect(w.token).toMatch(/^[A-Za-z0-9_-]{24}$/);
  });
  it('bounds damage one player can send another', () => {
    expect(isGameEvent({ k: 'hurt', to: 'p2', dmg: 1e9, from: [0, 0, 0] })).toBe(false);
    expect(isGameEvent({ k: 'hurt', to: 'p2', dmg: 30, from: [0, 0, 0] })).toBe(true);
  });
});

describe('security audit: input validation', () => {
  it('only accepts real leaderboards (no constructor or toString)', () => {
    for (const board of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) expect(parseSubmit({ board, name: 'x', score: 5 })).toBeNull();
  });
  it("keeps a clan stash's keys to real items", () => {
    const s = new ClanStore();
    s.create('AB', 'Test Clan', '#e0102f', 'Ann');
    for (const item of ['constructor', '__proto__', 'toString']) {
      expect(s.withdraw('Ann', item, 1).ok).toBe(false);
      expect(s.deposit('Ann', item, 1).ok).toBe(false);
    }
    expect(Object.keys(s.clans.get('AB')!.stash ?? {})).toEqual([]);
  });
});

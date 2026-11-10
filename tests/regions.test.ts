import { describe, expect, it, vi } from 'vitest';
import { REGIONS, isRegion, parseServers, pickServer, regionDistance, regionFromTimeZone } from '../shared/regions';
import { DEFAULT_LOOK, PROTOCOL_VERSION, sanitizeMeta, type ServerMessage } from '../shared/protocol';
import { RoomServer, type Conn } from '../server/rooms';

describe('online regions (W4)', () => {
  it('guesses the region from the time zone', () => {
    const cases: [string, string][] = [
      ['America/New_York', 'na-east'], ['America/Chicago', 'na-east'], ['America/Los_Angeles', 'na-west'], ['America/Sao_Paulo', 'sa'],
      ['America/Argentina/Buenos_Aires', 'sa'], ['Europe/Berlin', 'eu-west'], ['Europe/London', 'eu-west'], ['Europe/Warsaw', 'eu-east'],
      ['Europe/Istanbul', 'eu-east'], ['Europe/Moscow', 'ru'], ['Asia/Almaty', 'ru'], ['Asia/Shanghai', 'cn'], ['Asia/Tokyo', 'ea'],
      ['Asia/Seoul', 'ea'], ['Asia/Taipei', 'ea'], ['Asia/Colombo', 'in'], ['Asia/Kolkata', 'in'], ['Asia/Bangkok', 'sea'],
      ['Asia/Jakarta', 'sea'], ['Asia/Dubai', 'me'], ['Africa/Lagos', 'me'], ['Australia/Sydney', 'oce'], ['Pacific/Auckland', 'oce'],
    ];
    for (const [tz, want] of cases) expect(regionFromTimeZone(tz), tz).toBe(want);
    expect(regionFromTimeZone('')).toBe('eu-west');
    expect(regionFromTimeZone('Mars/Olympus')).toBe('eu-west');
    for (const r of REGIONS) expect(isRegion(r.id)).toBe(true);
  });

  it('knows which regions are near each other', () => {
    expect(regionDistance('eu-west', 'eu-west')).toBe(0);
    expect(regionDistance('eu-west', 'eu-east')).toBe(1);
    expect(regionDistance('sa', 'oce')).toBe(2);
    expect(regionDistance(undefined, 'ea')).toBe(2);
    // Every neighbour is a real region, and neighbours go both ways often enough to be fair.
    for (const a of REGIONS) for (const b of REGIONS) if (regionDistance(a.id, b.id) === 1) expect(isRegion(b.id)).toBe(true);
  });

  it('reads the server list from build configuration and refuses bad entries', () => {
    const list = parseServers('[{"region":"eu-west","url":"https://eu.example.com/"},{"region":"mars","url":"https://x"},{"region":"sa","url":"javascript:alert(1)"},{"region":"sa","url":"https://br.example.com"}]');
    expect(list).toEqual([{ region: 'eu-west', url: 'https://eu.example.com' }, { region: 'sa', url: 'https://br.example.com' }]);
    expect(parseServers('not json')).toEqual([]);
    expect(parseServers('')).toEqual([]);
  });

  it('plays on the fastest server, or the nearest when none answers', () => {
    const servers = [{ region: 'eu-west', url: 'https://eu' }, { region: 'sa', url: 'https://br' }, { region: 'ea', url: 'https://jp' }];
    expect(pickServer(servers, new Map([['https://eu', 180], ['https://br', 40]]), 'ea')!.url).toBe('https://br');
    expect(pickServer(servers, new Map(), 'cn')!.url).toBe('https://jp');
    expect(pickServer(servers, new Map(), 'na-east')!.url).toBe('https://eu');
    expect(pickServer([], new Map(), 'eu-west')).toBeNull();
  });

  it('keeps a room’s region and language, and drops junk', () => {
    expect(sanitizeMeta({ mode: 'campaign', zone: 1, pub: true, region: 'sa', lang: 'pt-br' })).toMatchObject({ region: 'sa', lang: 'pt-br' });
    const bad = sanitizeMeta({ mode: 'campaign', zone: 1, pub: true, region: '<b>', lang: 'english please' })!;
    expect(bad.region).toBeUndefined();
    expect(bad.lang).toBeUndefined();
  });
});

describe('quick match by region and language (W4)', () => {
  const fake = (): Conn & { inbox: ServerMessage[] } => {
    const inbox: ServerMessage[] = [];
    return { inbox, send: (m) => inbox.push(m), close: () => undefined };
  };
  const hello = (room: string, extra: Record<string, unknown> = {}) => ({ t: 'hello', v: PROTOCOL_VERSION, room, name: 'A', look: DEFAULT_LOOK, ...extra });
  const host = (rs: RoomServer, region: string, lang: string, guests = 0): string => {
    const c = fake();
    rs.handle(rs.connect(c), hello('', { meta: { mode: 'campaign', zone: 0, pub: true, region, lang } }));
    const code = (c.inbox.find((m) => m.t === 'welcome') as Extract<ServerMessage, { t: 'welcome' }>).room;
    for (let i = 0; i < guests; i++) rs.handle(rs.connect(fake()), hello(code));
    return code;
  };

  it('prefers a room nearby, then one in your language, then the fullest', () => {
    vi.useFakeTimers();
    const rs = new RoomServer();
    const far = host(rs, 'oce', 'en', 2);
    const nearOther = host(rs, 'eu-east', 'pl');
    const sameRegion = host(rs, 'eu-west', 'fr');
    const sameBoth = host(rs, 'eu-west', 'de');
    expect(rs.match('campaign', 'eu-west', 'de')).toBe(sameBoth);
    expect(rs.match('campaign', 'eu-west', 'fr')).toBe(sameRegion);
    expect(rs.match('campaign', 'eu-east', 'pl')).toBe(nearOther);
    // No region given: the fullest room, as before.
    expect(rs.match('campaign')).toBe(far);
    expect(rs.list('campaign').find((r) => r.code === sameBoth)).toMatchObject({ region: 'eu-west', lang: 'de' });
    vi.useRealTimers();
  });
});

describe('Player 2 on a second controller (W4)', () => {
  it('joins on A, leaves Player 1’s input alone, and drops out when unplugged', async () => {
    vi.stubGlobal('window', { addEventListener: () => undefined });
    vi.stubGlobal('document', { addEventListener: () => undefined, pointerLockElement: null });
    const pad = (index: number, a = false, rt = 0, lx = 0): Gamepad => ({
      index, id: `pad${index}`, connected: true, axes: [lx, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: (i === 0 && a) || (i === 7 && rt > 0.5), value: i === 7 ? rt : (i === 0 && a ? 1 : 0), touched: false })),
    } as unknown as Gamepad);
    let pads: (Gamepad | null)[] = [pad(0), pad(1)];
    vi.stubGlobal('navigator', { getGamepads: () => pads });
    const { Input } = await import('../src/core/Input');
    const input = new Input({} as HTMLElement);
    const events: boolean[] = [];
    input.onP2 = (j) => events.push(j);
    input.pollGamepad();
    expect(input.p2Index).toBeNull();
    input.p2Listening = true;
    pads = [pad(0), pad(1, true)];
    input.pollGamepad();
    expect(input.p2Index).toBe(1);
    expect(events).toEqual([true]);
    // Player 2's stick and trigger reach Player 2, not Player 1.
    pads = [pad(0), pad(1, false, 1, 0.9)];
    input.pollGamepad();
    expect(input.p2.fire).toBe(true);
    expect(input.p2.mx).toBeGreaterThan(0.8);
    expect(input.move().x).toBe(0);
    // Unplugged: Player 2 leaves.
    pads = [pad(0), null];
    input.pollGamepad();
    expect(input.p2Index).toBeNull();
    expect(events).toEqual([true, false]);
  });
});

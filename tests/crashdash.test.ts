import { describe, expect, it } from 'vitest';
import { CrashBook, crashFree, gpuFamily, qaFromReports, readLines, renderDashboard } from '../shared/crashdash';
import { TELEMETRY_VERSION, type TelemetryBatch, type TelemetryItem } from '../shared/telemetry';

const T0 = Date.UTC(2026, 10, 3, 12);
const batch = (id: string, items: TelemetryItem[], build = '0.12.0', gpu = 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)'): TelemetryBatch => ({
  v: TELEMETRY_VERSION, id, build, device: { platform: 'Win32', lang: 'en', gpu, mem: 8, w: 1920, h: 1080 }, items,
});
const start = (time = T0): TelemetryItem => ({ t: 'event', name: 'session_start', data: {}, time });
const err = (msg: string, time = T0, state = 'playing'): TelemetryItem => ({ t: 'error', msg, stack: `Error: ${msg}\n at <Game.js>:10:5`, src: 'error', state, count: 1, time });

describe('crash dashboard (Q1)', () => {
  it('counts sessions, crashes and crash-free sessions per build and day', () => {
    const b = new CrashBook();
    b.add(batch('aaaaaaaaaa', [start()]));
    b.add(batch('bbbbbbbbbb', [start(), err('boom'), err('boom')]));
    b.add(batch('cccccccccc', [start(), { t: 'event', name: 'crash', data: { phase: 'loading:zone', build: '0.11.0' }, time: T0 }]));
    b.add(batch('dddddddddd', [start()], '0.11.0'));
    const s = b.snapshot(T0 + 1000);
    expect(s.sessions).toBe(4);
    expect(s.crashes).toBe(1);
    expect(s.installs).toBe(4);
    const now = s.builds.find((x) => x.build === '0.12.0')!;
    expect(now.sessions).toBe(3);
    expect(now.erroredSessions).toBe(1);
    expect(crashFree(now)).toBeCloseTo(66.67, 1);
    // The crash is put on the build that crashed.
    expect(s.builds.find((x) => x.build === '0.11.0')!.crashes).toBe(1);
    expect(s.crashPhases['loading:zone']).toBe(1);
    expect(s.days[0].sessions).toBe(4);
  });

  it('groups the same error from many players and ranks by players hit', () => {
    const b = new CrashBook();
    for (let i = 0; i < 5; i++) b.add(batch(`player${i}xxxx`, [start(), err('Cannot read x of undefined')]));
    b.add(batch('loner00000', [start(), err('rare'), err('rare'), err('rare')]));
    const s = b.snapshot();
    expect(s.errors[0].msg).toBe('Cannot read x of undefined');
    expect(s.errors[0].installs).toBe(5);
    expect(s.errors[1].count).toBe(3);
    expect(Object.keys(s.errors[0].gpus)[0]).toMatch(/RTX 3060/);
  });

  it('names graphics cards by family, without driver strings', () => {
    expect(gpuFamily('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)')).toMatch(/^Intel\(R\) UHD Graphics 620/);
    expect(gpuFamily('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)')).toBe('SwiftShader');
  });

  it('renders a self-contained page and escapes what players sent', () => {
    const b = new CrashBook();
    b.add(batch('xxxxxxxxxx', [start(), err('<script>alert(1)</script>')]));
    const html = renderDashboard(b.snapshot(), qaFromReports({ campaign: { ok: true, when: 'last night', lines: ['✓ 45 levels'] }, leak: { ok: false, lines: ['✗ heap grew'] } }));
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('Campaign bot (45 levels)');
    expect(html).toContain('Memory-leak run');
    expect(html).not.toMatch(/<link|src="http/);
  });

  it('replays saved day files, skipping torn lines', () => {
    const good = JSON.stringify({ at: T0, ...batch('yyyyyyyyyy', [start()]) });
    const rows = readLines(`${good}\n{"torn": \n\n${good}\n`);
    expect(rows.length).toBe(2);
    expect(rows[0].at).toBe(T0);
  });
});

describe('crash dashboard on the server (Q1)', () => {
  it('rebuilds its history from the saved days after a restart, and guards the page', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const { TelemetrySink } = await import('../server/telemetry');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'helarrow-tele-'));
    const now = Date.now();
    const day = new Date(now).toISOString().slice(0, 10);
    fs.writeFileSync(path.join(dir, `${day}.jsonl`), JSON.stringify({ at: now, ...batch('zzzzzzzzzz', [start(now), err('saved yesterday', now)]) }) + '\n');
    const sink = new TelemetrySink(dir, 'secret', () => now);
    expect(sink.book.snapshot().errors[0]?.msg).toBe('saved yesterday');
    const call = (url: string, ip = '203.0.113.9'): { code: number; body: string } => {
      const out = { code: 0, body: '' };
      const res = { writeHead: (c: number) => { out.code = c; return res; }, end: (b?: string) => { out.body = b ?? ''; } };
      sink.handle({ method: 'GET', socket: { remoteAddress: ip } } as never, res as never, new URL(url, 'http://x'));
      return out;
    };
    expect(call('/admin/crashes').code).toBe(403);
    const ok = call('/admin/crashes?key=secret');
    expect(ok.code).toBe(200);
    expect(ok.body).toContain('saved yesterday');
    // No key configured: only this machine may look.
    const open = new TelemetrySink(dir, '', () => now);
    const callOpen = (ip: string): number => {
      let code = 0;
      const res = { writeHead: (c: number) => { code = c; return res; }, end: () => undefined };
      open.handle({ method: 'GET', socket: { remoteAddress: ip } } as never, res as never, new URL('/admin/crashes', 'http://x'));
      return code;
    };
    expect(callOpen('203.0.113.9')).toBe(403);
    expect(callOpen('127.0.0.1')).toBe(200);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

import { describe, expect, it } from 'vitest';
import { MAX_BATCH, TelemetryAggregate, fingerprint, newInstallId, parseBatch, scrub, scrubStack } from '../shared/telemetry';
import { TelemetrySink } from '../server/telemetry';

const batch = (items: unknown[], extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  v: 1, id: 'abcdefgh12345678', build: 'test', device: { platform: 'Linux', lang: 'si-LK', gpu: 'Swift', mem: 8, w: 1920, h: 1080 }, items, ...extra,
});

describe('telemetry privacy and validation', () => {
  it('scrubs urls, emails and room codes', () => {
    const s = scrub('failed at https://helarrow.example/assets/index-abc.js?token=secret for me@mail.com in room K7Q2X');
    expect(s).toContain('<index-abc.js>');
    expect(s).not.toContain('secret');
    expect(s).not.toContain('me@mail.com');
    expect(s).not.toContain('K7Q2X');
    expect(scrub('WAVE BOSS')).toBe('WAVE BOSS');
    expect(scrub('x'.repeat(1000)).length).toBe(400);
    expect(scrubStack('Error: a\n at f (http://h/a.js:1:2)\n'.repeat(20)).split('\n').length).toBeLessThanOrEqual(9);
  });

  it('accepts clean batches and drops unknown events and bad fields', () => {
    const b = parseBatch(batch([
      { t: 'error', msg: 'TypeError: x is undefined', stack: 'at y (http://h/main.js:3:4)', src: 'error', state: 'playing', count: 2, time: Date.now() },
      { t: 'event', name: 'wave_reached', data: { wave: 7, zone: 'lanka', name: 'should be fine', nested: { a: 1 }, BadKey: 1 }, time: Date.now() },
      { t: 'event', name: 'keylogger', data: {} },
      { t: 'chat', text: 'hi' },
    ]));
    expect(b).not.toBeNull();
    expect(b!.items).toHaveLength(2);
    const ev = b!.items[1];
    expect(ev.t === 'event' && ev.data).toEqual({ wave: 7, zone: 'lanka', name: 'should be fine' });
    expect(parseBatch(batch([]))).toBeNull();
    expect(parseBatch(batch([{ t: 'event', name: 'level_up', data: {} }], { id: 'NOT VALID' }))).toBeNull();
    expect(parseBatch(batch(Array.from({ length: MAX_BATCH + 1 }, () => ({ t: 'event', name: 'level_up', data: {} }))))).toBeNull();
    expect(parseBatch(batch([{ t: 'event', name: 'level_up', data: {} }], { v: 99 }))).toBeNull();
  });

  it('fingerprints group repeats and the aggregate counts installs', () => {
    expect(fingerprint('a', 'at x')).toBe(fingerprint('a', 'at x'));
    expect(fingerprint('a', 'at x')).not.toBe(fingerprint('b', 'at x'));
    const agg = new TelemetryAggregate();
    const err = { t: 'error', msg: 'Boom', stack: 'at z', src: 'error', state: 'playing', count: 3, time: Date.now() };
    agg.add(parseBatch(batch([err, { t: 'event', name: 'perf_sample', data: { fps: 59 } }]))!);
    agg.add(parseBatch(batch([err, { t: 'event', name: 'perf_sample', data: { fps: 24 } }], { id: 'zzzzzzzz00000000' }))!);
    const s = agg.summary();
    expect(s.installs).toBe(2);
    expect(s.errors[0]).toMatchObject({ msg: 'Boom', count: 6, installs: 2 });
    expect(s.fps).toEqual([1, 0, 0, 1]);
    expect(s.events.perf_sample).toBe(2);
  });

  it('install ids are anonymous and well formed', () => {
    expect(newInstallId()).toMatch(/^[a-z0-9]{16}$/);
    expect(newInstallId()).not.toBe(newInstallId());
  });

  it('the server sink validates and guards the summary', () => {
    const sink = new TelemetrySink('/nonexistent-dir-for-tests/telemetry', 'k3y', Date.now, 0);
    expect(sink.accept(batch([{ t: 'event', name: 'session_start', data: { mode: 'campaign' } }]))).toBe(true);
    expect(sink.accept({ nope: true })).toBe(false);
    expect(sink.aggregate.summary().events.session_start).toBe(1);
  });
});

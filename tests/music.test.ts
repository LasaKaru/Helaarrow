import { describe, expect, it } from 'vitest';
import { CUES, STINGERS, ZONE_THEMES, formSeeds, noteHz, phrase, pickCue, stingerSeconds, talaFor, urgent, type MusicState } from '../shared/music';

const base: MusicState = {
  title: false, intro: null, cutscene: false, boss: false, siege: false, war: false,
  nearEnemies: 0, aliveEnemies: 0, festival: null, night: 0, paused: false,
};

describe('adaptive soundtrack rules', () => {
  it('picks cues by priority', () => {
    expect(pickCue(base).cue).toBe('explore');
    expect(pickCue({ ...base, night: 0.8 }).cue).toBe('night');
    expect(pickCue({ ...base, nearEnemies: 2 }).cue).toBe('combat');
    expect(pickCue({ ...base, siege: true, nearEnemies: 3 }).cue).toBe('siege');
    expect(pickCue({ ...base, siege: true, boss: true }).cue).toBe('boss');
    expect(pickCue({ ...base, boss: true, cutscene: true }).cue).toBe('story');
    expect(pickCue({ ...base, festival: 'perahera' }).cue).toBe('festival');
    expect(pickCue({ ...base, war: true }).cue).toBe('war');
    expect(pickCue({ ...base, title: true }).cue).toBe('title');
    expect(pickCue({ ...base, title: true, intro: 0.9 }).cue).toBe('boss');
  });

  it('intensity stays in range and rises with the crowd', () => {
    const a = pickCue({ ...base, siege: true, aliveEnemies: 1 }).intensity;
    const b = pickCue({ ...base, siege: true, aliveEnemies: 30 }).intensity;
    expect(b).toBeGreaterThan(a);
    expect(b).toBeLessThanOrEqual(1);
  });

  it('danger cuts in early, calm waits for the bar', () => {
    expect(urgent('explore', 'combat')).toBe(true);
    expect(urgent('siege', 'boss')).toBe(true);
    expect(urgent('combat', 'explore')).toBe(false);
    expect(urgent('explore', 'night')).toBe(false);
  });

  it('every cue has a mix and a 16-step tala', () => {
    for (const c of Object.keys(CUES) as (keyof typeof CUES)[]) {
      const t = talaFor(c);
      expect(t.bass).toHaveLength(16);
      expect(t.slap).toHaveLength(16);
      expect(t.bell).toHaveLength(16);
      expect(CUES[c].bpm).toBeGreaterThan(40);
    }
    expect(CUES.silence.drone + CUES.silence.flute + CUES.silence.bass).toBe(0);
  });

  it('notes follow the zone scale across octaves', () => {
    const th = ZONE_THEMES[0];
    expect(noteHz(th, 0)).toBeCloseTo(th.root);
    expect(noteHz(th, th.scale.length)).toBeCloseTo(th.root * 2);
    expect(noteHz(th, -th.scale.length)).toBeCloseTo(th.root / 2);
    expect(noteHz(th, 1, 1)).toBeCloseTo(th.root * 2 * Math.pow(2, th.scale[1] / 12));
  });

  it('phrases are deterministic, in range and cadence on the tonic', () => {
    const a = phrase(42, 5, 16, 0.4, false);
    expect(phrase(42, 5, 16, 0.4, false)).toEqual(a);
    expect(a).toHaveLength(16);
    expect(a[14]).toBe(5);
    expect(a[15]).toBeNull();
    for (const d of a) if (d !== null) expect(d).toBeGreaterThanOrEqual(-2), expect(d).toBeLessThanOrEqual(8);
    expect(phrase(42, 5, 16, 0, false).filter((d) => d !== null)).toEqual([5]);
    const f = formSeeds(3, 1, 'explore');
    expect(f[0].seed).toBe(f[1].seed);
    expect(f[2].seed).not.toBe(f[0].seed);
  });

  it('stingers are short', () => {
    for (const k of Object.keys(STINGERS) as (keyof typeof STINGERS)[]) {
      expect(stingerSeconds(k)).toBeGreaterThan(0.5);
      expect(stingerSeconds(k)).toBeLessThan(6);
    }
  });
});

describe('city themes and the stealth layer', () => {
  it('plays the city tune inside the walls and the heartbeat near suspicious sentries', async () => {
    const { pickCue, CITY_THEMES, talaFor, TALAS } = await import('../shared/music');
    const base = { title: false, intro: null, cutscene: false, boss: false, siege: false, war: false, nearEnemies: 0, aliveEnemies: 3, festival: null, night: 0, paused: false } as const;
    expect(pickCue({ ...base, city: 'tudor' }).cue).toBe('city');
    expect(pickCue({ ...base, city: 'tudor', stealth: 0.6 })).toEqual({ cue: 'stealth', intensity: 0.6 });
    expect(pickCue({ ...base, city: 'tudor', stealth: 0.6, nearEnemies: 2 }).cue).toBe('combat');
    expect(pickCue({ ...base, stealth: 0.05 }).cue).toBe('explore');
    for (const t of Object.values(CITY_THEMES)) expect(t.scale.length).toBeGreaterThanOrEqual(5);
    expect(talaFor('stealth')).toBe(TALAS.heartbeat);
    expect(talaFor('city', 'victorian')).toBe(TALAS.waltz);
  });
});

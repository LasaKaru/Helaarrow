import { describe, expect, it } from 'vitest';
import { isAvatarState, isGameEvent, sanitizeLook, sanitizeMeta, sanitizeName, sanitizeRoom, encodeFlags, DEFAULT_LOOK } from '../shared/protocol';
import { ZoneId } from '../shared/terrain';

describe('protocol validation', () => {
  it('accepts a well-formed avatar state and rejects junk', () => {
    expect(isAvatarState({ p: [1, 2, 3], y: 0, ap: 0, sp: 1, f: 1, d: 0, i: 0, h: 100 })).toBe(true);
    expect(isAvatarState({ p: [1, 2], y: 0, ap: 0, sp: 1, f: 1, d: 0, i: 0, h: 100 })).toBe(false);
    expect(isAvatarState({ p: [1, 2, NaN], y: 0, ap: 0, sp: 1, f: 1, d: 0, i: 0, h: 100 })).toBe(false);
    expect(isAvatarState(null)).toBe(false);
  });

  it('carries a partner\'s gun and reload (W3), and the gun on a shot', () => {
    const base = { p: [1, 2, 3], y: 0, ap: 0, sp: 1, f: 1, d: 0, i: 0, h: 100 };
    expect(isAvatarState({ ...base, g: 1 })).toBe(true);
    expect(isAvatarState({ ...base, g: 2, rl: 0.4 })).toBe(true);
    expect(isAvatarState({ ...base, g: 3 })).toBe(false);
    expect(isAvatarState({ ...base, g: 1, rl: 1.5 })).toBe(false);
    expect(isAvatarState({ ...base, g: 'musket' })).toBe(false);
    expect(isGameEvent({ k: 'arrow', o: [0, 1, 0], v: [0, 0, 90], i: 0, g: 1 })).toBe(true);
    expect(isGameEvent({ k: 'arrow', o: [0, 1, 0], v: [0, 0, 40], i: 0 })).toBe(true);
    expect(isGameEvent({ k: 'arrow', o: [0, 1, 0], v: [0, 0, 90], i: 0, g: 7 })).toBe(false);
  });

  it('validates events and caps damage', () => {
    expect(isGameEvent({ k: 'hit', e: 1, dmg: 50, i: 0, head: true, dir: [0, 0, 1] })).toBe(true);
    expect(isGameEvent({ k: 'hit', e: 1, dmg: 99999, i: 0, head: true, dir: [0, 0, 1] })).toBe(false);
    expect(isGameEvent({ k: 'fx', f: 'explode', p: [0, 0, 0] })).toBe(true);
    expect(isGameEvent({ k: 'fx', f: 'nuke', p: [0, 0, 0] })).toBe(false);
    expect(isGameEvent({ k: 'chat', text: 'x'.repeat(500) })).toBe(false);
    expect(isGameEvent({ k: 'chat', text: '' })).toBe(false);
    expect(isGameEvent({ k: 'emote', e: 3 })).toBe(true);
    expect(isGameEvent({ k: 'emote', e: 99 })).toBe(false);
    expect(isGameEvent({ k: 'emote', e: 1.5 })).toBe(false);
    expect(isGameEvent({ k: 'ping', p: [1, 2, 3] })).toBe(true);
    expect(isGameEvent({ k: 'ping', p: [1, 2] })).toBe(false);
    expect(isGameEvent({ k: 'mission', id: 'l-relics' })).toBe(true);
    expect(isGameEvent({ k: 'mission', id: '<script>' })).toBe(false);
    expect(isGameEvent({ k: 'evil' })).toBe(false);
  });

  it('sanitises names, rooms and looks', () => {
    expect(sanitizeName('<script>alert(1)</script>')).toBe('scriptalert1scri');
    expect(sanitizeName('')).toBe('Archer');
    expect(sanitizeName('Nila')).toBe('Nila');
    expect(sanitizeRoom('ab-c1!')).toBe('ABC1');
    expect(sanitizeLook({ hair: 'red', cape: '#00ff00' })).toEqual({ ...DEFAULT_LOOK, cape: '#00ff00' });
  });

  it('packs flags into a bitfield', () => {
    expect(encodeFlags({ grounded: true, aiming: false, crow: true, crouch: false, sprint: false, dead: false, glide: false, dodge: false })).toBe(5);
  });
});

describe('co-op city events', () => {
  it('validates raid, contract and pet events', () => {
    expect(isGameEvent({ k: 'raid', s: 'start', n: [3, 7, 12] })).toBe(true);
    expect(isGameEvent({ k: 'raid', s: 'start', n: [] })).toBe(false);
    expect(isGameEvent({ k: 'raid', s: 'free', i: 2 })).toBe(true);
    expect(isGameEvent({ k: 'raid', s: 'free', i: 99 })).toBe(false);
    expect(isGameEvent({ k: 'raid', s: 'end', won: true })).toBe(true);
    expect(isGameEvent({ k: 'raid', s: 'boom' })).toBe(false);
    expect(isGameEvent({ k: 'contract', s: 'spawn', e: 41, n: 'Captain Varga' })).toBe(true);
    expect(isGameEvent({ k: 'contract', s: 'spawn', e: -1, n: 'x' })).toBe(false);
    expect(isGameEvent({ k: 'pet', p: 'horse' })).toBe(true);
    expect(isGameEvent({ k: 'pet', p: 'dragon' })).toBe(false);
  });
});

describe('room meta', () => {
  it('accepts every land, including the newest, and nothing past it', () => {
    const last = Math.max(...(Object.values(ZoneId).filter((v) => typeof v === 'number') as number[]));
    for (let z = 0; z <= last; z++) expect(sanitizeMeta({ mode: 'campaign', zone: z })?.zone).toBe(z);
    expect(sanitizeMeta({ mode: 'campaign', zone: last + 1 })).toBeNull();
    expect(sanitizeMeta({ mode: 'campaign', zone: -1 })).toBeNull();
  });
});

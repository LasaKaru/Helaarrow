import { describe, it, expect } from 'vitest';
import { voiceScript } from '../shared/voicescript';
import { castFor, isVillain, NARRATOR } from '../shared/casting';
import { bookletMarkdown, castingCallMarkdown, directionFor, roleFile, rolesFrom } from '../shared/castingcall';

const script = voiceScript();
const roles = rolesFrom(script, (s) => castFor(s), isVillain);

describe('casting call for human actors (Phase 9)', () => {
  it('every line belongs to exactly one role', () => {
    expect(roles.reduce((s, r) => s + r.lines, 0)).toBe(script.length);
    expect(new Set(roles.map((r) => r.speaker)).size).toBe(roles.length);
  });

  it('puts the biggest story role first and the bark sets last', () => {
    expect(roles[0].speaker).toBe(NARRATOR);
    const firstBark = roles.findIndex((r) => r.speaker.startsWith('bark:'));
    expect(firstBark).toBeGreaterThan(0);
    expect(roles.slice(firstBark).every((r) => r.speaker.startsWith('bark:'))).toBe(true);
  });

  it('describes the voice in plain words', () => {
    expect(directionFor({ speed: 0.82, pitch: -4 }, 'warden', true)).toBe('demon lord (commanding, low), slow and deliberate, very deep, menace without shouting');
    expect(directionFor({ speed: 1, pitch: 0 }, 'woman', false)).toBe('adult woman, natural pace, natural pitch');
  });

  it('audition sides are real lines of the role', () => {
    for (const r of roles.filter((x) => !x.speaker.startsWith('bark:'))) {
      for (const side of r.sides) expect(script.some((l) => l.speaker === r.speaker && l.text === side)).toBe(true);
    }
  });

  it('role files are unique and safe', () => {
    const files = roles.map((r) => roleFile(r.speaker));
    expect(new Set(files).size).toBe(files.length);
    for (const f of files) expect(f).toMatch(/^[\p{L}\p{N}-]+$/u);
  });

  it('the booklet lists every line with its file id, and the call lists every role', () => {
    const r = roles[0];
    const lines = script.filter((l) => l.speaker === r.speaker);
    const md = bookletMarkdown(r, lines);
    for (const l of lines) expect(md).toContain(l.id);
    const call = castingCallMarkdown(roles);
    for (const x of roles.filter((y) => !y.speaker.startsWith('bark:'))) expect(call).toContain(`| ${x.speaker} |`);
    expect(call).toContain('48 kHz');
  });
});

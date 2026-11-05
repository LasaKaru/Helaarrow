import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { NARRATOR, castFor, isVillain } from '../shared/casting';
import { speakerGender } from '../shared/voices';
import { parseManifest, voiceId, voiceScript } from '../shared/voicescript';
import { INTRO_NARRATION, TAGLINE } from '../shared/narration';
import { linePace } from '../shared/cinema';

// V1: neural voices for the intro narration and every cinematic line.

const KOKORO = new Set(['af_alloy', 'af_aoede', 'af_bella', 'af_heart', 'af_kore', 'af_nicole', 'af_nova', 'af_sarah', 'af_sky', 'am_echo', 'am_fenrir', 'am_michael', 'am_onyx', 'am_puck', 'bf_emma', 'bf_isabella', 'bm_daniel', 'bm_fable', 'bm_george', 'bm_lewis']);
const voicesIn = (spec: string): string[] => spec.split('+').map((p) => p.split(':')[0]);

describe('who is a woman (V1)', () => {
  it('reads names, titles and roles, not just a handful of names', () => {
    for (const f of ['Tomoe', 'Seo-yeon', 'Kumari the Tracker', 'Kumari the Fisherwoman', 'Grandmother Fumi', 'Sudu Amma', 'Daw Thiri', 'Lunu Yakinni, the Salt Witch', 'Shrine Maiden Hana', 'Mrs Pemberton', 'Archivist Rhea', 'Aigerim the Falconer', 'Menaka', 'Akane'])
      expect(speakerGender(f), f).toBe('f');
    for (const m of ['Edmund', 'Monk Ananda', 'Bhikkhu Sumana', 'Maha Kola', 'Gladiator Marcus', 'Fergus the Piper', 'Lord Ashgrave', 'Station Master Perera', 'Captain Fernando', 'The Scribe'])
      expect(speakerGender(m), m).toBe('m');
  });
});

describe('voice casting (V1)', () => {
  const script = voiceScript();

  it('casts every line with real Kokoro voices, the same voice every time', () => {
    for (const l of script) {
      const c = castFor(l.speaker);
      for (const v of voicesIn(c.voice)) expect(KOKORO.has(v), `${l.speaker}: ${v}`).toBe(true);
      expect(c.speed).toBeGreaterThan(0.7);
      expect(c.speed).toBeLessThan(1.2);
      expect(c).toEqual(castFor(l.speaker));
    }
  });

  it('gives women a woman’s voice and men a man’s', () => {
    for (const l of script) {
      if (l.kind === 'bark') continue;
      const c = castFor(l.speaker);
      const female = voicesIn(c.voice).every((v) => v[1] === 'f');
      expect(female, l.speaker).toBe(speakerGender(l.speaker) === 'f');
    }
  });

  it('narrates in a deep, slow voice; villains are pitched down', () => {
    const n = castFor(NARRATOR);
    expect(n.voice).toContain('am_onyx');
    expect(n.speed).toBeLessThan(1);
    expect(n.pitch).toBeLessThan(0);
    for (const v of ['Lord Ashgrave', 'Maha Kola', 'Mahasona', 'Thane Corrach', 'Minister Gwak']) {
      expect(isVillain(v), v).toBe(true);
      expect(castFor(v).pitch, v).toBeLessThan(0);
    }
    expect(isVillain('Archivist Rhea')).toBe(false);
  });

  it('voices the title intro, the tagline, missions, recaps and duels', () => {
    for (const text of [...INTRO_NARRATION, TAGLINE]) expect(script.some((l) => l.kind === 'narration' && l.speaker === NARRATOR && l.text === text), text).toBe(true);
    expect(script.filter((l) => l.kind === 'mission').length).toBeGreaterThan(300);
    expect(script.filter((l) => l.kind === 'recap').length).toBeGreaterThan(40);
    expect(script.some((l) => l.kind === 'villain' && l.speaker === 'Lord Ashgrave')).toBe(true);
  });

  it('ships a take of every intro line', () => {
    const manifest = parseManifest(JSON.parse(fs.readFileSync('public/voice/en/manifest.json', 'utf8')));
    expect(manifest).not.toBeNull();
    for (const text of [...INTRO_NARRATION, TAGLINE]) {
      const clip = manifest!.clips[voiceId(NARRATOR, text)];
      expect(clip, text).toBeDefined();
      expect(fs.existsSync(`public/voice/en/${clip.file}`)).toBe(true);
      expect(clip.seconds).toBeLessThan(6);
    }
  });
});

describe('shots wait for the voice (V1)', () => {
  it('runs at full speed when the take fits, slower when it does not, never below a third', () => {
    expect(linePace(5, 3)).toBe(1);
    expect(linePace(3, 4)).toBeCloseTo(3 / 4.45);
    expect(linePace(1, 20)).toBe(0.33);
  });
});

import { describe, expect, it } from 'vitest';
import { barkSpeaker, coverage, parseManifest, voiceId, voiceScript } from '../shared/voicescript';

describe('voice acting pipeline (G27)', () => {
  const script = voiceScript();

  it('lists every cutscene line and every bark take with unique, stable ids', () => {
    expect(script.filter((l) => l.kind === 'cutscene').length).toBeGreaterThan(150);
    expect(script.filter((l) => l.kind === 'bark').length).toBeGreaterThan(200);
    expect(new Set(script.map((l) => l.id)).size).toBe(script.length);
    expect(voiceId('The Scribe', 'Ink never dries.')).toBe(voiceId('The Scribe', 'Ink never dries.'));
    expect(voiceId('The Scribe', 'Ink never dries.')).not.toBe(voiceId('The Scribe', 'Ink never dries!'));
    expect(voiceId('The Scribe', 'Ink never dries.')).toMatch(/^v[0-9a-f]{8}$/);
    const spot = script.find((l) => l.speaker === barkSpeaker('yaksha') && l.text === 'Intruder!');
    expect(spot?.context).toBe('bark · spot');
  });

  it('reads a manifest, dropping bad entries', () => {
    const id = script[0].id;
    const m = parseManifest({ lang: 'en', clips: { [id]: { file: `${id}.ogg`, seconds: 3.2 }, vzzz: { file: 'x.ogg', seconds: 1 }, v12345678: { file: '../evil.ogg', seconds: 2 } } });
    expect(Object.keys(m!.clips)).toEqual([id]);
    expect(parseManifest({ clips: {} })).toBeNull();
  });

  it('reports coverage, out-of-date takes and takes too long for their line', () => {
    const [a, b] = script;
    const m = parseManifest({ lang: 'en', clips: { [a.id]: { file: `${a.id}.ogg`, seconds: a.seconds }, [b.id]: { file: `${b.id}.ogg`, seconds: b.seconds * 3 + 5 }, vdeadbeef: { file: 'vdeadbeef.ogg', seconds: 2 } } });
    const c = coverage(script, m);
    expect(c.recorded).toBe(2);
    expect(c.missing.length).toBe(script.length - 2);
    expect(c.stale).toEqual(['vdeadbeef']);
    expect(c.long).toEqual([b.id]);
  });
});

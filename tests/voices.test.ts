import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../shared/story';
import { VOICE_OF } from '../shared/barks';
import { lineSeconds, speakerVoice } from '../shared/voices';

describe('cutscene voices', () => {
  it('gives every story speaker a voice', () => {
    const speakers = new Set<string>();
    for (const c of CHAPTERS) for (const sc of [c.intro, c.outro]) for (const sh of sc?.shots ?? []) for (const l of sh.lines ?? []) speakers.add(l.speaker);
    for (const s of speakers) expect(VOICE_OF[speakerVoice(s)], s).toBeDefined();
    expect(speakerVoice('The Scribe')).toBe('elder');
    expect(speakerVoice('Archivist Rhea')).toBe('woman');
    expect(speakerVoice('Isla')).toBe('woman');
    expect(speakerVoice('Edmund')).toBe('man');
    expect(speakerVoice('Lord Ashgrave')).toBe('warden');
  });
  it('times lines by length', () => {
    expect(lineSeconds('Hello there, archer.')).toBeGreaterThan(lineSeconds('Hi.'));
  });
});

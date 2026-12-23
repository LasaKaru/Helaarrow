import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { ENDING_CODA, ENDING_NARRATION } from '../shared/narration';
import { voiceId } from '../shared/voicescript';
import { NARRATOR } from '../shared/casting';
import { ENDING_THEME, allTracks } from '../shared/elaudio';

const manifest = JSON.parse(readFileSync('public/voice/en/manifest.json', 'utf8')) as { clips: Record<string, { file: string; seconds: number }> };
const has = (id: string): boolean => id in manifest.clips;

describe('the ending (END)', () => {
  it('tells the tour, THE END and a last line', () => {
    expect(ENDING_NARRATION.length).toBe(10);
    expect(ENDING_NARRATION[9]).toMatch(/Here ends the scroll/);
    expect(ENDING_CODA).toMatch(/new line/);
  });
  it('has every line voiced by the Scribe', () => {
    for (const text of [...ENDING_NARRATION, ENDING_CODA]) {
      const id = voiceId(NARRATOR, text);
      expect(existsSync(`public/voice/en/${id}.ogg`), text).toBe(true);
      expect(has(id), text).toBe(true);
    }
  });
  it('has its own theme', () => {
    expect(allTracks([]).includes(ENDING_THEME)).toBe(true);
    expect(existsSync(`public/music/${ENDING_THEME}.ogg`)).toBe(true);
  });
});

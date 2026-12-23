/**
 * The voice-acting script (G27). Every spoken line — cutscene dialogue and
 * the barks Yakshas, townsfolk and allies call out — with a stable id made
 * from who says it and the English text, so a recording stays matched to
 * its line, and an edited line shows up as needing a new take. Recorded
 * clips live in public/voice/<lang>/<id>.ogg with a manifest per language;
 * the game plays a clip when there is one and falls back to the browser's
 * speech synthesiser when there isn't. Pure data and rules shared by the
 * game, the tests and scripts/voice.mjs.
 */
import { CHAPTERS } from './story';
import { BARKS, type BarkKey, type VoiceKind } from './barks';
import { lineSeconds, speakerVoice } from './voices';
import { MISSIONS } from './missions';
import { ASHGRAVE_PHASES, GWAK_PHASES, MORWEN_PHASES } from './villains';
import { NARRATOR } from './casting';
import { ENDING_CODA, ENDING_NARRATION, INTRO_NARRATION, TAGLINE } from './narration';
import { AFTERWORDS, ENDINGS } from './endings';

export interface VoiceLine {
  id: string;
  /** Story cutscenes, the title intro's narration, mission briefings and thanks, the recap, villains' taunts; or barks. */
  kind: 'cutscene' | 'narration' | 'mission' | 'recap' | 'villain' | 'bark';
  /** Who says it: a character's name, or `bark:<voice>` for generic barks. */
  speaker: string;
  voice: VoiceKind;
  text: string;
  /** Where it is heard (chapter and shot, or bark key), for the actor and director. */
  context: string;
  /** How long the line may run (subtitles are timed to this when there is no clip). */
  seconds: number;
}

/** 32-bit FNV-1a: small, stable across platforms and versions. */
function fnv(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** A line's id: who says it and what they say (in English). */
export function voiceId(speaker: string, text: string): string {
  return 'v' + fnv(`${speaker}|${text}`).toString(16).padStart(8, '0');
}

/** The speaker name generic barks are recorded under. */
export function barkSpeaker(voice: VoiceKind): string {
  return `bark:${voice}`;
}

/** Which voices say which barks (each needs its own take). */
export const BARK_VOICES: Record<BarkKey, readonly VoiceKind[]> = {
  spot: ['yaksha', 'brute'], search: ['yaksha', 'brute'], lost: ['yaksha', 'brute'], attack: ['yaksha', 'brute'],
  hurt: ['yaksha', 'brute'], death: ['yaksha', 'brute'], alarm: ['yaksha', 'brute'], taunt: ['yaksha', 'brute', 'warden'],
  greet: ['man', 'woman', 'elder'], panic: ['man', 'woman', 'elder', 'child'], thanks: ['man', 'woman', 'elder', 'child'],
  cower: ['man', 'woman', 'elder', 'child'], merchant: ['man', 'woman'], gossip: ['man', 'woman', 'elder'],
  cheer: ['ally'], rescue: ['man', 'woman', 'elder'], flee: ['man'], body: ['man', 'woman'], lure: ['man', 'woman'], herald: ['man'],
  squad: ['yaksha', 'brute'], retreat: ['yaksha'],
};

/** The villains who duel the hero, with their phase lines (the first opens their scene, the rest come mid-fight). */
const DUELS: [string, readonly { line: string }[]][] = [['Lord Ashgrave', ASHGRAVE_PHASES], ['Morwen, the Grey Lady', MORWEN_PHASES], ['Minister Gwak', GWAK_PHASES]];

/** Every line that can be spoken: the intro, cutscenes (story order), missions, recaps, villains, then barks. */
export function voiceScript(): VoiceLine[] {
  const out: VoiceLine[] = [];
  const seen = new Set<string>();
  const add = (l: Omit<VoiceLine, 'id' | 'seconds'>): void => {
    const id = voiceId(l.speaker, l.text);
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ ...l, id, seconds: Math.round(lineSeconds(l.text) * 10) / 10 });
  };
  INTRO_NARRATION.forEach((text, i) => add({ kind: 'narration', speaker: NARRATOR, voice: speakerVoice(NARRATOR), text, context: `title intro · shot ${i + 1}` }));
  ENDING_NARRATION.forEach((text, i) => add({ kind: 'narration', speaker: NARRATOR, voice: speakerVoice(NARRATOR), text, context: `ending · shot ${i + 1}` }));
  add({ kind: 'narration', speaker: NARRATOR, voice: speakerVoice(NARRATOR), text: ENDING_CODA, context: 'ending · after the credits' });
  add({ kind: 'narration', speaker: NARRATOR, voice: speakerVoice(NARRATOR), text: TAGLINE, context: 'title intro · the title slams in' });
  for (const ch of CHAPTERS) {
    for (const [part, scene] of [['intro', ch.intro], ['outro', ch.outro]] as const) {
      scene?.shots.forEach((shot, i) => {
        for (const line of shot.lines ?? []) {
          add({ kind: 'cutscene', speaker: line.speaker, voice: speakerVoice(line.speaker), text: line.text, context: `${ch.numeral} ${ch.title} · ${part} shot ${i + 1}` });
        }
      });
    }
  }
  for (const { npcs, missions } of Object.values(MISSIONS)) {
    for (const m of missions) {
      const giver = npcs.find((n) => n.mission === m.id);
      if (!giver) continue;
      add({ kind: 'mission', speaker: giver.name, voice: speakerVoice(giver.name), text: m.pitch, context: `mission ${m.title} · briefing` });
      add({ kind: 'mission', speaker: giver.name, voice: speakerVoice(giver.name), text: m.done, context: `mission ${m.title} · done` });
    }
  }
  for (const e of ENDINGS) e.lines.forEach((text, i) => add({ kind: 'narration', speaker: NARRATOR, voice: speakerVoice(NARRATOR), text, context: `ending ${e.title} · line ${i + 1}` }));
  for (const [who, text] of Object.entries(AFTERWORDS)) add({ kind: 'narration', speaker: NARRATOR, voice: speakerVoice(NARRATOR), text, context: `ending afterword · ${who}` });
  for (const ch of CHAPTERS) add({ kind: 'recap', speaker: NARRATOR, voice: speakerVoice(NARRATOR), text: ch.synopsis, context: `${ch.numeral} ${ch.title} · "Previously…"` });
  for (const [name, phases] of DUELS) {
    phases.forEach((p, i) => add({ kind: 'villain', speaker: name, voice: speakerVoice(name), text: p.line, context: `${name} · duel phase ${i + 1}` }));
  }
  for (const key of Object.keys(BARKS) as BarkKey[]) {
    for (const voice of BARK_VOICES[key]) {
      for (const text of BARKS[key]) add({ kind: 'bark', speaker: barkSpeaker(voice), voice, text, context: `bark · ${key}` });
    }
  }
  return out;
}

/** Recorded clips for one language: id → file (relative to the manifest) and length in seconds. */
export interface VoiceManifest {
  lang: string;
  clips: Record<string, { file: string; seconds: number }>;
}

export function parseManifest(raw: unknown): VoiceManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.lang !== 'string' || !o.clips || typeof o.clips !== 'object') return null;
  const clips: VoiceManifest['clips'] = {};
  for (const [id, c] of Object.entries(o.clips as Record<string, unknown>)) {
    if (!/^v[0-9a-f]{8}$/.test(id) || !c || typeof c !== 'object') continue;
    const { file, seconds } = c as Record<string, unknown>;
    if (typeof file !== 'string' || !/^[\w.-]+\.(ogg|mp3|m4a|wav|opus)$/.test(file) || typeof seconds !== 'number' || !(seconds > 0 && seconds < 120)) continue;
    clips[id] = { file, seconds };
  }
  return { lang: o.lang, clips };
}

/** How far a language's recordings cover the script, and which takes are out of date. */
export function coverage(script: readonly VoiceLine[], manifest: VoiceManifest | null): { total: number; recorded: number; missing: string[]; stale: string[]; long: string[] } {
  const ids = new Set(script.map((l) => l.id));
  const clips = manifest?.clips ?? {};
  const missing = script.filter((l) => !clips[l.id]).map((l) => l.id);
  const stale = Object.keys(clips).filter((id) => !ids.has(id));
  // A take much longer than the line allows will overrun its cutscene shot.
  const long = script.filter((l) => clips[l.id] && clips[l.id].seconds > l.seconds * 1.8 + 1).map((l) => l.id);
  return { total: script.length, recorded: script.length - missing.length, missing, stale, long };
}

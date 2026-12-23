/**
 * Voice casting (V1): which neural voice speaks each character's lines.
 * The clips in public/voice/en are made offline, so the game itself never
 * runs a voice model. The main cast (the Scribe, Rhea, the villains, the
 * Wardens, Akane and every hero) was voiced with ElevenLabs (see
 * scripts/elevenlabs/voices.json); everyone else with Kokoro-82M (an open,
 * Apache-2.0 text-to-speech model) by scripts/voice-gen.py, cast below. Casting is deterministic: a speaker
 * keeps the same voice in every scene, and regenerating gives the same cast.
 *
 *  - The Scribe narrates (the title intro, recaps, the story's narration)
 *    in a deep, slow storyteller's voice.
 *  - Villains and Wardens are deeper still, pitched down.
 *  - Everyone else gets a man's or woman's voice from a pool, picked by
 *    their name; elders speak a little slower and lower.
 */
import { speakerGender, speakerVoice } from './voices';
import type { VoiceKind } from './barks';
import { VILLAINS } from './villains';

/**
 * How Kokoro reads a line: English (a = American, b = British voices), or
 * one of the other languages Kokoro speaks (W1). Chinese and Japanese are
 * phonemised with misaki; the rest with espeak-ng.
 */
export type KokoroLang = 'en-us' | 'en-gb' | 'cmn' | 'ja' | 'es' | 'es-419' | 'fr-fr' | 'it' | 'pt-br' | 'hi';

export interface Casting {
  /** A Kokoro voice, or a blend: 'am_michael:0.55+am_onyx:0.45'. */
  voice: string;
  /** Speaking rate (1 = Kokoro's normal pace). */
  speed: number;
  /** Pitch shift in semitones (formants kept), applied after synthesis. */
  pitch: number;
  lang: KokoroLang;
}

/** The narrator of the title intro and the story. */
export const NARRATOR = 'The Scribe';

/** The best-sounding English voices, men and women. */
const MEN = ['am_michael', 'am_fenrir', 'am_puck', 'bm_fable', 'bm_george', 'bm_lewis', 'bm_daniel'] as const;
const WOMEN = ['af_heart', 'af_bella', 'bf_emma', 'af_nicole', 'af_aoede', 'af_kore', 'af_sarah', 'bf_isabella', 'af_nova', 'af_alloy'] as const;

/** Characters with a voice chosen for them. */
const FIXED: Record<string, Casting> = {
  [NARRATOR]: { voice: 'am_michael:0.55+am_onyx:0.45', speed: 0.9, pitch: -1, lang: 'en-us' },
  'Old Scribe Piyal': { voice: 'bm_george:0.6+am_onyx:0.4', speed: 0.88, pitch: -1, lang: 'en-gb' },
  'Archivist Rhea': { voice: 'bf_emma', speed: 0.95, pitch: 0, lang: 'en-gb' },
  'Lord Ashgrave': { voice: 'am_onyx:0.7+bm_george:0.3', speed: 0.86, pitch: -2, lang: 'en-gb' },
  'The Erasure': { voice: 'af_nicole:0.5+am_onyx:0.5', speed: 0.8, pitch: -3, lang: 'en-us' },
  'Morwen, the Grey Lady': { voice: 'bf_isabella', speed: 0.84, pitch: -1.5, lang: 'en-gb' },
  'Lady Hester Vane': { voice: 'bf_emma:0.6+bf_isabella:0.4', speed: 0.92, pitch: -0.5, lang: 'en-gb' },
  'Lunu Yakinni, the Salt Witch': { voice: 'af_nicole', speed: 0.86, pitch: -2, lang: 'en-us' },
  'Minister Gwak': { voice: 'bm_lewis', speed: 0.9, pitch: -1.5, lang: 'en-gb' },
  'Lord Kurogane': { voice: 'am_fenrir:0.6+am_onyx:0.4', speed: 0.88, pitch: -2, lang: 'en-us' },
  'Captain Varga': { voice: 'am_puck', speed: 0.92, pitch: -1, lang: 'en-us' },
  'Thane Corrach': { voice: 'bm_daniel:0.5+am_onyx:0.5', speed: 0.86, pitch: -3, lang: 'en-gb' },
  'Brother Malverne': { voice: 'bm_george', speed: 0.88, pitch: -2, lang: 'en-gb' },
  'The Ten-Faced Shadow': { voice: 'am_onyx', speed: 0.82, pitch: -4, lang: 'en-us' },
};

/** 32-bit FNV-1a, as voiceId uses. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

const langOf = (voice: string): KokoroLang => (voice.startsWith('b') ? 'en-gb' : 'en-us');

/** A villain of the Red Quill, a Warden, or a demon. */
export function isVillain(speaker: string): boolean {
  if (VILLAINS[speaker]) return true;
  const kind = speakerVoice(speaker);
  return kind === 'warden' || kind === 'brute' || kind === 'yaksha' || /lamp-eater|shadow|mahasona|maha kola|witch|\bblot\b/i.test(speaker);
}

/** Generic barks ('bark:<voice>'): one voice per kind of speaker. */
const BARKERS: Record<VoiceKind, Casting> = {
  yaksha: { voice: 'am_onyx:0.7+am_fenrir:0.3', speed: 0.92, pitch: -3, lang: 'en-us' },
  brute: { voice: 'am_onyx:0.6+bm_daniel:0.4', speed: 0.85, pitch: -4.5, lang: 'en-gb' },
  warden: { voice: 'am_onyx', speed: 0.84, pitch: -3.5, lang: 'en-us' },
  man: { voice: 'am_michael', speed: 1, pitch: 0, lang: 'en-us' },
  woman: { voice: 'af_heart', speed: 1, pitch: 0, lang: 'en-us' },
  elder: { voice: 'bm_george', speed: 0.88, pitch: -1, lang: 'en-gb' },
  child: { voice: 'af_sky', speed: 1.05, pitch: 3, lang: 'en-us' },
  ally: { voice: 'am_puck', speed: 1.02, pitch: 0, lang: 'en-us' },
};

/**
 * Voiced translations (W1): the game languages Kokoro can speak, with that
 * language's own voices. Where a language has only one or two voices of a
 * sex, each speaker's native voice is blended with a little of their English
 * voice (same hash), so a cast of dozens still sounds like different people,
 * while the native voice carries the accent.
 */
interface LangVoices {
  lang: KokoroLang;
  men: readonly string[];
  women: readonly string[];
}

export const VOICED_LANGUAGES: Record<string, LangVoices> = {
  'zh-cn': { lang: 'cmn', men: ['zm_yunjian', 'zm_yunxi', 'zm_yunyang', 'zm_yunxia'], women: ['zf_xiaoxiao', 'zf_xiaoyi', 'zf_xiaobei', 'zf_xiaoni'] },
  'zh-tw': { lang: 'cmn', men: ['zm_yunjian', 'zm_yunxi', 'zm_yunyang', 'zm_yunxia'], women: ['zf_xiaoxiao', 'zf_xiaoyi', 'zf_xiaobei', 'zf_xiaoni'] },
  ja: { lang: 'ja', men: ['jm_kumo'], women: ['jf_alpha', 'jf_gongitsune', 'jf_tebukuro', 'jf_nezumi'] },
  es: { lang: 'es', men: ['em_alex', 'em_santa'], women: ['ef_dora'] },
  // Latin American Spanish (W2): the same voices, read with espeak's Latin American accent (seseo: "gracias" with an s, not a lisp).
  'es-419': { lang: 'es-419', men: ['em_alex', 'em_santa'], women: ['ef_dora'] },
  // Kokoro has no French man: men speak French with the English men's voices (the phonemes carry the language).
  fr: { lang: 'fr-fr', men: ['bm_george', 'bm_lewis', 'am_michael'], women: ['ff_siwis'] },
  it: { lang: 'it', men: ['im_nicola'], women: ['if_sara'] },
  'pt-br': { lang: 'pt-br', men: ['pm_alex', 'pm_santa'], women: ['pf_dora'] },
  hi: { lang: 'hi', men: ['hm_omega', 'hm_psi'], women: ['hf_alpha', 'hf_beta'] },
};

/** The first (or only) voice in a blend spec. */
const mainVoice = (spec: string): string => spec.split('+')[0].split(':')[0];

/** A speaker's casting in a voiced translation: the same character (sex, age, villainy, pace, pitch) in that language. */
function castIn(speaker: string, en: Casting, lv: LangVoices): Casting {
  const female = mainVoice(en.voice)[1] === 'f';
  const pool = female ? lv.women : lv.men;
  const h = hash(speaker);
  let native = pool[h % pool.length];
  // Deep characters (the narrator, villains, Wardens) take the deepest native voice, with English depth mixed in.
  const deep = en.pitch <= -1.5 || speaker === NARRATOR;
  if (deep && !female) native = lv.men[0];
  const english = mainVoice(en.voice);
  // Native voice first; a share of the English voice adds character (more when the language has few voices).
  const share = deep ? 0.35 : pool.length <= 2 ? 0.3 : 0.15;
  const voice = english === native ? native : `${native}:${(1 - share).toFixed(2)}+${english}:${share.toFixed(2)}`;
  return { voice, speed: en.speed, pitch: en.pitch, lang: lv.lang };
}

/** The voice for a speaker. Unknown names still get a stable voice of the right sex. */
export function castFor(speaker: string, gameLang = 'en'): Casting {
  const en = castEnglish(speaker);
  const lv = VOICED_LANGUAGES[gameLang];
  return lv ? castIn(speaker, en, lv) : en;
}

function castEnglish(speaker: string): Casting {
  const fixed = FIXED[speaker];
  if (fixed) return fixed;
  if (speaker.startsWith('bark:')) return BARKERS[speaker.slice(5) as VoiceKind] ?? BARKERS.man;
  const female = speakerGender(speaker) === 'f';
  const h = hash(speaker);
  if (isVillain(speaker)) {
    if (female) return { voice: 'bf_isabella', speed: 0.86, pitch: -1.5, lang: 'en-gb' };
    // Wardens and demons: the deepest voice, slowed and pitched well down.
    return { voice: 'am_onyx', speed: 0.84, pitch: -3.5, lang: 'en-us' };
  }
  const elder = speakerVoice(speaker) === 'elder';
  const pool = female ? WOMEN : MEN;
  const voice = pool[h % pool.length];
  return { voice, speed: elder ? 0.87 : 0.96, pitch: elder ? -1 : 0, lang: langOf(voice) };
}

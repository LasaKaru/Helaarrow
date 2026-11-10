import * as THREE from 'three';
import { BASE_LANG, type Lang } from '../i18n';
import { BARK_RANGE, VOICE_OF, barkVolume, pickLine, type BarkKey, type VoiceKind } from '../../shared/barks';
import { barkSpeaker, voiceId } from '../../shared/voicescript';
import { VoiceClips } from './VoiceClips';

export interface VoiceHost {
  /** Where the listener (camera / player) is. */
  listener(): THREE.Vector3;
  /** A speech bubble above the speaker. */
  bubble(pos: THREE.Vector3, text: string, voice: VoiceKind): void;
  /** Optional caption line (sound captions setting). */
  caption(text: string): void;
  /** Monster texture under Yaksha lines. */
  growl(pitch: number, gain: number): void;
  /** Where recorded clips play (G27); null until audio has started. */
  audioOut?(): { ctx: AudioContext; dest: AudioNode } | null;
}

/**
 * Spoken barks (README §21.3) with the browser's speech synthesiser: an
 * English (preferably British) voice, pitched and paced per character type.
 * Lines are rate limited globally and per speaker, fade with distance, and
 * always appear as speech bubbles, so the game still talks with no voices
 * installed or voices switched off.
 */
export class Voice {
  enabled = true;
  volume = 0.8;
  /** Cutscene recordings: the player's language (when it has them) or always English (W1). */
  voiceLanguage: 'auto' | 'en' = 'auto';
  private readonly synth: SpeechSynthesis | null = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  private voices: SpeechSynthesisVoice[] = [];
  private lastAt = -10;
  private readonly speakerAt = new Map<string, number>();
  private readonly lastLine = new Map<BarkKey, string>();
  private priorityNow = 0;
  private busyUntil = 0;

  /** Recorded takes (G27): played instead of the synthesiser whenever a line has one. */
  readonly clips: VoiceClips;

  constructor(private readonly host: VoiceHost) {
    this.clips = new VoiceClips(() => host.audioOut?.() ?? null);
    void this.clips.load('en');
    const load = (): void => { this.voices = this.synth?.getVoices() ?? []; };
    load();
    this.synth?.addEventListener?.('voiceschanged', load);
  }

  private pick(female: boolean, lang = 'en'): SpeechSynthesisVoice | null {
    if (this.voices.length === 0) return null;
    const want = lang.toLowerCase();
    const local = this.voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(want.split('-')[0]));
    const en = this.voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    const pool = want.startsWith('en') ? (en.length ? en : this.voices) : local.length ? local : en.length ? en : this.voices;
    if (!want.startsWith('en') && local.length) {
      const exact = local.filter((v) => v.lang.toLowerCase().replace('_', '-') === want);
      const list = exact.length ? exact : local;
      const g = list.filter((v) => (female ? /female|woman/i : /male|man/i).test(v.name));
      return g[0] ?? list[0];
    }
    const gb = pool.filter((v) => /gb|uk/i.test(v.lang) || /british|uk|daniel|kate|serena|arthur|libby|ryan/i.test(v.name));
    const byGender = (list: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] =>
      list.filter((v) => (female ? /female|woman|kate|serena|libby|sonia|samantha|victoria|zira|susan|hazel/i : /male|man|daniel|arthur|ryan|george|alex|fred|david|mark/i).test(v.name));
    return byGender(gb)[0] ?? gb[0] ?? byGender(pool)[0] ?? pool[0];
  }

  /**
   * Say a bark. `speaker` throttles one character; `priority` lets alarms cut
   * in over chatter. Returns the line (or null when it was skipped).
   */
  say(key: BarkKey, pos: THREE.Vector3, voice: VoiceKind, speaker: string, priority = 1, cooldown = 6): string | null {
    const now = performance.now() / 1000;
    const d = pos.distanceTo(this.host.listener());
    if (d > BARK_RANGE) return null;
    if ((this.speakerAt.get(speaker) ?? -99) + cooldown > now) return null;
    // One voice at a time unless this one matters more.
    if (now < this.busyUntil && priority <= this.priorityNow) return null;
    if (now - this.lastAt < 0.7 && priority <= this.priorityNow) return null;
    const line = pickLine(key, Math.random, this.lastLine.get(key));
    this.lastLine.set(key, line);
    this.speakerAt.set(speaker, now);
    if (this.speakerAt.size > 400) this.speakerAt.clear();
    this.lastAt = now;
    this.priorityNow = priority;
    this.busyUntil = now + 0.6 + line.length * 0.06;
    const prof = VOICE_OF[voice];
    this.host.bubble(pos, line, voice);
    this.host.caption(line);
    const vol = barkVolume(d) * this.volume;
    if (prof.growl > 0) this.host.growl(prof.growl, 0.5 * vol);
    // A recorded take of this bark (G27; barks are recorded in English).
    if (this.enabled && vol > 0.02 && this.clips.play('en', voiceId(barkSpeaker(voice), line), Math.min(1, vol))) return line;
    if (this.enabled && this.synth && vol > 0.02) {
      if (priority > 1) this.synth.cancel();
      const u = new SpeechSynthesisUtterance(line);
      u.lang = 'en-GB';
      const v = this.pick(prof.female);
      if (v) u.voice = v;
      u.pitch = prof.pitch;
      u.rate = prof.rate;
      u.volume = Math.min(1, vol);
      this.synth.speak(u);
    }
    return line;
  }

  /** Which language's take of a line to play: the player's (when recorded, unless English voices are chosen), else English. */
  private clipLang(lang: string, id: string): string {
    if (this.voiceLanguage !== 'auto') return 'en';
    // A regional variant without its own take plays its base language's (es-419 → es, W2), then English.
    for (const code of clipLangs(lang)) if (this.clips.seconds(code, id) !== null) return code;
    return 'en';
  }

  /** True when a voice for this language is installed (cutscenes fall back to subtitles only). */
  hasVoice(lang: string): boolean {
    const l = lang.toLowerCase().split('-')[0];
    return this.voices.some((v) => v.lang.toLowerCase().startsWith(l));
  }

  /** The last cutscene line played a recorded (or neural) take, so its length is exact. */
  recorded = false;

  /**
   * Play the recorded take of a line (G27, V1): in the player's language,
   * else the English take under translated subtitles. Returns its length,
   * or null when there is none (or voices are off).
   */
  take(speaker: string, english: string, lang: string): number | null {
    const id = voiceId(speaker, english);
    const code = this.clipLang(lang, id);
    const take = this.clips.seconds(code, id);
    this.recorded = false;
    if (!this.enabled || take === null || !this.clips.play(code, id, Math.min(1, this.volume))) return null;
    this.synth?.cancel();
    this.busyUntil = performance.now() / 1000 + take;
    this.priorityNow = 3;
    this.recorded = true;
    return take;
  }

  /**
   * Speak a cutscene line in the player's language (README §21.3). Cuts off
   * whatever was playing. Returns how long the line will take.
   */
  line(text: string, voice: VoiceKind, lang: string, speaker = '', english = text): number {
    const take = this.take(speaker, english, lang);
    if (take !== null) return take;
    const dur = 0.6 + text.length * 0.06;
    this.busyUntil = performance.now() / 1000 + dur;
    this.priorityNow = 3;
    if (!this.enabled || !this.synth) return dur;
    this.synth.cancel();
    if (!this.hasVoice(lang) && !lang.toLowerCase().startsWith('en')) return dur;
    const prof = VOICE_OF[voice];
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    const v = this.pick(prof.female, lang);
    if (v) u.voice = v;
    // Cutscene voices stay intelligible: monsters are deep but never unreadable.
    u.pitch = Math.max(0.3, prof.pitch);
    u.rate = Math.max(0.8, prof.rate) * 0.95;
    u.volume = Math.min(1, this.volume);
    this.synth.speak(u);
    if (prof.growl > 0) this.host.growl(prof.growl, 0.3 * this.volume);
    return dur;
  }

  /** Start fetching the takes of lines about to be spoken (a cutscene's, the intro's), so none starts late. */
  prefetch(lines: readonly { speaker: string; text: string }[], lang: string): void {
    if (!this.enabled) return;
    for (const l of lines) {
      const id = voiceId(l.speaker, l.text);
      this.clips.prefetch(this.clipLang(lang, id), id);
    }
  }

  stop(): void {
    this.synth?.cancel();
    this.clips.stop();
  }

  /** Load the recordings for the player's language (BCP 47 tag or interface id). */
  useLanguage(lang: string): void {
    for (const code of clipLangs(lang)) void this.clips.load(code);
  }
}

/** Interface language id for a BCP 47 tag ('zh-CN' → 'zh-cn', 'pt-BR' → 'pt-br'). */
function langCode(tag: string): string {
  return tag.toLowerCase();
}

/** Recordings to look in for a language: its own, then its base language's for a regional variant (W2). */
export function clipLangs(tag: string): string[] {
  const code = langCode(tag);
  const base = BASE_LANG[code as Lang];
  return base ? [code, base] : [code];
}

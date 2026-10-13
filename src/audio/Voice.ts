import * as THREE from 'three';
import { BARK_RANGE, VOICE_OF, barkVolume, pickLine, type BarkKey, type VoiceKind } from '../../shared/barks';

export interface VoiceHost {
  /** Where the listener (camera / player) is. */
  listener(): THREE.Vector3;
  /** A speech bubble above the speaker. */
  bubble(pos: THREE.Vector3, text: string, voice: VoiceKind): void;
  /** Optional caption line (sound captions setting). */
  caption(text: string): void;
  /** Monster texture under Yaksha lines. */
  growl(pitch: number, gain: number): void;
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
  private readonly synth: SpeechSynthesis | null = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  private voices: SpeechSynthesisVoice[] = [];
  private lastAt = -10;
  private readonly speakerAt = new Map<string, number>();
  private readonly lastLine = new Map<BarkKey, string>();
  private priorityNow = 0;
  private busyUntil = 0;

  constructor(private readonly host: VoiceHost) {
    const load = (): void => { this.voices = this.synth?.getVoices() ?? []; };
    load();
    this.synth?.addEventListener?.('voiceschanged', load);
  }

  private pick(female: boolean): SpeechSynthesisVoice | null {
    if (this.voices.length === 0) return null;
    const en = this.voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    const pool = en.length ? en : this.voices;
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

  stop(): void {
    this.synth?.cancel();
  }
}

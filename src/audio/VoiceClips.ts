import { parseManifest, type VoiceManifest } from '../../shared/voicescript';

type Out = { ctx: AudioContext; dest: AudioNode } | null;

/**
 * Recorded voice clips (G27). Each language may ship public/voice/<lang>/
 * with a manifest (written by `npm run voice:check`) and a clip per line
 * id. Cutscene lines use the player's language; barks use English (they
 * aren't translated). A missing manifest just means "no recordings": the
 * synthesiser speaks instead. Clips decode on first use and a few stay
 * cached; an analyser reports the current loudness for lip movement.
 */
export class VoiceClips {
  private readonly manifests = new Map<string, VoiceManifest | null>();
  private readonly cache = new Map<string, Promise<AudioBuffer | null>>();
  private source: AudioBufferSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private readonly samples = new Float32Array(256);

  constructor(private readonly out: () => Out, private readonly base = import.meta.env.BASE_URL ?? '/') {}

  /** Fetch a language's manifest (once). */
  load(lang: string): Promise<void> {
    if (this.manifests.has(lang)) return Promise.resolve();
    this.manifests.set(lang, null);
    return fetch(`${this.base}voice/${lang}/manifest.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((raw) => { this.manifests.set(lang, parseManifest(raw)); })
      .catch(() => undefined);
  }

  /** Length of the recording of this line in this language, or null when there isn't one. */
  seconds(lang: string, id: string): number | null {
    return this.manifests.get(lang)?.clips[id]?.seconds ?? null;
  }

  /** The decoded clip (fetched once, a few dozen kept). */
  private buffer(lang: string, file: string, ctx: AudioContext): Promise<AudioBuffer | null> {
    const url = `${this.base}voice/${lang}/${file}`;
    let buf = this.cache.get(url);
    if (!buf) {
      buf = fetch(url).then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).catch(() => null);
      this.cache.set(url, buf);
      if (this.cache.size > 40) this.cache.delete(this.cache.keys().next().value!);
    }
    return buf;
  }

  /** Fetch and decode a clip ahead of time, so it starts on cue. */
  prefetch(lang: string, id: string): void {
    const clip = this.manifests.get(lang)?.clips[id];
    const out = this.out();
    if (clip && out) void this.buffer(lang, clip.file, out.ctx);
  }

  /** Play a recording (cutting off the last one). Returns false when it can't play (no clip, no audio yet). */
  play(lang: string, id: string, volume: number): boolean {
    const clip = this.manifests.get(lang)?.clips[id];
    const out = this.out();
    if (!clip || !out) return false;
    this.stop();
    const buf = this.buffer(lang, clip.file, out.ctx);
    const token = {};
    this.playing = token;
    void buf.then((b) => {
      if (!b || this.playing !== token) return;
      const src = out.ctx.createBufferSource();
      src.buffer = b;
      const gain = out.ctx.createGain();
      gain.gain.value = volume;
      const an = out.ctx.createAnalyser();
      an.fftSize = 256;
      src.connect(gain).connect(an).connect(out.dest);
      src.onended = () => { if (this.source === src) { this.source = null; this.analyser = null; } };
      src.start();
      this.source = src;
      this.analyser = an;
    });
    return true;
  }

  private playing: object | null = null;

  /** Loudness of the clip playing now, 0..1 (drives the speaker's mouth). */
  level(): number {
    if (!this.analyser) return 0;
    this.analyser.getFloatTimeDomainData(this.samples);
    let sum = 0;
    for (const v of this.samples) sum += v * v;
    return Math.min(1, Math.sqrt(sum / this.samples.length) * 4);
  }

  get active(): boolean {
    return this.source !== null;
  }

  stop(): void {
    this.playing = null;
    try { this.source?.stop(); } catch { /* already ended */ }
    this.source = null;
    this.analyser = null;
  }
}

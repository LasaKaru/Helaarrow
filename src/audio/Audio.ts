/**
 * Procedural audio (README §21). Every sound is synthesised with the Web
 * Audio API, so the game ships without audio files and each sound varies a
 * little every time it plays.
 *
 * Music: an adaptive procedural score (see Music.ts) — Geta Bera / Yak Bera
 * drums, flute and strings in each zone's scale, moving between cues as the
 * game state changes.
 */
import { MusicDirector } from './Music';
import { pickCue, type MusicState, type Stinger } from '../../shared/music';
import type { CityStyle } from '../../shared/terrain';

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private music!: GainNode;
  private noiseBuf!: AudioBuffer;
  private windGain!: GainNode;
  private rainGain!: GainNode;
  private rain = 0;
  /** Inside a city (0..1): crowd murmur, cobble footsteps, bells. */
  private city = 0;
  private crowdGain: GainNode | null = null;
  private birdT = 3;
  /** Daylight and fair weather enable birdsong. */
  birds = true;
  private gust = 0;
  private drawNode: { src: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  music_: MusicDirector | null = null;
  private zone = 0;
  private adaptive = true;
  private volumes = { master: 0.8, music: 0.5, sfx: 0.9 };
  private duck = 1;

  /** Where recorded voice clips play (G27): the audio context and the master bus, once audio has started. */
  voiceOut(): { ctx: AudioContext; dest: AudioNode } | null {
    return this.ctx ? { ctx: this.ctx, dest: this.master } : null;
  }

  /** Must be called from a user gesture (browser autoplay policy). */
  init(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.connect(this.master);
    this.applyVolumes();

    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // Ambient wind loop through the grass.
    const wind = ctx.createBufferSource();
    wind.buffer = this.noiseBuf;
    wind.loop = true;
    const wf = ctx.createBiquadFilter();
    wf.type = 'bandpass';
    wf.frequency.value = 500;
    wf.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.13;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain).connect(wf.frequency);
    lfo.start();
    wind.connect(wf).connect(this.windGain).connect(this.sfx);
    wind.start();

    // Rain bed: hissing high noise plus a soft low patter, silent until it rains.
    const rain = ctx.createBufferSource();
    rain.buffer = this.noiseBuf;
    rain.loop = true;
    rain.playbackRate.value = 0.8;
    const rf = ctx.createBiquadFilter();
    rf.type = 'highpass';
    rf.frequency.value = 1800;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rain.connect(rf).connect(this.rainGain).connect(this.sfx);
    rain.start(0, 0.7);

    this.music_ = new MusicDirector(ctx, this.music, this.noiseBuf);
    this.music_.setZone(this.zone);
    this.music_.adaptive = this.adaptive;
  }

  setVolumes(master: number, music: number, sfx: number): void {
    this.volumes = { master, music, sfx };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    this.master.gain.value = this.volumes.master;
    this.music.gain.cancelScheduledValues(this.ctx.currentTime);
    this.music.gain.value = this.volumes.music * 0.6;
    this.sfx.gain.value = this.volumes.sfx * this.duck;
  }

  /** Lower the score under a spoken line of `seconds` (V1), then bring it back up. */
  duckMusic(seconds: number): void {
    if (!this.ctx) return;
    const g = this.music.gain, now = this.ctx.currentTime, full = this.volumes.music * 0.6;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(full * 0.4, now + 0.25);
    g.setValueAtTime(full * 0.4, now + Math.max(0.3, seconds));
    g.linearRampToValueAtTime(full, now + seconds + 0.9);
  }

  /** Scale sound effects (quieter battle behind the title menu). */
  setSfxDuck(k: number): void {
    if (Math.abs(k - this.duck) < 1e-3) return;
    this.duck = k;
    this.applyVolumes();
  }

  /** Tell the score what the game is doing; it picks the cue and intensity. */
  setMusic(state: MusicState): void {
    const { cue, intensity } = pickCue(state);
    this.music_?.set(cue, intensity);
  }

  setZone(zone: number): void {
    this.zone = zone;
    this.music_?.setZone(zone);
  }

  /** Inside a secret city's walls (its tune), or null. */
  setCityMusic(style: CityStyle | null): void {
    this.music_?.setCity(style);
  }

  get musicTheme(): string {
    return this.music_?.themeName ?? '';
  }

  /** Off = drums-only bed (Settings). */
  setAdaptiveMusic(on: boolean): void {
    this.adaptive = on;
    if (this.music_) this.music_.adaptive = on;
  }

  private recordDest: MediaStreamAudioDestinationNode | null = null;

  /** Everything you hear, as a MediaStream (trailer recordings). */
  stream(): MediaStream | null {
    if (!this.ctx) return null;
    if (!this.recordDest) {
      this.recordDest = this.ctx.createMediaStreamDestination();
      this.master.connect(this.recordDest);
    }
    return this.recordDest.stream;
  }

  stinger(kind: Stinger): void {
    this.music_?.stinger(kind);
  }

  get musicCue(): string {
    return this.music_?.cue ?? 'silence';
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  resume(): void {
    void this.ctx?.resume();
  }

  // --- Low-level voices --------------------------------------------------------------------
  private noise(dur: number, freq: number, q: number, gain: number, type: BiquadFilterType = 'bandpass', sweepTo?: number, dest?: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo !== undefined) f.frequency.exponentialRampToValueAtTime(Math.max(20, sweepTo), t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest ?? this.sfx);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  private tone(freq: number, dur: number, gain: number, type: OscillatorType = 'sine', slideTo?: number, delay = 0, dest?: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo !== undefined) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest ?? this.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  // --- Game sounds -------------------------------------------------------------------------
  drawStart(): void {
    const ctx = this.ctx;
    if (!ctx || this.drawNode) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 300;
    filter.Q.value = 8;
    const gain = ctx.createGain();
    gain.gain.value = 0.0;
    src.connect(filter).connect(gain).connect(this.sfx);
    src.start();
    this.drawNode = { src, gain, filter };
    this.tone(1800, 0.05, 0.08, 'square'); // nock click
  }

  drawUpdate(draw: number): void {
    if (!this.drawNode || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.drawNode.filter.frequency.setTargetAtTime(250 + draw * 900, t, 0.05);
    this.drawNode.gain.gain.setTargetAtTime(draw < 0.99 ? 0.12 * draw : 0.03, t, 0.05);
  }

  drawStop(): void {
    if (!this.drawNode || !this.ctx) return;
    const n = this.drawNode;
    n.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    n.src.stop(this.ctx.currentTime + 0.1);
    this.drawNode = null;
  }

  perfectWindow(): void {
    this.tone(1320, 0.12, 0.08, 'triangle');
    this.tone(1980, 0.18, 0.05, 'sine', undefined, 0.04);
  }

  release(power: number, perfect: boolean): void {
    this.tone(110 + power * 40, 0.25, 0.35, 'triangle', 55);
    this.noise(0.25, 1800, 1.2, 0.25 * power, 'bandpass', 600);
    if (perfect) this.tone(880, 0.3, 0.12, 'sine', 1760);
  }

  hit(head: boolean): void {
    this.noise(0.12, 900, 0.8, 0.5, 'lowpass', 200);
    this.tone(head ? 520 : 180, 0.12, 0.3, 'square', head ? 260 : 90);
    if (head) this.tone(1400, 0.15, 0.1, 'sine', 2100, 0.03);
  }

  thud(): void {
    this.noise(0.1, 600, 1, 0.25, 'lowpass', 150);
  }

  /** Accessibility: called with a caption for notable sounds (sound captions). */
  onCue: ((text: string) => void) | null = null;

  explosion(): void {
    this.onCue?.('[Explosion]');
    this.noise(0.7, 1200, 0.7, 0.7, 'lowpass', 80);
    this.tone(70, 0.5, 0.45, 'sine', 35);
  }

  /** A festival rocket bursting (G6): the crack and a trailing crackle, quieter with distance (0..1). */
  firework(near = 1): void {
    const k = Math.max(0.05, Math.min(1, near));
    this.onCue?.('[Fireworks]');
    this.noise(0.5, 900, 0.8, 0.35 * k, 'lowpass', 120);
    for (let i = 0; i < 5; i++) this.tone(2400 + i * 300, 0.05, 0.03 * k, 'square', undefined, 0.5 + i * 0.07);
  }

  tether(): void {
    this.tone(300, 0.35, 0.15, 'sawtooth', 1200);
  }

  bloom(): void {
    for (let i = 0; i < 4; i++) this.tone([523, 659, 784, 1046][i], 0.5, 0.07, 'sine', undefined, i * 0.07);
  }

  growl(pitch = 1): void {
    this.onCue?.('[Yaksha growls]');
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(85 * pitch, t);
    o.frequency.linearRampToValueAtTime(60 * pitch, t + 0.5);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 500;
    f.Q.value = 3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(f).connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + 0.6);
  }

  swing(): void {
    this.noise(0.3, 400, 1.5, 0.3, 'bandpass', 1500);
  }

  slam(): void {
    this.onCue?.('[Ground slam]');
    this.noise(0.5, 300, 0.7, 0.8, 'lowpass', 60);
    this.tone(55, 0.4, 0.5, 'sine', 30);
  }

  hurt(): void {
    this.tone(320, 0.18, 0.2, 'square', 160);
    this.noise(0.15, 1500, 1, 0.25, 'bandpass', 400);
  }

  enemyDeath(): void {
    this.tone(200, 0.6, 0.15, 'sawtooth', 40);
    for (let i = 0; i < 5; i++) this.tone(600 + Math.random() * 900, 0.08, 0.05, 'sine', undefined, 0.05 + i * 0.05);
  }

  pickup(): void {
    this.tone(880, 0.08, 0.08, 'sine');
    this.tone(1320, 0.12, 0.07, 'sine', undefined, 0.05);
  }

  flap(): void {
    this.noise(0.12, 700, 1, 0.12, 'lowpass', 250);
  }

  transform(): void {
    this.noise(0.5, 3000, 0.6, 0.35, 'highpass', 400);
    this.tone(220, 0.4, 0.15, 'triangle', 660);
  }

  footstep(): void {
    if (this.city > 0.5) {
      // Cobbles: a short hard click with a little scuff.
      this.noise(0.05, 3800, 2.5, 0.07, 'bandpass', 2400);
      this.tone(170 + Math.random() * 40, 0.04, 0.025, 'triangle');
      return;
    }
    this.noise(0.08, 2600, 0.8, 0.05, 'highpass', 1400);
  }

  /** How much of the city soundscape to play (0 = open country). */
  setCity(k: number): void {
    this.city = Math.max(0, Math.min(1, k));
  }

  private murmur = 0;
  private cheer = 0;
  private cheerGain: GainNode | null = null;

  /** Crowd sound (G7): murmur from how many people are near (0..1), and how loud the cheering is (0..1). */
  setCrowdSound(murmur: number, cheer: number): void {
    this.murmur = Math.max(0, Math.min(1, murmur));
    this.cheer = Math.max(0, Math.min(1, cheer));
  }

  /** One voice through two vowel formants: `syl` syllables of [vowel, pitch, length] (crowd voices, G7). */
  private voice(syl: [number, number, number][], base: number, gain: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || gain <= 0.001) return;
    const FORMANTS = [[730, 1090], [530, 1840], [300, 870], [400, 2000], [570, 840]];
    let t = ctx.currentTime + delay;
    for (const [vowel, pitch, len] of syl) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(base * pitch, t);
      o.frequency.linearRampToValueAtTime(base * pitch * 0.88, t + len);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + 0.03);
      g.gain.setValueAtTime(gain, t + len * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      for (const f of FORMANTS[vowel % FORMANTS.length]) {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = f;
        bp.Q.value = 6;
        o.connect(bp).connect(g);
      }
      g.connect(this.sfx);
      o.start(t);
      o.stop(t + len + 0.05);
      t += len + 0.04;
    }
  }

  /** A stall keeper calling their wares on market day (G7); `seed` picks the voice and the call. */
  marketCall(near: number, seed: number): void {
    if (near <= 0.02) return;
    this.onCue?.('[Market calls]');
    const base = seed < 0.5 ? 140 + seed * 80 : 210 + seed * 70;
    const calls: [number, number, number][][] = [
      [[0, 1.1, 0.18], [4, 1.25, 0.42]],
      [[1, 1, 0.14], [0, 1.15, 0.14], [2, 1.3, 0.45]],
      [[3, 1.2, 0.12], [0, 1.1, 0.12], [0, 1.25, 0.5]],
    ];
    this.voice(calls[Math.floor(seed * 7) % calls.length], base, 0.09 * near);
  }

  /** Children laughing at play (G7). */
  childLaugh(near: number): void {
    if (near <= 0.02) return;
    this.onCue?.('[Children laughing]');
    const n = 3 + Math.floor(Math.random() * 3);
    const syl: [number, number, number][] = [];
    for (let i = 0; i < n; i++) syl.push([0, 1 + i * 0.04 + Math.random() * 0.06, 0.08]);
    this.voice(syl, 420 + Math.random() * 120, 0.07 * near);
  }

  /** A temple gong carrying across the land (G7): low beating partials with a long tail. */
  gong(near: number): void {
    const ctx = this.ctx;
    if (!ctx || near <= 0.02) return;
    this.onCue?.('[Temple gong]');
    const t = ctx.currentTime;
    for (const [f, a, dec] of [[98, 1, 6], [99.6, 0.7, 6], [146, 0.45, 4], [196.5, 0.3, 3], [263, 0.15, 2]] as const) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.11 * a * near, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(g).connect(this.sfx);
      o.start(t);
      o.stop(t + dec + 0.1);
    }
  }

  /** A church / clock-tower bell: inharmonic partials with a long ring. */
  bell(count = 1, dist = 40): void {
    this.onCue?.('[Bell tolls]');
    const ctx = this.ctx;
    if (!ctx) return;
    const near = Math.max(0.15, 1 - dist / 220);
    for (let i = 0; i < count; i++) {
      const t = ctx.currentTime + i * 1.6;
      for (const [r, a] of [[1, 1], [2.0, 0.5], [2.76, 0.35], [5.4, 0.2], [0.5, 0.4]] as const) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = 196 * r;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.09 * a * near, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2 / Math.sqrt(r));
        o.connect(g).connect(this.sfx);
        o.start(t);
        o.stop(t + 3.4);
      }
    }
  }

  /** A single bell or singing-bowl note (puzzle shrines): `note` steps up a pentatonic scale. */
  chime(note: number): void {
    this.onCue?.('[Bell chimes]');
    const ctx = this.ctx;
    if (!ctx) return;
    const steps = [0, 2, 4, 7, 9, 12, 14];
    const f = 392 * Math.pow(2, steps[note % steps.length] / 12);
    const t = ctx.currentTime;
    for (const [r, a] of [[1, 1], [2.0, 0.4], [3.01, 0.2]] as const) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * r;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.08 * a, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2 / r);
      o.connect(g).connect(this.sfx);
      o.start(t);
      o.stop(t + 2.4);
    }
  }

  /** A songbird phrase: quick chirps sweeping up and down. */
  private chirp(): void {
    const n = 2 + Math.floor(Math.random() * 4);
    const base = 2400 + Math.random() * 1800;
    for (let i = 0; i < n; i++) this.tone(base * (1 + Math.random() * 0.2), 0.07, 0.012, 'sine', base * (1.25 + Math.random() * 0.3), i * 0.09);
  }

  jump(): void {
    this.noise(0.15, 1600, 0.8, 0.08, 'bandpass', 800);
  }

  /** Companion pet calls: woof, meow, chitter, peacock cry, baby trumpet. */
  pet(id: string, dist = 0): void {
    const k = Math.max(0.2, 1 - dist / 40);
    switch (id) {
      case 'dog':
        this.onCue?.('[Dog barks]');
        for (const d of [0, 0.22]) {
          window.setTimeout(() => this.noise(0.09, 700, 2, 0.16 * k, 'bandpass', 420), d * 1000);
          this.tone(260, 0.09, 0.08 * k, 'square', 180, d);
        }
        break;
      case 'cat':
        this.onCue?.('[Cat meows]');
        this.tone(620, 0.45, 0.06 * k, 'triangle', 820);
        this.tone(820, 0.3, 0.05 * k, 'triangle', 520, 0.3);
        break;
      case 'mongoose':
        this.onCue?.('[Mongoose chitters]');
        for (let i = 0; i < 6; i++) this.tone(1500 + Math.random() * 500, 0.04, 0.04 * k, 'square', undefined, i * 0.06);
        break;
      case 'peacock':
        this.onCue?.('[Peacock calls]');
        this.tone(900, 0.4, 0.07 * k, 'sawtooth', 1400);
        this.tone(1400, 0.3, 0.05 * k, 'sawtooth', 900, 0.35);
        break;
      case 'calf':
        this.onCue?.('[Elephant calf trumpets]');
        this.tone(330, 0.5, 0.08 * k, 'sawtooth', 620);
        this.tone(660, 0.4, 0.04 * k, 'square', 900, 0.05);
        break;
    }
  }

  /** Stealth tools: whistle, stone landing, rope cut, ink scattered. */
  tactic(kind: 'whistle' | 'stone' | 'cut' | 'scatter'): void {
    if (kind === 'whistle') {
      this.onCue?.('[Whistle]');
      this.tone(1800, 0.18, 0.06, 'sine', 2300);
      this.tone(2300, 0.22, 0.06, 'sine', 1700, 0.22);
    } else if (kind === 'stone') {
      this.onCue?.('[Stone clatters]');
      this.noise(0.06, 3200, 3, 0.12, 'bandpass', 1800);
      this.tone(420, 0.05, 0.05, 'triangle', 300, 0.08);
    } else if (kind === 'cut') {
      this.noise(0.12, 5000, 1.5, 0.1, 'highpass', 2500);
    } else this.noise(0.35, 1200, 0.8, 0.08, 'lowpass', 300);
  }

  /** Eagle cry over a synchronised viewpoint. */
  eagle(): void {
    this.onCue?.('[Eagle cries]');
    this.tone(2600, 0.5, 0.06, 'sawtooth', 1500);
    this.tone(3100, 0.35, 0.04, 'sine', 1800, 0.05);
    this.tone(2400, 0.7, 0.05, 'sawtooth', 1200, 0.55);
    this.noise(0.9, 2000, 0.4, 0.05, 'highpass', 3000);
  }

  /** Silent takedown: a muffled thud and a blade hiss. */
  takedown(): void {
    this.noise(0.18, 4200, 1.2, 0.12, 'bandpass', 1800);
    this.tone(90, 0.18, 0.18, 'sine', 50, 0.06);
  }

  /** Landing in a hay cart. */
  hay(): void {
    this.onCue?.('[Hay rustles]');
    this.noise(0.45, 1800, 0.6, 0.22, 'lowpass', 500);
    this.tone(70, 0.2, 0.12, 'sine', 45);
  }

  /** A sentry has spotted you: a sharp rising sting. */
  spotted(): void {
    this.onCue?.('[Spotted!]');
    this.tone(330, 0.18, 0.09, 'square', 660);
    this.tone(990, 0.22, 0.05, 'triangle', 1320, 0.12);
  }

  horn(): void {
    this.onCue?.('[War horn]');
    // Conch-like call announcing a wave.
    this.tone(196, 1.2, 0.2, 'sawtooth');
    this.tone(196 * 1.5, 1.2, 0.08, 'sine');
  }

  victory(stinger: Stinger = 'victory'): void {
    this.onCue?.('[Victory drums]');
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.6, 0.05, 'triangle', undefined, i * 0.12));
    this.stinger(stinger);
  }

  /** One hoofbeat (weight 0 light horse … 1 elephant footfall). */
  hoof(weight: number): void {
    if (weight > 0.7) {
      this.tone(55, 0.22, 0.16, 'sine', 35);
      this.noise(0.18, 300, 0.7, 0.08, 'lowpass', 120);
      return;
    }
    this.tone(420 + Math.random() * 80, 0.05, 0.05, 'triangle', 260);
    this.noise(0.05, 1800, 2.5, 0.07, 'bandpass', 900);
  }

  /** Mount calls: a horse whinnies, an elephant trumpets. */
  animal(kind: 'horse' | 'elephant'): void {
    if (kind === 'horse') {
      this.onCue?.('[Horse whinnies]');
      for (let i = 0; i < 5; i++) this.tone(880 - i * 70, 0.12, 0.05, 'sawtooth', 700 - i * 60, i * 0.1);
      this.noise(0.3, 600, 1, 0.04, 'bandpass', 300, undefined);
    } else {
      this.onCue?.('[Elephant trumpets]');
      this.tone(220, 0.9, 0.12, 'sawtooth', 480);
      this.tone(440, 0.8, 0.06, 'square', 720, 0.05);
      this.noise(0.8, 900, 1.2, 0.05, 'bandpass', 1600);
    }
  }

  /** Tuk-tuk style double beep. */
  horn2(): void {
    this.tone(520, 0.14, 0.14, 'square');
    this.tone(520, 0.16, 0.14, 'square', undefined, 0.2);
  }

  private engineNodes: { osc: OscillatorNode; sub: OscillatorNode; gain: GainNode; filter: BiquadFilterNode } | null = null;

  /** Engine loop; pass null to stop. rpm 0..1. */
  engine(rpm: number | null): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (rpm === null) {
      if (this.engineNodes) {
        this.engineNodes.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
        const n = this.engineNodes;
        window.setTimeout(() => { n.osc.stop(); n.sub.stop(); }, 400);
        this.engineNodes = null;
      }
      return;
    }
    if (!this.engineNodes) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const sub = ctx.createOscillator();
      sub.type = 'square';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 600;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(filter);
      sub.connect(filter);
      filter.connect(gain).connect(this.sfx);
      osc.start();
      sub.start();
      this.engineNodes = { osc, sub, gain, filter };
    }
    const t = ctx.currentTime;
    const n = this.engineNodes;
    n.osc.frequency.setTargetAtTime(48 + rpm * 120, t, 0.08);
    n.sub.frequency.setTargetAtTime(24 + rpm * 60, t, 0.08);
    n.filter.frequency.setTargetAtTime(400 + rpm * 1400, t, 0.08);
    n.gain.gain.setTargetAtTime(0.05 + rpm * 0.06, t, 0.08);
  }

  /** Title slam: a deep drum hit, a cymbal-like noise wash and a rising horn. */
  titleSlam(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.tone(86, 1.4, 0.7, 'sine', 48, 0, this.music);
    this.tone(172, 0.5, 0.35, 'sine', 96, 0.02, this.music);
    this.noise(1.6, 5200, 0.7, 0.22, 'highpass', 2600, this.music);
    this.tone(146.83, 1.8, 0.16, 'sawtooth', 220, 0.05, this.music);
    this.tone(220, 1.6, 0.12, 'triangle', 293.66, 0.12, this.music);
  }

  /** Rising whistle warning of a heavy attack (lasts about `dur` seconds). */
  telegraph(dur: number): void {
    this.onCue?.('[Heavy attack incoming!]');
    this.tone(320, dur, 0.05, 'triangle', 760);
    this.noise(dur, 900, 2, 0.04, 'bandpass', 2600);
  }

  ui(): void {
    this.tone(1200, 0.05, 0.05, 'square');
  }

  inkSwap(i: number): void {
    this.noise(0.4, 900 + i * 300, 1.5, 0.15, 'bandpass', 3000);
    this.tone([392, 330, 494, 587][i] ?? 440, 0.3, 0.07, 'triangle');
  }

  /** Weather beds: rain hiss (0..1) and extra wind (0..1). */
  setWeather(rain: number, gust: number): void {
    this.rain = rain;
    this.gust = gust;
  }

  /** Thunder: a crack when close, a long low roll when far (dist in metres). */
  thunder(dist: number): void {
    this.onCue?.(dist < 40 ? '[Lightning strikes nearby]' : '[Thunder rolls]');
    const near = Math.max(0, 1 - dist / 120);
    const delay = Math.min(2.5, dist / 340);
    window.setTimeout(() => {
      if (near > 0.5) this.noise(0.35, 3000, 0.5, 0.5 * near, 'highpass', 600);
      this.noise(2.6, 400, 0.6, 0.35 + 0.35 * near, 'lowpass', 40);
      this.tone(48, 1.8, 0.25 + 0.2 * near, 'sine', 30);
    }, delay * 1000);
  }

  update(dt: number, windStrength: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.rainGain.gain.setTargetAtTime(this.rain * 0.13, ctx.currentTime, 0.8);
    windStrength += this.gust * 1.6;
    this.windGain.gain.setTargetAtTime(0.03 + windStrength * 0.04, ctx.currentTime, 0.5);
    // City murmur: band-passed noise swelling like distant conversation.
    if (!this.crowdGain) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      src.playbackRate.value = 0.6;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 620;
      f.Q.value = 1.4;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.37;
      const lg = ctx.createGain();
      lg.gain.value = 260;
      lfo.connect(lg).connect(f.frequency);
      lfo.start();
      this.crowdGain = ctx.createGain();
      this.crowdGain.gain.value = 0;
      src.connect(f).connect(this.crowdGain).connect(this.sfx);
      src.start(0, 0.3);
    }
    // The murmur follows the people around you (G7), with a little left of the city itself.
    this.crowdGain.gain.setTargetAtTime((this.city * 0.012 + this.murmur * 0.07) * (0.75 + 0.25 * Math.sin(ctx.currentTime * 0.9)), ctx.currentTime, 0.8);
    // Cheering: brighter noise with a fast flutter, swelling with the crowd's cheers.
    if (!this.cheerGain) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      src.playbackRate.value = 0.9;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1500;
      f.Q.value = 0.9;
      const trem = ctx.createGain();
      trem.gain.value = 0.7;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 7;
      const lg = ctx.createGain();
      lg.gain.value = 0.3;
      lfo.connect(lg).connect(trem.gain);
      lfo.start();
      this.cheerGain = ctx.createGain();
      this.cheerGain.gain.value = 0;
      src.connect(f).connect(trem).connect(this.cheerGain).connect(this.sfx);
      src.start(0, 1.1);
    }
    this.cheerGain.gain.setTargetAtTime(this.cheer * 0.12, ctx.currentTime, this.cheer > 0.05 ? 0.25 : 0.9);
    // Birdsong in fair weather away from the crowds.
    this.birdT -= dt;
    if (this.birdT <= 0) {
      this.birdT = 2 + Math.random() * 5;
      if (this.birds && this.rain < 0.2 && this.city < 0.6) this.chirp();
    }
    this.music_?.update(dt);
  }
}

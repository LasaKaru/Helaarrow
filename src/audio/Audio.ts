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
import { Soundscape, type MotionState } from './Soundscape';
import { STEPS, muffleFor, type AmbienceState, type Surface } from '../../shared/soundscape';
import { landSound } from '../../shared/soundscape';
import { stepLayer } from '../../shared/samples';
import { Samples } from './Samples';
import { ElBank } from './ElBank';
import { MusicTracks } from './MusicTracks';
import { ambienceMix, trackFor } from '../../shared/elaudio';
import { pickCue, type MusicCue, type MusicState, type Stinger } from '../../shared/music';
import type { CityStyle } from '../../shared/terrain';

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private music!: GainNode;
  private noiseBuf!: AudioBuffer;
  private windGain!: GainNode;
  private windFilter!: BiquadFilterNode;
  /** Lowpass over everything: paused, under the water, or down (A1). */
  private muffle!: BiquadFilterNode;
  /** A soft hall the score and the birds ring in (A1). */
  private reverb!: ConvolverNode;
  /** Ambient calls: dry to the effects bus, and a little into the hall. */
  private air!: GainNode;
  soundscape: Soundscape | null = null;
  /** Recorded CC0 layer under the synthesis (P5). */
  samples: Samples | null = null;
  /** Recorded effects and ambience beds (ElevenLabs); the synthesis is the fallback. */
  el: ElBank | null = null;
  /** The recorded score; the procedural MusicDirector plays wherever it has no track. */
  tracks: MusicTracks | null = null;
  private cityStyle: CityStyle | null = null;
  private cue: MusicCue = 'silence';
  /** A track that plays whatever the cue (the ending's theme), or null. */
  private theme: string | null = null;
  private birdBed: GainNode | null = null;
  /** Seconds until the next breeze through a temple's or a bazaar's wind chimes. */
  private chimeIn = 12;
  private birdLoop = false;
  /** What the ground under the player sounds like. */
  private surface: Surface = 'grass';
  private env: Omit<AmbienceState, 'rain' | 'city'> = { zone: 0, night: 0, water: 0, season: null, cave: false, underwater: false };
  private muffleState = { paused: false, underwater: false, downed: false };
  private rainGain!: GainNode;
  private rain = 0;
  /** Inside a city (0..1): crowd murmur, cobble footsteps, bells. */
  private city = 0;
  private crowdGain: GainNode | null = null;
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
      if (!this.away && !this.held) void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.muffle = ctx.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.muffle.frequency.value = 20000;
    this.muffle.Q.value = 0.5;
    // A calm master: the hiss above 7 kHz eased down, and a gentle limiter so a crowd of sounds at once never
    // clips into a harsh crackle (it only touches the loudest moments).
    const soften = ctx.createBiquadFilter();
    soften.type = 'highshelf';
    soften.frequency.value = 7000;
    soften.gain.value = -5;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -16;
    limit.knee.value = 12;
    limit.ratio.value = 4;
    limit.attack.value = 0.006;
    limit.release.value = 0.25;
    this.master.connect(soften).connect(limit).connect(this.muffle).connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.connect(this.master);
    // A generated hall: the calm score and distant birdsong ring out softly in it.
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = hallImpulse(ctx, 2.8);
    const wet = ctx.createGain();
    wet.gain.value = 0.32;
    this.reverb.connect(wet).connect(this.master);
    this.music.connect(this.reverb);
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
    wf.frequency.value = 380;
    wf.Q.value = 0.8;
    this.windFilter = wf;
    this.windGain = ctx.createGain();
    // A soft breath of wind under everything, not a hiss.
    this.windGain.gain.value = 0.025;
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

    this.air = ctx.createGain();
    this.air.connect(this.sfx);
    const send = ctx.createGain();
    send.gain.value = 0.5;
    this.air.connect(send).connect(this.reverb);
    this.soundscape = new Soundscape(ctx, this.sfx, this.air, this.noiseBuf);
    this.soundscape.setZone(this.zone);
    this.soundscape.onCaption = (text) => this.onCue?.(text);
    this.samples = new Samples(ctx, this.sfx);
    this.birdBed = ctx.createGain();
    this.birdBed.gain.value = 0;
    this.birdBed.connect(this.sfx);
    void this.samples.load();
    this.el = new ElBank(ctx, this.sfx);
    void this.el.load();

    this.music_ = new MusicDirector(ctx, this.music, this.noiseBuf);
    this.music_.setZone(this.zone);
    this.music_.adaptive = this.adaptive;
    this.tracks = new MusicTracks(ctx, this.music);
    this.tracks.preloadStingers(['victory', 'defeat', 'banner', 'wave', 'levelup', 'achievement', 'discovery', 'phase']);
    this.syncTracks();
  }

  /** Play a recorded effect; false when it has not loaded (the caller synthesises instead). */
  private rec(name: string, gain = 1, rate = 1, extra: { cutoff?: number; delay?: number; dest?: AudioNode } = {}): boolean {
    return this.el?.play(name, { gain, rate, ...extra }) ?? false;
  }

  /** A little pitch variety for recorded effects (± `a`). */
  private jr(a = 0.06): number {
    return 1 + (Math.random() * 2 - 1) * a;
  }

  /** The recorded track for what the game is doing (none with the adaptive soundtrack off: drums only). */
  private syncTracks(): void {
    if (this.theme) this.tracks?.set(this.theme, false);
    else this.tracks?.set(this.adaptive ? trackFor(this.cue, this.zone, this.cityStyle) : null);
  }

  /** Play one track over everything (the ending's theme); null gives the score back to the game. */
  setTheme(id: string | null): void {
    this.theme = id;
    this.syncTracks();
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
    if (cue !== this.cue) {
      this.cue = cue;
      this.syncTracks();
    }
  }

  setZone(zone: number): void {
    this.zone = zone;
    this.env.zone = zone;
    this.soundscape?.setZone(zone);
    this.music_?.setZone(zone);
    this.syncTracks();
  }

  /** Inside a secret city's walls (its tune), or null. */
  setCityMusic(style: CityStyle | null): void {
    this.music_?.setCity(style);
    this.cityStyle = style;
    this.syncTracks();
  }

  get musicTheme(): string {
    return this.music_?.themeName ?? '';
  }

  /** Off = drums-only bed (Settings). */
  setAdaptiveMusic(on: boolean): void {
    this.adaptive = on;
    if (this.music_) this.music_.adaptive = on;
    this.syncTracks();
  }

  private recordDest: MediaStreamAudioDestinationNode | null = null;

  /** Everything you hear, as a MediaStream (trailer recordings). */
  stream(): MediaStream | null {
    if (!this.ctx) return null;
    if (!this.recordDest) {
      this.recordDest = this.ctx.createMediaStreamDestination();
      this.muffle.connect(this.recordDest);
    }
    return this.recordDest.stream;
  }

  stinger(kind: Stinger): void {
    if (!this.tracks?.stinger(kind)) this.music_?.stinger(kind);
  }

  get musicCue(): string {
    return this.music_?.cue ?? 'silence';
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  resume(): void {
    if (!this.away && !this.held) void this.ctx?.resume();
  }

  /** A video is playing (its own sound): the game stays silent, whatever else asks for sound, until it ends. */
  private held = false;
  hold(on: boolean): void {
    this.held = on;
    if (on) void this.ctx?.suspend();
    else if (!this.away) void this.ctx?.resume();
  }

  /** The window is in the background (release QA): silent until it comes back, whatever else asks for sound meanwhile. */
  private away = false;
  setBackground(away: boolean): void {
    this.away = away;
    if (away) void this.ctx?.suspend();
    else if (!this.held) void this.ctx?.resume();
  }

  get inBackground(): boolean {
    return this.away;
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
    if (!this.rec('bow_draw', 0.55, this.jr(0.04))) this.tone(1800, 0.05, 0.08, 'square'); // nock click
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
    if (this.rec('perfect', 0.55)) return;
    this.tone(1320, 0.12, 0.08, 'triangle');
    this.tone(1980, 0.18, 0.05, 'sine', undefined, 0.04);
  }

  release(power: number, perfect: boolean): void {
    if (this.rec('bow_release', 0.5 + power * 0.45, this.jr(0.05))) {
      if (perfect) this.tone(880, 0.3, 0.08, 'sine', 1760);
      return;
    }
    this.samples?.play('bow', { gain: 0.4 + power * 0.5, rate: 0.95 + Math.random() * 0.1 });
    this.tone(110 + power * 40, 0.25, 0.35, 'triangle', 55);
    this.noise(0.25, 1800, 1.2, 0.25 * power, 'bandpass', 600);
    if (perfect) this.tone(880, 0.3, 0.12, 'sine', 1760);
  }

  hit(head: boolean): void {
    if (this.rec('arrow_hit', 0.8, (head ? 1.12 : 1) * this.jr(0.05))) {
      if (head) this.tone(1400, 0.15, 0.08, 'sine', 2100, 0.03);
      return;
    }
    // The recorded weight under the synthesised crack (P5).
    if (!this.samples?.play('arrowHit', { gain: 0.5, rate: 0.95 + Math.random() * 0.1 })) this.samples?.play('impact', { gain: head ? 0.32 : 0.42, rate: (head ? 1.45 : 1.2) + Math.random() * 0.15, cutoff: 1800 });
    this.noise(0.12, 900, 0.8, 0.5, 'lowpass', 200);
    this.tone(head ? 520 : 180, 0.12, 0.3, 'square', head ? 260 : 90);
    if (head) this.tone(1400, 0.15, 0.1, 'sine', 2100, 0.03);
  }

  thud(): void {
    if (this.rec('arrow_wood', 0.4, this.jr(0.08))) return;
    // An arrow striking the world: a short wooden knock (P5).
    this.samples?.play('wood', { gain: 0.16, rate: 1.5 + Math.random() * 0.3, cutoff: 3500 });
    this.noise(0.1, 600, 1, 0.25, 'lowpass', 150);
  }

  /** Accessibility: called with a caption for notable sounds (sound captions). */
  onCue: ((text: string) => void) | null = null;

  /** A gunshot (W3): a sharp crack with a short boom under it; `big` for a musket. */
  gunshot(big = true, near = 1): void {
    this.onCue?.('[Gunshot]');
    if (this.rec('musket_shot', (big ? 0.95 : 0.7) * near, big ? this.jr(0.04) : 1.25 * this.jr(0.04))) return;
    this.noise(big ? 0.28 : 0.18, 2400, 0.6, (big ? 0.7 : 0.5) * near, 'bandpass', 300);
    this.tone(big ? 95 : 130, big ? 0.25 : 0.15, (big ? 0.4 : 0.28) * near, 'sine', 45);
  }

  /** Reloading (W3): the ramrod's rattle, then the click of the lock coming to full cock. */
  reloadStart(): void {
    if (this.rec('musket_reload', 0.6)) return;
    this.noise(0.12, 1800, 2, 0.12, 'bandpass', 900);
    this.noise(0.1, 1500, 2, 0.1, 'bandpass', 800, undefined);
  }

  reloadDone(): void {
    if (this.rec('musket_ready', 0.6)) return;
    this.tone(1400, 0.04, 0.12, 'square', 900);
    this.tone(900, 0.05, 0.1, 'square', 600, 0.07);
  }

  /** A war drum (W4): two deep beats, felt as much as heard. */
  drum(near = 1): void {
    const k = Math.max(0.1, Math.min(1, near));
    this.onCue?.('[War drum]');
    if (this.rec('war_drum', 0.9 * k, this.jr(0.03))) return;
    this.tone(78, 0.22, 0.42 * k, 'sine', 52);
    this.noise(0.08, 220, 1, 0.18 * k, 'lowpass', 90);
    this.tone(78, 0.22, 0.38 * k, 'sine', 52, 0.28);
  }

  /** A cannon firing (W4): a deep boom with a rolling tail. */
  cannon(near = 1): void {
    const k = Math.max(0.1, Math.min(1, near));
    this.onCue?.('[Cannon fire]');
    if (this.rec('cannon', k, this.jr(0.05), { cutoff: k < 0.4 ? 1500 : undefined })) return;
    this.noise(1.1, 900, 0.7, 0.85 * k, 'lowpass', 60);
    this.tone(52, 0.8, 0.55 * k, 'sine', 28);
  }

  explosion(): void {
    this.onCue?.('[Explosion]');
    if (this.rec('explosion', 0.9, this.jr(0.06))) return;
    this.noise(0.7, 1200, 0.7, 0.7, 'lowpass', 80);
    this.tone(70, 0.5, 0.45, 'sine', 35);
  }

  /** A festival rocket bursting (G6): the crack and a trailing crackle, quieter with distance (0..1). */
  firework(near = 1): void {
    const k = Math.max(0.05, Math.min(1, near));
    this.onCue?.('[Fireworks]');
    if (this.rec('firework', 0.75 * k, this.jr(0.08), { cutoff: k < 0.4 ? 3000 : undefined })) return;
    this.noise(0.5, 900, 0.8, 0.35 * k, 'lowpass', 120);
    for (let i = 0; i < 5; i++) this.tone(2400 + i * 300, 0.05, 0.03 * k, 'square', undefined, 0.5 + i * 0.07);
  }

  /** Air torn by something fast passing close (arrow rain, a diving crow). */
  whoosh(gain = 0.4): void {
    if (!this.rec('whoosh', gain, this.jr(0.12))) this.noise(0.25, 1400, 0.8, gain * 0.2, 'bandpass', 500);
  }

  tether(): void {
    if (this.rec('tether', 0.55, this.jr(0.05))) return;
    this.tone(300, 0.35, 0.15, 'sawtooth', 1200);
  }

  bloom(): void {
    if (this.rec('bloom', 0.55)) return;
    for (let i = 0; i < 4; i++) this.tone([523, 659, 784, 1046][i], 0.5, 0.07, 'sine', undefined, i * 0.07);
  }

  growl(pitch = 1): void {
    this.onCue?.('[Yaksha growls]');
    if (this.rec('growl', 0.65, Math.max(0.7, Math.min(1.4, pitch)) * this.jr(0.05))) return;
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
    if (this.rec('swing', 0.55, this.jr(0.08))) return;
    this.samples?.play('whoosh', { gain: 0.45, rate: 0.9 + Math.random() * 0.2 });
    this.noise(0.3, 400, 1.5, 0.3, 'bandpass', 1500);
  }

  slam(): void {
    this.onCue?.('[Ground slam]');
    if (this.rec('slam', 0.9, this.jr(0.05))) return;
    this.samples?.play('impact', { gain: 0.7, rate: 0.72, cutoff: 1400 });
    this.noise(0.5, 300, 0.7, 0.8, 'lowpass', 60);
    this.tone(55, 0.4, 0.5, 'sine', 30);
  }

  hurt(): void {
    if (this.rec('hurt', 0.7, this.jr(0.06))) return;
    this.tone(320, 0.18, 0.2, 'square', 160);
    this.noise(0.15, 1500, 1, 0.25, 'bandpass', 400);
  }

  enemyDeath(): void {
    if (this.rec('enemy_death', 0.65, this.jr(0.06))) {
      // The body hitting the ground a beat later.
      this.rec('body_fall', 0.3, this.jr(0.08), { delay: 0.55 + Math.random() * 0.2 });
      return;
    }
    this.tone(200, 0.6, 0.15, 'sawtooth', 40);
    for (let i = 0; i < 5; i++) this.tone(600 + Math.random() * 900, 0.08, 0.05, 'sine', undefined, 0.05 + i * 0.05);
  }

  pickup(): void {
    if (this.rec('pickup', 0.5, this.jr(0.04))) return;
    this.tone(880, 0.08, 0.08, 'sine');
    this.tone(1320, 0.12, 0.07, 'sine', undefined, 0.05);
  }

  flap(): void {
    if (this.rec('crow_flap', 0.45, this.jr(0.1))) return;
    this.noise(0.12, 700, 1, 0.12, 'lowpass', 250);
  }

  transform(): void {
    if (this.rec('crow_transform', 0.6)) return;
    this.noise(0.5, 3000, 0.6, 0.35, 'highpass', 400);
    this.tone(220, 0.4, 0.15, 'triangle', 660);
  }

  /** A footstep on whatever is underfoot (A1); `loud` > 1 when sprinting. */
  footstep(loud = 1): void {
    const st = STEPS[this.surface];
    // A recorded step under the synthesised one: its weight, shaped to the ground (P5).
    const rec = stepLayer(this.surface);
    this.samples?.play('step', { gain: rec.gain * 0.5 * loud, rate: rec.rate * (0.94 + Math.random() * 0.12), cutoff: rec.cutoff });
    this.noise(st.dur, st.freq, st.q, st.gain * loud, st.filter, st.freq * 0.6);
    if (st.thump) this.tone(st.thump * (0.85 + Math.random() * 0.3), 0.05, 0.025 * loud, 'triangle');
    // Crunch: snow, gravel, sand and leaves crackle under the weight.
    for (let i = 0; i < st.grains; i++) {
      const d = 0.01 + Math.random() * 0.07;
      window.setTimeout(() => this.noise(0.025, st.freq * (1 + Math.random()), 2, st.gain * 0.5 * loud, 'bandpass'), d * 1000);
    }
  }

  /** What the ground underfoot sounds like (the game sets it as you move). */
  setSurface(s: Surface): void {
    this.surface = s;
  }

  /** An arrow glancing off stone (D3): a bright ping and a scrape. */
  ricochet(): void {
    if (this.rec('arrow_ricochet', 0.45, this.jr(0.08))) return;
    this.tone(2600 + Math.random() * 600, 0.16, 0.06, 'triangle', 1300);
    this.noise(0.08, 4200, 1.5, 0.06, 'bandpass', 2000);
  }

  /** A trick shot landed (D3): two quick rising notes. */
  trick(): void {
    if (this.rec('trick', 0.5)) return;
    this.tone(784, 0.12, 0.05, 'triangle');
    this.tone(1174.7, 0.22, 0.05, 'triangle', undefined, 0.08);
  }

  /** Landing from a jump or a fall: a thump as heavy as the drop. */
  land(impact: number): void {
    const k = Math.min(1, impact / 22);
    if (this.surface === 'water') {
      this.soundscape?.splash(k * 0.6);
      return;
    }
    const st = STEPS[this.surface];
    if (!this.rec('landing', 0.2 + 0.45 * k, 1.05 - k * 0.15, { cutoff: 2500 + (1 - k) * 4000 })) this.samples?.play('land', { gain: 0.25 + 0.5 * k, rate: 0.85 - k * 0.15, cutoff: 2500 });
    if (k > 0.55) this.samples?.play('impact', { gain: (k - 0.5) * 0.6, rate: 0.7, cutoff: 900 });
    this.noise(0.12 + k * 0.15, st.freq * 0.5, 0.7, 0.05 + 0.12 * k, 'lowpass', 200);
    this.tone(70 + (1 - k) * 40, 0.12 + k * 0.1, 0.06 + 0.12 * k, 'sine', 45);
    for (let i = 0; i < st.grains; i++) this.noise(0.03, st.freq * (1 + Math.random()), 2, st.gain * 0.6, 'bandpass');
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
    if (this.rec('market_call', 0.5 * near, 0.9 + seed * 0.2)) return;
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
    if (this.rec('child_laugh', 0.45 * near, this.jr(0.08))) return;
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
    if (this.rec('gong', 0.8 * near, this.jr(0.03), { cutoff: near < 0.4 ? 2500 : undefined })) return;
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
    if (this.el?.has('temple_bell')) {
      for (let i = 0; i < count; i++) this.rec('temple_bell', 0.7 * near, 0.94, { delay: i * 1.6, cutoff: near < 0.4 ? 3000 : undefined });
      return;
    }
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

  jump(): void {
    if (this.rec('jump', 0.3, this.jr(0.08))) return;
    this.noise(0.15, 1600, 0.8, 0.08, 'bandpass', 800);
  }

  /** Companion pet calls: woof, meow, chitter, peacock cry, baby trumpet. */
  pet(id: string, dist = 0): void {
    const k = Math.max(0.2, 1 - dist / 40);
    const caption: Record<string, string> = { lion: '[Lion roars]', horse: '[Horse whinnies]', dog: '[Dog barks]', cat: '[Cat meows]', mongoose: '[Mongoose chitters]', peacock: '[Peacock calls]', calf: '[Elephant calf trumpets]' };
    if (caption[id] && this.rec(`pet_${id}`, 0.65 * k, this.jr(0.05), { cutoff: k < 0.5 ? 3500 : undefined })) {
      this.onCue?.(caption[id]);
      return;
    }
    switch (id) {
      case 'lion':
        this.onCue?.('[Lion roars]');
        this.noise(0.9, 220, 1.2, 0.22 * k, 'lowpass', 90);
        this.tone(110, 0.9, 0.1 * k, 'sawtooth', 70);
        this.tone(165, 0.6, 0.05 * k, 'sawtooth', 90, 0.1);
        break;
      case 'horse':
        this.onCue?.('[Horse whinnies]');
        this.tone(700, 0.5, 0.06 * k, 'sawtooth', 380);
        for (let i = 0; i < 5; i++) this.tone(520 - i * 40, 0.08, 0.04 * k, 'square', undefined, 0.45 + i * 0.07);
        break;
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
    const name = { whistle: 'whistle', stone: 'stone_land', cut: 'rope_cut', scatter: 'ink_scatter' }[kind];
    if (this.rec(name, 0.55, this.jr(0.05))) {
      if (kind === 'whistle') this.onCue?.('[Whistle]');
      else if (kind === 'stone') this.onCue?.('[Stone clatters]');
      return;
    }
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
    if (this.rec('eagle', 0.55)) return;
    this.tone(2600, 0.5, 0.06, 'sawtooth', 1500);
    this.tone(3100, 0.35, 0.04, 'sine', 1800, 0.05);
    this.tone(2400, 0.7, 0.05, 'sawtooth', 1200, 0.55);
    this.noise(0.9, 2000, 0.4, 0.05, 'highpass', 3000);
  }

  /** Silent takedown: a muffled thud and a blade hiss. */
  takedown(): void {
    if (this.rec('takedown', 0.65, this.jr(0.05))) return;
    this.noise(0.18, 4200, 1.2, 0.12, 'bandpass', 1800);
    this.tone(90, 0.18, 0.18, 'sine', 50, 0.06);
  }

  /** Landing in a hay cart. */
  hay(): void {
    this.onCue?.('[Hay rustles]');
    if (this.rec('hay_dive', 0.6, this.jr(0.05))) return;
    this.noise(0.45, 1800, 0.6, 0.22, 'lowpass', 500);
    this.tone(70, 0.2, 0.12, 'sine', 45);
  }

  /** A sentry has spotted you: a sharp rising sting. */
  spotted(): void {
    this.onCue?.('[Spotted!]');
    if (this.rec('spotted', 0.6)) return;
    this.tone(330, 0.18, 0.09, 'square', 660);
    this.tone(990, 0.22, 0.05, 'triangle', 1320, 0.12);
  }

  horn(): void {
    this.onCue?.('[War horn]');
    if (this.rec('war_horn', 0.75, this.jr(0.03))) return;
    // Conch-like call announcing a wave.
    this.tone(196, 1.2, 0.2, 'sawtooth');
    this.tone(196 * 1.5, 1.2, 0.08, 'sine');
  }

  victory(stinger: Stinger = 'victory'): void {
    this.onCue?.('[Victory drums]');
    if (this.tracks?.stinger(stinger)) return;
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
    if (this.rec('hoof', 0.3 + weight * 0.2, (1.1 - weight * 0.3) * this.jr(0.06))) return;
    this.tone(420 + Math.random() * 80, 0.05, 0.05, 'triangle', 260);
    this.noise(0.05, 1800, 2.5, 0.07, 'bandpass', 900);
  }

  /** A startled hen (W2): a few quick squawks falling away. */
  cluck(): void {
    this.onCue?.('[Hen squawks]');
    if (this.rec('hen', 0.45, this.jr(0.08))) return;
    const n = 3 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      const f = 760 + Math.random() * 220 - i * 40;
      this.tone(f, 0.07, 0.035, 'square', f * 0.62, i * 0.085);
    }
    this.noise(0.12, 2400, 2, 0.02, 'bandpass', 1500);
  }

  /** Mount calls: a horse whinnies, an elephant trumpets. */
  animal(kind: 'horse' | 'elephant'): void {
    if (this.rec(kind === 'horse' ? 'horse_whinny' : 'elephant', 0.6, this.jr(0.04))) {
      this.onCue?.(kind === 'horse' ? '[Horse whinnies]' : '[Elephant trumpets]');
      return;
    }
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

  /** A power's own recorded sound (ink step, frost, vortex, thunder sigil, crow swarm); false: the caller's synthesis plays. */
  power(kind: 'thunder' | 'step' | 'frost' | 'vortex' | 'swarm'): boolean {
    const name = { thunder: 'thunder_sigil', step: 'ink_step', frost: 'winter_brush', vortex: 'ink_vortex', swarm: 'crow_swarm' }[kind];
    if (kind === 'thunder') this.onCue?.('[Thunderbolt]');
    else if (kind === 'swarm') this.onCue?.('[Crows burst into flight]');
    return this.rec(name, kind === 'thunder' ? 0.95 : 0.65, this.jr(0.03));
  }

  /** Tuk-tuk style double beep. */
  horn2(): void {
    this.tone(520, 0.14, 0.14, 'square');
    this.tone(520, 0.16, 0.14, 'square', undefined, 0.2);
  }

  private engineNodes: { osc: OscillatorNode; sub: OscillatorNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  /** The recorded engine loop, pitched with the revs. */
  private engineRec: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

  /** Engine loop; pass null to stop. rpm 0..1. */
  engine(rpm: number | null): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (rpm === null) {
      if (this.engineRec) {
        const n = this.engineRec;
        n.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
        n.src.stop(ctx.currentTime + 0.5);
        this.engineRec = null;
      }
      if (this.engineNodes) {
        this.engineNodes.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
        const n = this.engineNodes;
        window.setTimeout(() => { n.osc.stop(); n.sub.stop(); }, 400);
        this.engineNodes = null;
      }
      return;
    }
    if (!this.engineNodes && !this.engineRec && this.el?.has('engine_loop')) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(this.sfx);
      const src = this.el.loop('engine_loop', gain);
      if (src) this.engineRec = { src, gain };
    }
    if (this.engineRec) {
      const t = ctx.currentTime;
      this.engineRec.src.playbackRate.setTargetAtTime(0.75 + rpm * 0.8, t, 0.1);
      this.engineRec.gain.gain.setTargetAtTime(0.14 + rpm * 0.14, t, 0.1);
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
    if (this.rec('title_slam', 0.9, 1, { dest: this.music })) return;
    this.tone(86, 1.4, 0.7, 'sine', 48, 0, this.music);
    this.tone(172, 0.5, 0.35, 'sine', 96, 0.02, this.music);
    this.noise(1.6, 5200, 0.7, 0.22, 'highpass', 2600, this.music);
    this.tone(146.83, 1.8, 0.16, 'sawtooth', 220, 0.05, this.music);
    this.tone(220, 1.6, 0.12, 'triangle', 293.66, 0.12, this.music);
  }

  /** Rising whistle warning of a heavy attack (lasts about `dur` seconds). */
  telegraph(dur: number): void {
    this.onCue?.('[Heavy attack incoming!]');
    if (this.rec('telegraph', 0.5, dur > 0 ? Math.max(0.75, Math.min(1.35, 1.1 / dur)) : 1)) return;
    this.tone(320, dur, 0.05, 'triangle', 760);
    this.noise(dur, 900, 2, 0.04, 'bandpass', 2600);
  }

  ui(): void {
    if (this.rec('ui_click', 0.35, this.jr(0.04))) return;
    this.tone(1200, 0.05, 0.05, 'square');
  }

  /** Something new to read (a hint, a ping, a contract): a light tap and a soft chime. */
  uiConfirm(): void {
    if (this.rec('ui_confirm', 0.4)) return;
    this.ui();
  }

  inkSwap(i: number): void {
    if (!this.rec('ink_swap', 0.5, 0.9 + i * 0.07)) this.noise(0.4, 900 + i * 300, 1.5, 0.15, 'bandpass', 3000);
    this.tone([392, 330, 494, 587][i] ?? 440, 0.3, 0.07, 'triangle');
  }

  // --- Moments (A1) -------------------------------------------------------------------------

  /** Pausing: the world goes quiet and muffled behind a sheet of paper; resuming lifts it. */
  pause(on: boolean): void {
    if (on === this.muffleState.paused) return;
    this.muffleState.paused = on;
    this.applyMuffle();
    if (this.rec('pause_paper', 0.45, on ? 1 : 1.15)) {
      this.tone(on ? 523.25 : 392, 0.5, 0.03, 'sine', undefined, 0.02);
      return;
    }
    if (on) {
      this.noise(0.35, 2400, 0.7, 0.07, 'bandpass', 900);
      this.tone(523.25, 0.5, 0.04, 'sine', undefined, 0.02);
      this.tone(392, 0.7, 0.035, 'sine', undefined, 0.1);
    } else {
      this.noise(0.3, 900, 0.7, 0.06, 'bandpass', 2600);
      this.tone(392, 0.35, 0.035, 'sine');
      this.tone(587.33, 0.5, 0.04, 'sine', undefined, 0.08);
    }
  }

  /** Down ("wasted"): a heavy toll, the world drains to a muffled heartbeat. */
  downed(): void {
    if (this.muffleState.downed) return;
    this.muffleState.downed = true;
    this.applyMuffle();
    this.onCue?.('[A heavy toll, you are down]');
    if (this.rec('downed', 0.8)) return;
    this.tone(55, 2.4, 0.3, 'sine', 32);
    this.tone(110, 1.6, 0.12, 'triangle', 60);
    this.noise(1.8, 1800, 0.6, 0.18, 'lowpass', 80);
    // Ink bleeding away: a falling, smeared chord.
    for (const [f, d] of [[392, 0.15], [311.13, 0.3], [233.08, 0.45]] as const) this.tone(f, 1.6, 0.05, 'sawtooth', f * 0.5, d);
    // A slow heartbeat under it.
    for (let i = 0; i < 4; i++) {
      this.tone(60, 0.12, 0.16 - i * 0.03, 'sine', 40, 1.2 + i * 1.1);
      this.tone(55, 0.1, 0.11 - i * 0.02, 'sine', 38, 1.45 + i * 1.1);
    }
  }

  /** Back on your feet ("reborn"): a rising shimmer of ink and a bright swell. */
  reborn(): void {
    if (!this.muffleState.downed) return;
    this.muffleState.downed = false;
    this.applyMuffle();
    this.onCue?.('[Ink rushes back, you rise]');
    if (this.rec('reborn', 0.7)) return;
    this.noise(1.2, 300, 0.6, 0.12, 'bandpass', 5000);
    const root = 261.63;
    [0, 4, 7, 12, 16, 19].forEach((st, i) => this.tone(root * Math.pow(2, st / 12), 1.4 - i * 0.12, 0.05, 'triangle', undefined, i * 0.09));
    this.tone(root * 2, 2.2, 0.05, 'sine', undefined, 0.55);
    for (let i = 0; i < 8; i++) this.tone(2000 + Math.random() * 2500, 0.15, 0.015, 'sine', undefined, 0.3 + Math.random() * 0.8);
  }

  /** A checkpoint reached: a temple bell's two clear notes and a stamp of ink. */
  checkpoint(): void {
    if (this.rec('checkpoint', 0.65)) return;
    this.noise(0.08, 500, 1, 0.12, 'lowpass', 120);
    this.tone(880, 1.8, 0.06, 'sine', undefined, 0.05);
    this.tone(880 * 2.76, 0.9, 0.015, 'sine', undefined, 0.05);
    this.tone(1318.5, 2.2, 0.055, 'sine', undefined, 0.3);
    this.tone(1318.5 * 2.76, 1, 0.012, 'sine', undefined, 0.3);
  }

  private applyMuffle(): void {
    if (!this.ctx) return;
    const f = muffleFor(this.muffleState);
    this.muffle.frequency.setTargetAtTime(f || 20000, this.ctx.currentTime, f ? 0.12 : 0.35);
  }

  /** Where the player is, for the land's ambience: night, water nearby, season, caves (A1). */
  setEnvironment(e: Partial<Omit<AmbienceState, 'rain' | 'city' | 'zone'>>): void {
    Object.assign(this.env, e);
  }

  /** What the body is doing: flight wind, swim strokes, splashes, the hush under the water (A1). */
  setMotion(m: MotionState): void {
    this.soundscape?.setMotion(m);
    if (m.underwater !== this.muffleState.underwater) {
      this.muffleState.underwater = m.underwater;
      this.applyMuffle();
    }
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
      if (this.rec('thunder', 0.35 + 0.6 * near, this.jr(0.05), { cutoff: near > 0.5 ? undefined : 900 + near * 3000 })) return;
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
    // Each land's wind: the moor and the high passes blow hardest, and brighter (A1).
    const land = landSound(this.zone);
    const shelter = this.env.cave ? 0.15 : this.env.underwater ? 0 : 1 - this.city * 0.5;
    this.windGain.gain.setTargetAtTime((0.01 + windStrength * 0.018) * (0.5 + land.wind) * shelter, ctx.currentTime, 0.5);
    this.windFilter.frequency.setTargetAtTime(300 + land.windTone * 600 + this.gust * 200, ctx.currentTime, 1);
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
    // The land's own ambience: birds, insects, frogs, water, surf (A1).
    this.soundscape?.update(dt, { ...this.env, rain: this.rain, city: this.city });
    // Recorded birdsong under the synthesised calls, by day in the open (P5).
    // Wind chimes now and then in the temple lands and the bazaars, by day and out of the rain.
    const mix = this.el ? ambienceMix({ ...this.env, rain: this.rain, city: this.city }, this.cityStyle) : {};
    if ((this.chimeIn -= dt) <= 0) {
      this.chimeIn = 25 + Math.random() * 35;
      const k = Math.max(mix.amb_temple ?? 0, (mix.amb_bazaar ?? 0) * 0.6) * (this.rain > 0.3 ? 0 : 1);
      if (k > 0.2) this.rec('wind_chime', 0.25 * k, this.jr(0.05));
    }
    // Recorded beds for the land, the hour, the weather and the town (ElevenLabs), fading as you move.
    this.el?.setBeds(mix, 0.42, dt);
    if (this.birdBed && this.samples) {
      if (!this.birdLoop) this.birdLoop = this.samples.loop('birds', this.birdBed);
      const birds = this.soundscape?.mix?.birds ?? 0;
      const day = (this.env.night ?? 0) < 0.5 ? 1 : 0;
      // The recorded beds carry their own birdsong; the old loop only fills in until they arrive.
      this.birdBed.gain.setTargetAtTime(this.el?.bedsPlaying ? 0 : birds * day * 0.5, ctx.currentTime, 2);
    }
    this.music_?.update(dt);
    this.tracks?.update();
    // The procedural score rests while a recorded track plays, and comes back wherever there is none.
    this.music_?.setScoreLevel(this.tracks?.covering ? 0 : 1);
  }
}

/** A soft hall's impulse response: stereo noise with an exponential tail and a darker end. */
function hallImpulse(ctx: AudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      // Lowpassing the tail as it decays keeps the hall warm rather than hissy.
      lp += (Math.random() * 2 - 1 - lp) * (0.6 - 0.5 * t);
      d[i] = lp * Math.pow(1 - t, 2.6);
    }
  }
  return buf;
}

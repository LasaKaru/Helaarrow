/**
 * Adaptive soundtrack (README §21.2). A small procedural band — drone, pad,
 * bansuri-style flute, plucked strings, Geta Bera drums and thalam cymbals —
 * playing seeded phrases in the current zone's scale.
 *
 * Horizontal re-sequencing: the game asks for a cue (explore, combat, siege,
 * boss, story…) and the band moves to it on the next bar line, or on the next
 * beat when danger arrives. Vertical layering: within a cue, intensity fades
 * the percussion in and out. Stingers play over the top with the score ducked.
 */
import {
  CITY_THEMES, CUES, STINGERS, formSeeds, noteHz, phrase, stingerSeconds, talaFor, themeFor, urgent,
  type CueMix, type MusicCue, type Stinger, type ZoneTheme,
} from '../../shared/music';
import type { CityStyle } from '../../shared/terrain';

type Layer = 'drone' | 'pad' | 'flute' | 'pluck' | 'bass' | 'slap' | 'bell';
const LAYERS: Layer[] = ['drone', 'pad', 'flute', 'pluck', 'bass', 'slap', 'bell'];
/** Per-layer trim so the mix sits under the sound effects. */
const TRIM: Record<Layer, number> = { drone: 0.11, pad: 0.05, flute: 0.11, pluck: 0.09, bass: 0.35, slap: 0.12, bell: 0.05 };
/** Pad / pluck chord roots per bar (scale degrees): i – VI – III – i style motion. */
const PROGRESSION = [0, -2, 2, 0];

export class MusicDirector {
  /** Off = the old drums-only bed (Settings › Adaptive soundtrack). */
  adaptive = true;
  cue: MusicCue = 'silence';
  private pending: MusicCue | null = null;
  private intensity = 0;
  private targetIntensity = 0;
  private zone = 0;
  private theme: ZoneTheme = themeFor(0);
  /** The secret city you are inside, if any (its tune replaces the zone's). */
  private city: CityStyle | null = null;
  private readonly bus: GainNode;
  /** Stingers bypass the ducked score bus. */
  private readonly stingers: GainNode;
  private readonly gains = {} as Record<Layer, GainNode>;
  private readonly padFilter: BiquadFilterNode;
  private readonly drone: OscillatorNode[] = [];
  private nextStep = 0;
  private step = 0;
  private bar = 0;
  private section = 0;
  private line: (number | null)[] = [];
  private duckUntil = 0;

  /** Between the score and the output: down while a recorded track covers it. */
  private readonly level: GainNode;

  constructor(private readonly ctx: AudioContext, out: AudioNode, private readonly noiseBuf: AudioBuffer) {
    this.level = ctx.createGain();
    this.level.connect(out);
    this.bus = ctx.createGain();
    this.bus.connect(this.level);
    this.stingers = ctx.createGain();
    this.stingers.connect(out);
    for (const l of LAYERS) {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(this.bus);
      this.gains[l] = g;
    }
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = 900;
    this.padFilter.Q.value = 0.5;
    this.padFilter.connect(this.gains.pad);
    // Drone: tonic, fifth and octave with slow, slightly different vibratos.
    for (const ratio of [1, 1.5, 2]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = this.theme.root * ratio;
      const vib = ctx.createOscillator();
      vib.frequency.value = 4.2 + Math.random() * 1.2;
      const vg = ctx.createGain();
      vg.gain.value = 1.1;
      vib.connect(vg).connect(o.frequency);
      vib.start();
      const g = ctx.createGain();
      g.gain.value = ratio === 2 ? 0.5 : 1;
      o.connect(g).connect(this.gains.drone);
      o.start();
      this.drone.push(o);
    }
    this.nextStep = ctx.currentTime + 0.2;
  }

  /** Fade the procedural score (stingers aside) in or out under a recorded track. */
  setScoreLevel(v: number): void {
    if (this.lastLevel === v) return;
    this.lastLevel = v;
    this.level.gain.setTargetAtTime(v, this.ctx.currentTime, 0.7);
  }
  private lastLevel = 1;

  /** Retune to a zone's theme (glides over a couple of seconds). */
  setZone(zone: number): void {
    if (zone === this.zone) return;
    this.zone = zone;
    this.retune();
  }

  /** Inside a secret city (or null when you leave): the city cue plays its own tune. */
  setCity(style: CityStyle | null): void {
    if (style === this.city) return;
    this.city = style;
    this.retune();
  }

  get themeName(): string {
    return this.theme.name;
  }

  /** Pick the theme for the current cue and glide the drone to it. */
  private retune(): void {
    const th = this.cue === 'city' && this.city ? CITY_THEMES[this.city] : themeFor(this.zone);
    if (th === this.theme) return;
    this.theme = th;
    const t = this.ctx.currentTime;
    [1, 1.5, 2].forEach((r, i) => this.drone[i].frequency.setTargetAtTime(this.theme.root * r, t, 0.8));
    this.line = [];
  }

  /** Ask for a cue; it lands on the next bar (or beat, if urgent). */
  set(cue: MusicCue, intensity: number): void {
    this.targetIntensity = Math.max(0, Math.min(1, intensity));
    if (cue === this.cue) {
      this.pending = null;
      return;
    }
    this.pending = cue;
  }

  /** A short phrase over the score (victory, banner, level up…). */
  stinger(kind: Stinger): void {
    const ctx = this.ctx;
    const d = STINGERS[kind];
    const beat = 60 / d.bpm;
    const t0 = ctx.currentTime + 0.03;
    const len = stingerSeconds(kind);
    this.duckUntil = ctx.currentTime + len;
    this.bus.gain.setTargetAtTime(0.3, ctx.currentTime, 0.05);
    for (const [deg, at, dur] of d.notes) this.flute(t0 + at * beat, noteHz(this.theme, deg, 1), dur * beat, 0.16, this.stingers);
    for (const at of d.drums) this.drum(t0 + at * beat, 62, 0.4, 0.4, this.stingers);
    if (d.bell) for (let i = 0; i < 3; i++) this.bell(t0 + len * 0.6 + i * 0.09, noteHz(this.theme, 7 + i * 2, 1), 0.06, this.stingers);
  }

  update(dt: number): void {
    const ctx = this.ctx;
    this.intensity += (this.targetIntensity - this.intensity) * Math.min(1, dt * 0.8);
    if (this.duckUntil && ctx.currentTime > this.duckUntil) {
      this.duckUntil = 0;
      this.bus.gain.setTargetAtTime(1, ctx.currentTime, 0.6);
    }
    const mix = CUES[this.adaptive ? this.cue : this.cue === 'silence' ? 'silence' : 'combat'];
    this.applyMix(mix, this.pending && urgent(this.cue, this.pending) ? 0.25 : 1.4);
    const stepLen = 60 / (mix.bpm + (this.adaptive ? this.intensity * 8 : this.intensity * 40)) / 4;
    while (this.nextStep < ctx.currentTime + 0.12) {
      this.tick(this.nextStep, stepLen);
      this.nextStep += stepLen;
      this.step++;
    }
  }

  private applyMix(mix: CueMix, tau: number): void {
    const t = this.ctx.currentTime;
    const k = this.intensity;
    for (const l of LAYERS) {
      let v = mix[l];
      if (l === 'bass' || l === 'slap' || l === 'bell') v *= 0.35 + 0.65 * k;
      if (!this.adaptive && l !== 'bass' && l !== 'slap' && l !== 'drone') v = 0;
      this.gains[l].gain.setTargetAtTime(v * TRIM[l], t, tau);
    }
  }

  private tick(t: number, stepLen: number): void {
    const i = this.step % 16;
    const beatStart = i % 4 === 0;
    if (this.pending && (i === 0 || (beatStart && urgent(this.cue, this.pending)))) {
      this.cue = this.pending;
      this.pending = null;
      if (i !== 0) this.line = [];
      this.retune();
    }
    if (i === 0) this.newBar(t, stepLen);
    const mix = CUES[this.cue];
    if (this.cue === 'silence') return;
    const tala = talaFor(this.cue, this.city);
    const k = this.intensity;
    // Stealth: a low, slow heartbeat that swells with suspicion.
    if (tala.bass[i]) {
      if (this.cue === 'stealth') this.drum(t, 44, 0.5, 0.6 + k * 0.6, this.gains.bass);
      else this.drum(t, 62, 0.35, 1, this.gains.bass);
    }
    if (tala.slap[i] && (k > 0.25 || this.cue === 'festival')) this.slap(t, 1);
    if (tala.bell[i]) this.bell(t, 2200 + (i % 8 === 0 ? 400 : 0), 1, this.gains.bell);
    if (i % 4 === 0 && k > 0.6) this.drum(t, 140, 0.15, 0.35, this.gains.bass);
    if (!this.adaptive) return;
    // Flute line.
    const deg = this.line[i];
    if (deg !== null && deg !== undefined) {
      let dur = stepLen;
      for (let j = i + 1; j < 16 && this.line[j] === null; j++) dur += stepLen;
      this.flute(t, noteHz(this.theme, deg, 1 + mix.register), Math.min(dur, stepLen * 6), 1, this.gains.flute);
    }
    // Plucked arpeggio on eighths, thinning out when the flute speaks.
    if (i % 2 === 0) {
      const root = PROGRESSION[this.bar % 4];
      const arp = [0, 2, 4, 2, 0, 2, 4, 6][i / 2];
      if (deg === null || deg === undefined || i % 4 === 0) this.pluck(t, noteHz(this.theme, root + arp, 0), this.gains.pluck);
    }
  }

  private newBar(t: number, stepLen: number): void {
    this.bar++;
    if (this.bar % 4 === 0) this.section++;
    const mix = CUES[this.cue];
    const form = formSeeds(this.section, this.zone, this.cue)[this.bar % 4];
    this.line = mix.density > 0 ? phrase(form.seed, this.theme.scale.length, 16, mix.density, form.open) : [];
    // Pad chord: a scale triad on this bar's root, held for the bar.
    if (mix.pad > 0) {
      const root = PROGRESSION[this.bar % 4];
      for (const off of [0, 2, 4]) this.padNote(t, noteHz(this.theme, root + off, 0), stepLen * 16);
    }
  }

  // --- Voices ------------------------------------------------------------------------------
  private env(t: number, attack: number, hold: number, release: number, peak: number, dest: AudioNode): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.setValueAtTime(Math.max(0.0002, peak), t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
    g.connect(dest);
    return g;
  }

  /** Bansuri-like: sine with delayed vibrato, a hint of triangle and a breath chiff. */
  private flute(t: number, f: number, dur: number, gain: number, dest: AudioNode): void {
    const ctx = this.ctx;
    const g = this.env(t, 0.05, Math.max(0, dur - 0.1), 0.25, gain, dest);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f * 0.985, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = f * 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.12;
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.2;
    const vg = ctx.createGain();
    vg.gain.setValueAtTime(0, t);
    vg.gain.linearRampToValueAtTime(f * 0.012, t + Math.min(0.4, dur));
    vib.connect(vg).connect(o.frequency);
    o.connect(g);
    o2.connect(g2).connect(g);
    const end = t + dur + 0.4;
    for (const n of [o, o2, vib]) { n.start(t); n.stop(end); }
    // Breath.
    const b = ctx.createBufferSource();
    b.buffer = this.noiseBuf;
    const bf = ctx.createBiquadFilter();
    bf.type = 'bandpass';
    bf.frequency.value = f * 3;
    bf.Q.value = 2;
    const bg = this.env(t, 0.01, 0.02, 0.12, gain * 0.25, dest);
    b.connect(bf).connect(bg);
    b.start(t, Math.random());
    b.stop(t + 0.2);
  }

  /** Plucked string (veena / sitar-ish): bright triangle that darkens as it decays. */
  private pluck(t: number, f: number, dest: AudioNode): void {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(f * 8, t);
    filt.frequency.exponentialRampToValueAtTime(f * 1.2, t + 0.35);
    const g = this.env(t, 0.004, 0, 0.7, 0.6, dest);
    o.connect(filt).connect(g);
    o.start(t);
    o.stop(t + 0.8);
  }

  private padNote(t: number, f: number, dur: number): void {
    const ctx = this.ctx;
    const g = this.env(t, dur * 0.3, dur * 0.5, dur * 0.4, 0.5, this.padFilter);
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = det;
      o.connect(g);
      o.start(t);
      o.stop(t + dur * 1.25);
    }
  }

  private drum(t: number, f: number, decay: number, gain: number, dest: AudioNode): void {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f * 1.8, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
    const g = this.env(t, 0.005, 0, decay, gain, dest);
    o.connect(g);
    o.start(t);
    o.stop(t + decay + 0.05);
  }

  private slap(t: number, gain: number): void {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2200;
    f.Q.value = 1.2;
    const g = this.env(t, 0.002, 0, 0.07, gain, this.gains.slap);
    src.connect(f).connect(g);
    src.start(t, Math.random());
    src.stop(t + 0.1);
  }

  /** Thalam: small cymbals — two inharmonic partials with a quick ring. */
  private bell(t: number, f: number, gain: number, dest: AudioNode): void {
    const ctx = this.ctx;
    const g = this.env(t, 0.002, 0, 0.5, gain, dest);
    for (const [r, a] of [[1, 1], [2.76, 0.5], [5.4, 0.25]] as const) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * r;
      const og = ctx.createGain();
      og.gain.value = a;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + 0.6);
    }
  }
}

import { ambienceMix, landSound, type AmbienceMix, type AmbienceState, type Caller } from '../../shared/soundscape';

/** What the player's body is doing, for flight wind, swimming and splashes. */
export interface MotionState {
  /** Horizontal + vertical speed (m/s). */
  speed: number;
  /** Vertical speed (m/s, negative falling). */
  vy: number;
  airborne: boolean;
  gliding: boolean;
  crow: boolean;
  swimming: boolean;
  underwater: boolean;
  /** 0..1 breath left under the water. */
  breath: number;
}

/**
 * The living ambience of each land (A1), synthesised like everything else:
 * birds and beasts that belong there, insects by day and night, frogs by the
 * water, lapping lakes and breaking surf, paper rustling in the Margin and
 * drips in caves — plus the body's own sounds: wind rushing past in flight,
 * swim strokes, splashes and the hush under the water.
 */
export class Soundscape {
  private mix: AmbienceMix | null = null;
  private zone = 0;
  private readonly cicada: { gain: GainNode; pulse: OscillatorNode };
  private readonly lake: GainNode;
  private readonly surfBed: GainNode;
  private readonly rush: { gain: GainNode; filter: BiquadFilterNode };
  private readonly deep: GainNode;
  private callT = 2;
  private chirpT = 0.5;
  private frogT = 1;
  private waveT = 3;
  private plipT = 2;
  private grainT = 0.3;
  private dripT = 1;
  private bubbleT = 0.5;
  private strokeT = 0;
  private motion: MotionState | null = null;

  constructor(private readonly ctx: AudioContext, private readonly out: AudioNode, private readonly air: AudioNode, private readonly noiseBuf: AudioBuffer) {
    // Cicadas: a bright narrow buzz, pulsed fast and swelling slowly.
    const cg = this.bed(5200, 7, 'bandpass', 1.1);
    const pulse = ctx.createOscillator();
    pulse.type = 'square';
    pulse.frequency.value = 42;
    const depth = ctx.createGain();
    depth.gain.value = 0.5;
    const trem = ctx.createGain();
    trem.gain.value = 0.5;
    pulse.connect(depth).connect(trem.gain);
    pulse.start();
    cg.input.disconnect();
    cg.input.connect(trem).connect(cg.gain);
    this.cicada = { gain: cg.gain, pulse };
    // Lapping water: low soft noise that breathes.
    this.lake = this.lfoBed(650, 0.7, 'lowpass', 0.27, 0.5).gain;
    // The sea's constant wash under the breaking waves.
    this.surfBed = this.lfoBed(900, 0.5, 'lowpass', 0.09, 0.6).gain;
    // Wind past the ears in flight: brighter and louder the faster you go.
    const r = this.bed(400, 0.8, 'bandpass', 0.9);
    this.rush = { gain: r.gain, filter: r.filter };
    // Under the water: a deep, pressing rumble.
    this.deep = this.bed(160, 0.7, 'lowpass', 0.5).gain;
  }

  /** A looping noise bed through one filter, silent until asked. */
  private bed(freq: number, q: number, type: BiquadFilterType, rate: number): { input: AudioNode; filter: BiquadFilterNode; gain: GainNode } {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    src.playbackRate.value = rate;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.out);
    src.start(0, Math.random() * 1.8);
    return { input: filter, filter, gain };
  }

  /** A bed whose loudness rises and falls at `lfo` Hz. */
  private lfoBed(freq: number, q: number, type: BiquadFilterType, lfo: number, depth: number): { gain: GainNode } {
    const b = this.bed(freq, q, type, 0.7);
    const swell = this.ctx.createGain();
    swell.gain.value = 1 - depth / 2;
    const o = this.ctx.createOscillator();
    o.frequency.value = lfo;
    const og = this.ctx.createGain();
    og.gain.value = depth / 2;
    o.connect(og).connect(swell.gain);
    o.start();
    b.filter.disconnect();
    b.filter.connect(swell).connect(b.gain);
    return { gain: b.gain };
  }

  private burst(dur: number, freq: number, q: number, gain: number, type: BiquadFilterType, sweepTo?: number, delay = 0, dest: AudioNode = this.out, attack = 0.005): void {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.85 + Math.random() * 0.3;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo !== undefined) f.frequency.exponentialRampToValueAtTime(Math.max(20, sweepTo), t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  private blip(freq: number, dur: number, gain: number, type: OscillatorType, slideTo?: number, delay = 0, dest: AudioNode = this.air, attack = 0.012): void {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo !== undefined) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** A harsh voiced call (crow, magpie, peacock, gull): a buzzy tone through a vocal band. */
  private rasp(freq: number, dur: number, gain: number, slideTo: number, band: number, delay = 0): void {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = band;
    f.Q.value = 2.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
    g.gain.setValueAtTime(gain, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(this.air);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** One call of a bird or beast, `k` loud (0..1). */
  call(c: Caller, k: number): void {
    const r = Math.random;
    switch (c) {
      case 'songbird': {
        const n = 3 + Math.floor(r() * 5);
        const base = 2400 + r() * 1800;
        for (let i = 0; i < n; i++) this.blip(base * (1 + r() * 0.25), 0.07, 0.014 * k, 'sine', base * (1.2 + r() * 0.4), i * (0.07 + r() * 0.05));
        break;
      }
      case 'koel': {
        // The Asian koel: "ku-OO", climbing a little with each repeat.
        const reps = 3 + Math.floor(r() * 3);
        for (let i = 0; i < reps; i++) {
          const f = 900 * (1 + i * 0.07);
          this.blip(f, 0.16, 0.03 * k, 'sine', f * 1.05, i * 0.62);
          this.blip(f * 1.2, 0.32, 0.035 * k, 'sine', f * 1.38, i * 0.62 + 0.2);
        }
        break;
      }
      case 'crow':
        for (let i = 0; i < 2 + Math.floor(r() * 2); i++) this.rasp(520 + r() * 60, 0.24, 0.035 * k, 380, 1300, i * 0.42);
        break;
      case 'dove':
        // A soft "hoo — hoo-hoo".
        for (const [d, len] of [[0, 0.45], [0.7, 0.22], [1.0, 0.5]] as const) this.blip(410 + r() * 20, len, 0.04 * k, 'sine', 360, d, this.air, 0.08);
        break;
      case 'warbler':
        // Uguisu: a long rising whistle, then the quick "ho-ke-kyo".
        this.blip(1300, 0.7, 0.03 * k, 'sine', 1500, 0, this.air, 0.15);
        this.blip(2100, 0.1, 0.03 * k, 'sine', 1800, 0.95);
        this.blip(2500, 0.1, 0.03 * k, 'sine', 2200, 1.08);
        this.blip(2900, 0.28, 0.035 * k, 'sine', 2500, 1.22);
        break;
      case 'magpie':
        for (let i = 0; i < 5 + Math.floor(r() * 4); i++) this.rasp(1100 + r() * 200, 0.06, 0.02 * k, 900, 2600, i * 0.09);
        break;
      case 'gull':
        for (let i = 0; i < 2 + Math.floor(r() * 3); i++) this.rasp(1300, 0.32, 0.03 * k, 820, 1800, i * 0.38);
        break;
      case 'parakeet':
        for (let i = 0; i < 2 + Math.floor(r() * 3); i++) this.blip(3600 + r() * 800, 0.08, 0.018 * k, 'square', 2800, i * 0.14, this.air, 0.005);
        break;
      case 'chough':
        for (let i = 0; i < 2; i++) this.blip(2600, 0.22, 0.025 * k, 'triangle', 1700, i * 0.5);
        break;
      case 'curlew':
        // A bubbling, rising trill on the moor.
        for (let i = 0; i < 10; i++) this.blip(1600 + i * 120, 0.09, 0.02 * k, 'sine', 1750 + i * 120, i * 0.075);
        break;
      case 'peacock':
        // "May-AWE": a loud wail, rising then breaking.
        this.rasp(700, 0.35, 0.045 * k, 1100, 1400);
        this.rasp(1150, 0.55, 0.05 * k, 820, 1600, 0.36);
        this.onCaption?.('[A peacock calls]');
        break;
      case 'lark':
        for (let i = 0; i < 14; i++) this.blip(3000 + r() * 1600, 0.05, 0.01 * k, 'sine', 3300 + r() * 1800, i * 0.06);
        break;
      case 'hornbill':
        for (let i = 0; i < 3; i++) this.rasp(380, 0.18, 0.035 * k, 300, 900, i * 0.3);
        break;
      case 'owl':
        // "Hoo… hoo-hoo-hooo".
        for (const [d, len] of [[0, 0.4], [0.9, 0.15], [1.1, 0.15], [1.3, 0.55]] as const) this.blip(330, len, 0.04 * k, 'sine', 300, d, this.air, 0.06);
        break;
      case 'nightjar':
        // A long mechanical churr.
        for (let i = 0; i < 24; i++) this.blip(1100, 0.04, 0.012 * k, 'triangle', 1000, i * 0.045, this.air, 0.004);
        break;
    }
  }

  /** Cricket chirps: a few voices, each a short trill of pulses. */
  private crickets(k: number, bell: boolean): void {
    const voices = 1 + Math.floor(Math.random() * 3);
    for (let v = 0; v < voices; v++) {
      const f = (bell ? 3900 : 4300) + Math.random() * 600;
      const d = Math.random() * 0.4;
      if (bell) {
        // Suzumushi: a little ringing bell, "ri-i-in".
        for (let i = 0; i < 6; i++) this.blip(f, 0.05, 0.008 * k, 'sine', undefined, d + i * 0.045, this.out, 0.004);
      } else {
        for (let i = 0; i < 3; i++) this.blip(f, 0.018, 0.012 * k, 'sine', undefined, d + i * 0.032, this.out, 0.002);
      }
    }
  }

  private frog(k: number): void {
    const f = 140 + Math.random() * 140;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) this.rasp(f, 0.08, 0.03 * k, f * 0.85, 520, i * 0.13);
  }

  /** A wave breaking on the shore: a long swelling rush of noise, falling back. */
  private wave(k: number): void {
    this.burst(3.6, 380, 0.6, 0.11 * k, 'lowpass', 1400, 0, this.out, 1.1);
    this.burst(2.2, 2600, 0.5, 0.035 * k, 'highpass', 900, 1.0, this.out, 0.4);
  }

  /** Spoken captions for big ambient sounds (sound captions setting). */
  onCaption: ((text: string) => void) | null = null;

  setZone(zone: number): void {
    this.zone = zone;
  }

  setMotion(m: MotionState): void {
    const prev = this.motion;
    this.motion = m;
    if (!prev) return;
    // Into the water from the air: a splash as big as the fall.
    if (!prev.swimming && m.swimming && prev.vy < -3) this.splash(Math.min(1, -prev.vy / 18));
    // Breaking the surface after a dive: a gasp, harder when the breath ran low.
    if (prev.underwater && !m.underwater) {
      this.splash(0.25);
      this.burst(0.45, 1100, 0.8, 0.05 + 0.08 * (1 - m.breath), 'bandpass', 1900, 0.1, this.out, 0.06);
    }
    if (!prev.underwater && m.underwater) this.burst(0.6, 600, 0.7, 0.12, 'lowpass', 150);
  }

  splash(k: number): void {
    this.burst(0.5 + k * 0.5, 1400, 0.6, 0.08 + 0.18 * k, 'bandpass', 380);
    this.burst(0.25, 3200, 0.5, 0.05 + 0.08 * k, 'highpass', 1200, 0.03);
    for (let i = 0; i < 4 + Math.round(k * 6); i++) this.blip(500 + Math.random() * 900, 0.06, 0.02 + 0.02 * k, 'sine', 1400 + Math.random() * 800, 0.08 + Math.random() * 0.4, this.out, 0.004);
  }

  update(dt: number, s: AmbienceState): void {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const mix = ambienceMix(s);
    this.mix = mix;
    const land = landSound(this.zone);
    const night = s.night > 0.5;
    // Beds.
    const buzz = mix.insectKind === 'cicadas' || mix.insectKind === 'jungle' ? mix.insects : 0;
    this.cicada.gain.gain.setTargetAtTime(buzz * (mix.insectKind === 'jungle' ? 0.05 : 0.035) * (0.7 + 0.3 * Math.sin(now * 0.08)), now, 1.5);
    this.lake.gain.setTargetAtTime(mix.water * 0.05, now, 1);
    this.surfBed.gain.setTargetAtTime(mix.surf * 0.06, now, 1);
    const m = this.motion;
    const flying = !!m && !m.swimming && (m.crow || m.gliding || (m.airborne && m.speed > 9));
    const rush = flying ? Math.min(1, Math.max(0, (m!.speed - 5) / 22)) : 0;
    this.rush.gain.gain.setTargetAtTime(rush * 0.14, now, 0.25);
    this.rush.filter.frequency.setTargetAtTime(300 + (m?.speed ?? 0) * 45, now, 0.3);
    this.deep.gain.setTargetAtTime(m?.underwater ? 0.09 : 0, now, 0.3);

    // Calls.
    this.callT -= dt;
    if (this.callT <= 0) {
      const list = night ? land.night : land.day;
      this.callT = (night ? 6 : 2.5) + Math.random() * (night ? 10 : 6);
      if (list.length && mix.birds > 0.05) this.call(list[Math.floor(Math.random() * list.length)], mix.birds * (0.45 + Math.random() * 0.55));
    }
    if ((mix.insectKind === 'crickets' || mix.insectKind === 'bellcrickets' || mix.insectKind === 'jungle') && mix.insects > 0.05) {
      this.chirpT -= dt;
      if (this.chirpT <= 0) {
        this.chirpT = mix.insectKind === 'jungle' ? 0.25 + Math.random() * 0.3 : 0.45 + Math.random() * 0.6;
        this.crickets(mix.insects, mix.insectKind === 'bellcrickets');
      }
    }
    if (mix.frogs > 0.05) {
      this.frogT -= dt;
      if (this.frogT <= 0) {
        this.frogT = 0.6 + Math.random() * 2.2 / mix.frogs;
        this.frog(mix.frogs);
      }
    }
    if (mix.surf > 0.05) {
      this.waveT -= dt;
      if (this.waveT <= 0) {
        this.waveT = 5.5 + Math.random() * 4;
        this.wave(mix.surf);
      }
    }
    if (mix.water > 0.2) {
      this.plipT -= dt;
      if (this.plipT <= 0) {
        this.plipT = 1.2 + Math.random() * 3;
        this.blip(700 + Math.random() * 500, 0.07, 0.012 * mix.water, 'sine', 1500 + Math.random() * 600, 0, this.out, 0.003);
      }
    }
    if (mix.paper > 0.05) {
      this.grainT -= dt;
      if (this.grainT <= 0) {
        this.grainT = 0.08 + Math.random() * 0.5;
        this.burst(0.04 + Math.random() * 0.06, 3500 + Math.random() * 3000, 1.2, 0.02 * mix.paper, 'bandpass');
      }
    }
    if (mix.drips > 0.05) {
      this.dripT -= dt;
      if (this.dripT <= 0) {
        this.dripT = 0.8 + Math.random() * 2.5;
        const f = 1100 + Math.random() * 1200;
        this.blip(f, 0.12, 0.03, 'sine', f * 1.6, 0, this.air, 0.002);
      }
    }
    // The body in the water: strokes at the surface, bubbles beneath it.
    if (m?.swimming && !m.underwater && m.speed > 0.6) {
      this.strokeT -= dt;
      if (this.strokeT <= 0) {
        this.strokeT = 0.85;
        this.burst(0.35, 900, 0.7, 0.06, 'bandpass', 420, 0, this.out, 0.04);
      }
    }
    if (m?.underwater) {
      this.bubbleT -= dt;
      if (this.bubbleT <= 0) {
        this.bubbleT = 0.3 + Math.random() * 0.9;
        this.blip(280 + Math.random() * 200, 0.07, 0.03, 'sine', 800 + Math.random() * 500, 0, this.out, 0.004);
      }
    }
  }

  /** The current mix (tests and the debug overlay). */
  get current(): AmbienceMix | null {
    return this.mix;
  }
}

/**
 * Procedural audio (README §21). Every sound is synthesised with the Web
 * Audio API, so the game ships without audio files and each sound varies a
 * little every time it plays.
 *
 * Music: a percussion engine inspired by Sri Lankan Geta Bera / Yak Bera
 * drumming over a pentatonic flute drone. Intensity (driven by combat)
 * layers in the war drums.
 */
export class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private music!: GainNode;
  private noiseBuf!: AudioBuffer;
  private windGain!: GainNode;
  private rainGain!: GainNode;
  private rain = 0;
  private gust = 0;
  private drawNode: { src: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private nextBeat = 0;
  private beat = 0;
  intensity = 0;
  private targetIntensity = 0;
  private droneOsc: OscillatorNode[] = [];
  private droneGain!: GainNode;
  private volumes = { master: 0.8, music: 0.5, sfx: 0.9 };
  private duck = 1;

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

    // Drone: a quiet open fifth with slow vibrato (the "flute bed").
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.0;
    this.droneGain.connect(this.music);
    for (const f of [146.83, 220.0, 293.66]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const vib = ctx.createOscillator();
      vib.frequency.value = 4.5 + Math.random();
      const vg = ctx.createGain();
      vg.gain.value = 1.2;
      vib.connect(vg).connect(o.frequency);
      vib.start();
      const g = ctx.createGain();
      g.gain.value = 0.18;
      o.connect(g).connect(this.droneGain);
      o.start();
      this.droneOsc.push(o);
    }
    this.nextBeat = ctx.currentTime + 0.2;
  }

  setVolumes(master: number, music: number, sfx: number): void {
    this.volumes = { master, music, sfx };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    this.master.gain.value = this.volumes.master;
    this.music.gain.value = this.volumes.music * 0.6;
    this.sfx.gain.value = this.volumes.sfx * this.duck;
  }

  /** Scale sound effects (quieter battle behind the title menu). */
  setSfxDuck(k: number): void {
    if (Math.abs(k - this.duck) < 1e-3) return;
    this.duck = k;
    this.applyVolumes();
  }

  setIntensity(v: number): void {
    this.targetIntensity = Math.max(0, Math.min(1, v));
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
    this.noise(0.08, 2600, 0.8, 0.05, 'highpass', 1400);
  }

  jump(): void {
    this.noise(0.15, 1600, 0.8, 0.08, 'bandpass', 800);
  }

  horn(): void {
    this.onCue?.('[War horn]');
    // Conch-like call announcing a wave.
    this.tone(196, 1.2, 0.2, 'sawtooth');
    this.tone(196 * 1.5, 1.2, 0.08, 'sine');
  }

  victory(): void {
    this.onCue?.('[Victory drums]');
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.6, 0.1, 'triangle', undefined, i * 0.12));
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
    const t = ctx.currentTime;
    this.drum(t, 48, 1.4, 0.7);
    this.drum(t + 0.02, 96, 0.5, 0.35);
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

  // --- Music -------------------------------------------------------------------------------
  private drum(t: number, freq: number, decay: number, gain: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * 1.8, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.03);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g).connect(this.music);
    o.start(t);
    o.stop(t + decay + 0.05);
  }

  private slap(t: number, gain: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2200;
    f.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    src.connect(f).connect(g).connect(this.music);
    src.start(t, Math.random());
    src.stop(t + 0.1);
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
    this.intensity += (this.targetIntensity - this.intensity) * Math.min(1, dt * 0.8);
    this.windGain.gain.setTargetAtTime(0.03 + windStrength * 0.04, ctx.currentTime, 0.5);
    this.droneGain.gain.setTargetAtTime(0.12 + this.intensity * 0.05, ctx.currentTime, 1);
    // Schedule a 16-step pattern slightly ahead of time.
    const bpm = 92 + this.intensity * 40;
    const step = 60 / bpm / 4;
    // Geta Bera-inspired pattern: bass on the "dhoom", slaps on "ta".
    const bass = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0];
    const slap = [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 1];
    while (this.nextBeat < ctx.currentTime + 0.12) {
      const i = this.beat % 16;
      const lvl = this.intensity;
      if (lvl > 0.05) {
        if (bass[i]) this.drum(this.nextBeat, 62, 0.35, 0.35 * lvl);
        if (slap[i] && lvl > 0.3) this.slap(this.nextBeat, 0.12 * lvl);
        if (i % 4 === 0 && lvl > 0.6) this.drum(this.nextBeat, 140, 0.15, 0.12 * lvl);
      } else if (i === 0 && this.beat % 64 === 0) {
        this.drum(this.nextBeat, 70, 0.8, 0.08);
      }
      this.nextBeat += step;
      this.beat++;
    }
  }
}

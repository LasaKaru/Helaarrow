/**
 * Plays the recorded effects and ambience beds (shared/elaudio.ts). Effects
 * load in the background once the audio starts (about 1.6 MB); beds load the
 * first time a land asks for one. Until a recording has loaded, play()
 * returns false and the caller's synthesised sound plays instead.
 */
import { EL_SFX, sfxFiles, type AmbId } from '../../shared/elaudio';
import { pickVariant } from '../../shared/samples';

export interface ElPlayOpts {
  gain?: number;
  rate?: number;
  /** Low-pass cutoff (Hz). */
  cutoff?: number;
  delay?: number;
  dest?: AudioNode;
}

interface Bed {
  gain: GainNode;
  src: AudioBufferSourceNode | null;
  loading: boolean;
  /** Seconds the bed has been silent (its buffer is let go after a while). */
  idle: number;
}

/** How long a silent bed keeps its decoded audio (s). */
const BED_KEEP = 45;

export class ElBank {
  private readonly sfx = new Map<string, AudioBuffer[]>();
  private readonly last = new Map<string, number>();
  private readonly beds = new Map<AmbId, Bed>();
  private loading: Promise<void> | null = null;
  /** The bus every bed plays through (faded as one under the muffle and the volume). */
  readonly ambBus: GainNode;

  constructor(private readonly ctx: AudioContext, private readonly out: AudioNode, private readonly base = `${import.meta.env?.BASE_URL ?? '/'}sfx/el/`) {
    this.ambBus = ctx.createGain();
    this.ambBus.connect(out);
  }

  /** Fetch and decode every effect, a few at a time. */
  load(): Promise<void> {
    this.loading ??= (async () => {
      const names = Object.keys(EL_SFX);
      let i = 0;
      const worker = async () => {
        while (i < names.length) {
          const name = names[i++];
          const bufs: AudioBuffer[] = [];
          for (const f of sfxFiles(name)) {
            const b = await this.fetchBuf(f);
            if (b) bufs.push(b);
          }
          if (bufs.length) this.sfx.set(name, bufs);
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
    })();
    return this.loading;
  }

  private async fetchBuf(file: string): Promise<AudioBuffer | null> {
    try {
      const r = await fetch(this.base + file);
      if (!r.ok) return null;
      return await this.ctx.decodeAudioData(await r.arrayBuffer());
    } catch {
      return null;
    }
  }

  has(name: string): boolean {
    return (this.sfx.get(name)?.length ?? 0) > 0;
  }

  /** How many effects have loaded (for tests and the debug overlay). */
  get loaded(): number {
    return this.sfx.size;
  }

  /** Play one variant of an effect; false when it has not loaded (play the synth instead). */
  play(name: string, o: ElPlayOpts = {}): boolean {
    const bufs = this.sfx.get(name);
    if (!bufs?.length) return false;
    if ((o.gain ?? 1) <= 0.001) return true;
    const i = pickVariant(bufs.length, this.last.get(name) ?? -1, Math.random());
    this.last.set(name, i);
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = bufs[i];
    src.playbackRate.value = o.rate ?? 1;
    const g = ctx.createGain();
    g.gain.value = o.gain ?? 1;
    let node: AudioNode = src;
    if (o.cutoff && o.cutoff < 18000) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.cutoff;
      node.connect(f);
      node = f;
    }
    node.connect(g).connect(o.dest ?? this.out);
    src.start(ctx.currentTime + (o.delay ?? 0));
    return true;
  }

  /** A looping effect (the engine) through `gain`; null until it has loaded. */
  loop(name: string, gain: GainNode): AudioBufferSourceNode | null {
    const buf = this.sfx.get(name)?.[0];
    if (!buf) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(gain);
    src.start(this.ctx.currentTime, Math.random() * buf.duration);
    return src;
  }

  /** True once any bed is playing (the old birdsong loop then steps aside). */
  get bedsPlaying(): boolean {
    for (const b of this.beds.values()) if (b.src) return true;
    return false;
  }

  /**
   * Fade the beds toward `mix` (each 0..1, scaled by `level`); a bed asked
   * for the first time starts loading and fades in when it arrives. Beds that
   * stay silent are stopped and let go.
   */
  setBeds(mix: Partial<Record<AmbId, number>>, level: number, dt: number): void {
    const ctx = this.ctx, t = ctx.currentTime;
    for (const id of Object.keys(mix) as AmbId[]) {
      if ((mix[id] ?? 0) > 0.001 && !this.beds.has(id)) {
        const gain = ctx.createGain();
        gain.gain.value = 0;
        gain.connect(this.ambBus);
        this.beds.set(id, { gain, src: null, loading: false, idle: 0 });
      }
    }
    for (const [id, b] of this.beds) {
      const w = (mix[id] ?? 0) * level;
      if (w > 0.001) {
        b.idle = 0;
        if (!b.src && !b.loading) {
          b.loading = true;
          void this.fetchBuf(`${id}.ogg`).then((buf) => {
            b.loading = false;
            if (!buf || b.src) return;
            const src = ctx.createBufferSource();
            src.buffer = buf;
            src.loop = true;
            src.connect(b.gain);
            // Start somewhere in the middle, so a land never sounds the same twice.
            src.start(ctx.currentTime, Math.random() * buf.duration);
            b.src = src;
          });
        }
      } else if (b.src && (b.idle += dt) > BED_KEEP) {
        b.src.stop();
        b.src.disconnect();
        b.src = null;
      }
      // Two-second crossfades between lands, day and night, town and country.
      b.gain.gain.setTargetAtTime(w, t, 1.4);
    }
  }
}

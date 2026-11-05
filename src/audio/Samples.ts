/**
 * Plays the recorded sound layer (P5, shared/samples.ts). Recordings load in
 * the background after the audio starts; until one has loaded (or if it never
 * does) the synthesised sound plays alone.
 */
import { SAMPLES, SAMPLE_IDS, mergeExtra, pickVariant, type SampleId } from '../../shared/samples';

export interface PlayOpts {
  gain?: number;
  rate?: number;
  /** Low-pass cutoff (Hz). */
  cutoff?: number;
  delay?: number;
  dest?: AudioNode;
}

export class Samples {
  private readonly buffers = new Map<SampleId, AudioBuffer[]>();
  private readonly last = new Map<SampleId, number>();
  private loading: Promise<void> | null = null;

  constructor(private readonly ctx: AudioContext, private readonly out: AudioNode, private readonly base = `${import.meta.env?.BASE_URL ?? '/'}sfx/`) {}

  /** Fetch and decode every listed recording (and any drop-ins from extra.json). */
  load(): Promise<void> {
    this.loading ??= (async () => {
      let list = SAMPLES;
      try {
        const r = await fetch(`${this.base}extra.json`);
        if (r.ok) list = mergeExtra(SAMPLES, await r.json());
      } catch {
        // No drop-ins: the shipped set only.
      }
      await Promise.all(SAMPLE_IDS.map(async (id) => {
        const bufs: AudioBuffer[] = [];
        for (const f of list[id]) {
          try {
            const r = await fetch(this.base + f);
            if (!r.ok) continue;
            bufs.push(await this.ctx.decodeAudioData(await r.arrayBuffer()));
          } catch {
            // A file that will not decode is skipped.
          }
        }
        if (bufs.length) this.buffers.set(id, bufs);
      }));
    })();
    return this.loading;
  }

  has(id: SampleId): boolean {
    return (this.buffers.get(id)?.length ?? 0) > 0;
  }

  /** How many recordings each slot holds (for tests and the debug overlay). */
  counts(): Record<string, number> {
    return Object.fromEntries(SAMPLE_IDS.map((id) => [id, this.buffers.get(id)?.length ?? 0]));
  }

  /** Play one variant of a recording; returns false when there is none. */
  play(id: SampleId, o: PlayOpts = {}): boolean {
    const bufs = this.buffers.get(id);
    if (!bufs?.length || (o.gain ?? 1) <= 0.001) return false;
    const i = pickVariant(bufs.length, this.last.get(id) ?? -1, Math.random());
    this.last.set(id, i);
    const ctx = this.ctx;
    const t = ctx.currentTime + (o.delay ?? 0);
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
    src.start(t);
    return true;
  }

  /** Start a looping bed through `gain` (the caller fades it); false if the recording is missing. */
  loop(id: SampleId, gain: GainNode): boolean {
    const buf = this.buffers.get(id)?.[0];
    if (!buf) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(gain);
    // Start somewhere in the middle so two sessions never sound the same.
    src.start(this.ctx.currentTime, Math.random() * buf.duration);
    return true;
  }
}

/**
 * The recorded score (shared/elaudio.ts): one looping track per cue, land and
 * city, plus short stingers. A new track loads in the background and
 * crossfades in when it is ready; until then (or if it never loads) the
 * procedural score keeps playing, so music never drops out.
 */
import { stingerTrack } from '../../shared/elaudio';
import type { Stinger } from '../../shared/music';

/** Decoded tracks kept in memory (each about 10–25 MB once decoded). */
const KEEP = 3;
/** Crossfade between tracks (s, as a time constant ~ a 2 s fade). */
const FADE = 0.7;

interface Playing {
  id: string;
  src: AudioBufferSourceNode;
  gain: GainNode;
}

export class MusicTracks {
  /** The score bus (ducked under stingers). */
  private readonly bus: GainNode;
  /** Stingers bypass the duck. */
  private readonly stingBus: GainNode;
  private readonly cache = new Map<string, AudioBuffer>();
  private readonly stings = new Map<string, AudioBuffer>();
  private readonly failed = new Set<string>();
  private readonly pending = new Map<string, Promise<AudioBuffer | null>>();
  private current: Playing | null = null;
  /** The track the game wants now (null = silence or procedural). */
  private want: string | null = null;
  private duckUntil = 0;

  constructor(private readonly ctx: AudioContext, out: AudioNode, private readonly base = `${import.meta.env?.BASE_URL ?? '/'}music/`) {
    this.bus = ctx.createGain();
    this.bus.connect(out);
    this.stingBus = ctx.createGain();
    this.stingBus.connect(out);
  }

  /** The id of the track playing now, if any. */
  get playing(): string | null {
    return this.current?.id ?? null;
  }

  /** True while the wanted track is the one playing (the procedural score can rest). */
  get covering(): boolean {
    return this.want !== null && this.current?.id === this.want;
  }

  private fetchTrack(id: string): Promise<AudioBuffer | null> {
    const hit = this.cache.get(id);
    if (hit) {
      // Most recently used goes to the back.
      this.cache.delete(id);
      this.cache.set(id, hit);
      return Promise.resolve(hit);
    }
    if (this.failed.has(id)) return Promise.resolve(null);
    let p = this.pending.get(id);
    if (!p) {
      p = (async () => {
        try {
          const r = await fetch(`${this.base}${id}.ogg`);
          if (!r.ok) throw new Error(String(r.status));
          const buf = await this.ctx.decodeAudioData(await r.arrayBuffer());
          this.cache.set(id, buf);
          while (this.cache.size > KEEP) {
            const oldest = this.cache.keys().next().value as string;
            if (oldest === this.current?.id || oldest === id) {
              // Never drop what is playing: move it to the back and stop if nothing else can go.
              const b = this.cache.get(oldest)!;
              this.cache.delete(oldest);
              this.cache.set(oldest, b);
              if ([...this.cache.keys()].every((k) => k === this.current?.id || k === id)) break;
              continue;
            }
            this.cache.delete(oldest);
          }
          return buf;
        } catch {
          this.failed.add(id);
          return null;
        } finally {
          this.pending.delete(id);
        }
      })();
      this.pending.set(id, p);
    }
    return p;
  }

  /** Ask for a track (null: let the current one fade out); `loop` false plays it once (the ending's theme). */
  set(id: string | null, loop = true): void {
    if (id === this.want) return;
    this.want = id;
    if (id === null) {
      this.fadeOut();
      return;
    }
    void this.fetchTrack(id).then((buf) => {
      if (this.want !== id) return;
      if (!buf) {
        // No recording: fade out what plays, and the procedural score takes over.
        this.fadeOut();
        return;
      }
      if (this.current?.id === id) return;
      this.start(id, buf, loop);
    });
  }

  private start(id: string, buf: AudioBuffer, loop = true): void {
    const ctx = this.ctx, t = ctx.currentTime;
    this.fadeOut();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = loop;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.setTargetAtTime(1, t, FADE);
    src.connect(gain).connect(this.bus);
    src.start(t);
    this.current = { id, src, gain };
  }

  private fadeOut(): void {
    const c = this.current;
    if (!c) return;
    const t = this.ctx.currentTime;
    c.gain.gain.cancelScheduledValues(t);
    c.gain.gain.setValueAtTime(c.gain.gain.value, t);
    c.gain.gain.setTargetAtTime(0, t, FADE);
    c.src.stop(t + FADE * 6);
    this.current = null;
  }

  /** Fetch the stingers ahead of time (they are small) so they land on the moment. */
  preloadStingers(kinds: readonly Stinger[]): void {
    for (const k of kinds) {
      const id = stingerTrack(k);
      void (async () => {
        try {
          const r = await fetch(`${this.base}${id}.ogg`);
          if (r.ok) this.stings.set(id, await this.ctx.decodeAudioData(await r.arrayBuffer()));
        } catch {
          // The procedural stinger plays instead.
        }
      })();
    }
  }

  /** Play a recorded stinger over the ducked score; false if it has not loaded. */
  stinger(kind: Stinger): boolean {
    const buf = this.stings.get(stingerTrack(kind));
    if (!buf) return false;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.stingBus);
    src.start(t + 0.02);
    this.duckUntil = t + buf.duration * 0.85;
    this.bus.gain.setTargetAtTime(0.3, t, 0.05);
    return true;
  }

  update(): void {
    if (this.duckUntil && this.ctx.currentTime > this.duckUntil) {
      this.duckUntil = 0;
      this.bus.gain.setTargetAtTime(1, this.ctx.currentTime, 0.6);
    }
  }
}

import * as THREE from 'three';
import { WEATHER, MIST_SIGHT, SNOW_SIGHT, mixWeather, weatherAt, windHeading, type WeatherKind, type WeatherMix, type WeatherState } from '../../shared/weather';
import { terrainHeight } from '../../shared/terrain';
import type { Season } from '../../shared/seasons';
import { damp } from '../core/math';

/** What the weather director needs from the game. */
export interface WeatherHost {
  readonly zoneId: number;
  readonly time: number;
  readonly authority: boolean;
  /** Living Yakshas and the local player, for choosing lightning targets. */
  enemyPositions(): THREE.Vector3[];
  playerPos(): THREE.Vector3;
  /** A lightning strike landed: visuals, sound, damage. */
  strike(at: THREE.Vector3): void;
  /** Telegraph a strike about to land. */
  warn(at: THREE.Vector3): void;
  send(at: THREE.Vector3): void;
  announce(kind: WeatherKind, first: boolean): void;
}

/**
 * Weather director (README §8.4). Follows the shared deterministic schedule
 * (or a forced kind for photo mode, tests and the tutorial), smooths the blend
 * that tints the palette and drives the post shader, and on the host calls
 * down lightning during storms.
 */
export class Weather {
  /** Smoothed blend weights, read by the palette, post shader and audio. */
  readonly mix: WeatherMix = { rain: 0, mist: 0, dust: 0, dark: 0, wind: 0, snow: 0 };
  state: WeatherState = { kind: 'clear', prev: 'clear', blend: 1, remaining: 0 };
  /** Force a kind (null = follow the schedule). */
  override: WeatherKind | null = null;
  enabled = true;
  /** Pinned season (the settings choice), or null to follow the calendar. */
  season: Season | null = null;
  /** Wind heading (radians, world XZ). */
  heading = 0;
  private readonly target: WeatherMix = { rain: 0, mist: 0, dust: 0, dark: 0, wind: 0, snow: 0 };
  private announced: WeatherKind | null = null;
  private strikeT = 6;
  private readonly pending: { at: number; pos: THREE.Vector3 }[] = [];

  constructor(private readonly host: WeatherHost, public clock: () => number = () => Date.now() / 1000) {}

  get kind(): WeatherKind {
    return this.state.kind;
  }

  get def(): (typeof WEATHER)[WeatherKind] {
    return WEATHER[this.state.kind];
  }

  /** Snap to the current weather without a fade (zone loads). */
  snap(): void {
    this.resolve();
    mixWeather({ ...this.state, blend: this.override ? 1 : this.state.blend }, this.mix);
    this.announced = null;
  }

  private resolve(): void {
    const t = this.clock();
    if (this.override) this.state = { kind: this.override, prev: this.override, blend: 1, remaining: Infinity };
    else if (!this.enabled) this.state = { kind: 'clear', prev: 'clear', blend: 1, remaining: Infinity };
    else this.state = weatherAt(this.host.zoneId, t, this.season ?? undefined);
    this.heading = windHeading(this.host.zoneId, t);
  }

  update(dt: number, playing: boolean): void {
    this.resolve();
    mixWeather(this.state, this.target);
    for (const k of ['rain', 'mist', 'dust', 'dark', 'wind', 'snow'] as const) this.mix[k] = damp(this.mix[k], this.target[k], 0.6, dt);
    if (playing && this.announced !== this.state.kind && (this.state.blend > 0.05 || this.announced === null)) {
      this.host.announce(this.state.kind, this.announced === null);
      this.announced = this.state.kind;
    }

    // Lightning: the host chooses strikes and shares them.
    if (playing && this.host.authority && this.mix.dark > 0.6) {
      this.strikeT -= dt;
      if (this.strikeT <= 0) {
        this.strikeT = 5 + Math.random() * 8;
        const at = this.pickStrike();
        this.schedule(at);
        this.host.send(at);
      }
    }
    for (let i = this.pending.length - 1; i >= 0; i--) {
      if (this.pending[i].at <= this.host.time) {
        this.host.strike(this.pending[i].pos);
        this.pending.splice(i, 1);
      }
    }
  }

  /** A strike chosen here or received from the host: warn now, land shortly. */
  schedule(at: THREE.Vector3): void {
    if (!Number.isFinite(at.x + at.y + at.z)) return;
    this.host.warn(at);
    this.pending.push({ at: this.host.time + 1.1, pos: at.clone() });
  }

  private pickStrike(): THREE.Vector3 {
    const p = this.host.playerPos();
    const foes = this.host.enemyPositions().filter((e) => Number.isFinite(e.x + e.y + e.z) && e.distanceTo(p) < 70);
    const at = new THREE.Vector3();
    if (foes.length && Math.random() < 0.65) {
      const f = foes[Math.floor(Math.random() * foes.length)];
      at.set(f.x + (Math.random() - 0.5) * 4, 0, f.z + (Math.random() - 0.5) * 4);
    } else {
      const a = Math.random() * Math.PI * 2, d = 12 + Math.random() * 40;
      at.set(p.x + Math.cos(a) * d, 0, p.z + Math.sin(a) * d);
    }
    at.y = terrainHeight(at.x, at.z);
    return at;
  }

  /** Gameplay modifiers derived from the live mix. */
  burnDecay(): number {
    return 1 + 1.5 * this.mix.rain + 1.2 * this.mix.snow;
  }

  sight(): number {
    if (this.mix.mist > 0.6 && this.mix.dust < 0.5) return MIST_SIGHT;
    return this.mix.snow > 0.6 ? SNOW_SIGHT : Infinity;
  }

  bloomScale(): number {
    return 1 + 0.3 * this.mix.rain;
  }

  /** Wind acceleration on arrows (sandstorms push hardest). */
  arrowWind(out: THREE.Vector3): THREE.Vector3 {
    const s = this.mix.wind * (2.5 + 5 * this.mix.dust);
    return out.set(Math.cos(this.heading) * s, 0, Math.sin(this.heading) * s);
  }

  reset(): void {
    this.pending.length = 0;
    this.strikeT = 6;
  }
}

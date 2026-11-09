import type * as THREE from 'three';
import { QUESTION, questionOutcome } from '../../shared/morale';
import { factionName, unpackHuman, type FactionId } from '../../shared/factions';
import type { ZoneId } from '../../shared/terrain';
import type { Yaksha } from '../ai/Yaksha';

export interface CaptiveHost {
  readonly authority: boolean;
  playerPos(): THREE.Vector3;
  zone(): ZoneId;
  /** People kneeling with their weapons down. */
  kneeling(): Yaksha[];
  /** Let a questioned prisoner go: it runs. */
  release(e: Yaksha): void;
  reward(shards: number): void;
  /** The nearest camp still held, from a point (null if none). */
  nextCamp(from: THREE.Vector3): [number, number] | null;
  waypoint(x: number, z: number): void;
  toast(text: string): void;
  /** Put on (faction) or take off (null) a borrowed cloak. */
  cloak(f: FactionId | null): void;
  /** The player is shooting or swinging. */
  attacking(): boolean;
  sound(kind: 'coin' | 'cloak'): void;
}

/**
 * Prisoners and borrowed cloaks (Phase 10, X3). A fighter whose nerve breaks
 * may throw down its weapon and kneel. Walk up and question it: it hands over
 * its purse, gives up the nearest camp still held (set as your waypoint), and
 * an outlaw gives up its cloak too — its kind won't notice you from afar
 * until the cloak wears off or you attack. Then the prisoner runs.
 * The host runs it (prisoners live on the host).
 */
export class Captives {
  private disguise: { faction: FactionId; t: number } | null = null;

  constructor(private readonly host: CaptiveHost) {}

  /** The faction whose cloak the local player wears, if any. */
  get disguisedAs(): FactionId | null {
    return this.disguise?.faction ?? null;
  }

  /** Seconds of cloak left (HUD and tests). */
  get cloakLeft(): number {
    return this.disguise?.t ?? 0;
  }

  update(dt: number): void {
    const d = this.disguise;
    if (!d) return;
    d.t -= dt;
    if (d.t <= 0 || this.host.attacking()) this.endDisguise();
  }

  private nearest(): Yaksha | null {
    if (!this.host.authority) return null;
    const p = this.host.playerPos();
    let best: Yaksha | null = null, bd: number = QUESTION.reach;
    for (const e of this.host.kneeling()) {
      const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  /** The prompt over a kneeling prisoner; pressing questions it. */
  interact(pressed: boolean, key: string): string | null {
    const e = this.nearest();
    if (!e) return null;
    const h = unpackHuman(e.humanCode);
    if (!h) return null;
    if (pressed) {
      this.question(e, h.faction);
      return null;
    }
    return `<b>[${key}]</b> Question the prisoner · ${factionName(h.faction, this.host.zone())}`;
  }

  /** What the prisoner gives up, then it runs. */
  question(e: Yaksha, f: FactionId): void {
    const out = questionOutcome(f, e.id);
    this.host.reward(out.shards);
    this.host.sound('coin');
    const parts = [`They hand over their purse · +${out.shards} ◆`];
    if (out.reveal) {
      const camp = this.host.nextCamp(e.pos);
      if (camp) {
        this.host.waypoint(camp[0], camp[1]);
        parts.push('A camp is marked on your map');
      }
    }
    this.host.toast(parts.join(' · '));
    if (out.cloak) {
      this.disguise = { faction: f, t: QUESTION.cloak };
      this.host.cloak(f);
      this.host.sound('cloak');
      this.host.toast('You wear their cloak: their kind will not notice you from afar');
    }
    this.host.release(e);
  }

  private endDisguise(): void {
    if (!this.disguise) return;
    this.disguise = null;
    this.host.cloak(null);
    this.host.toast('Your borrowed cloak is no use now');
  }

  /** Leaving the land or the game takes the cloak off. */
  clear(): void {
    if (this.disguise) {
      this.disguise = null;
      this.host.cloak(null);
    }
  }
}

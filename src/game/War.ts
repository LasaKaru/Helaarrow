import * as THREE from 'three';
import { CAPTURE_RADIUS, assignTeam, newWar, owner, parseWar, scoreKill, stepWar, type Team, type WarState } from '../../shared/war';

/**
 * Banner War controller (README §14.9). On the host it assigns teams,
 * measures who stands on each banner site and advances the score; on every
 * client it mirrors the host's state from the world snapshot.
 */
export class War {
  state: WarState;
  private owners: number[];

  constructor(private readonly sites: THREE.Vector3[]) {
    this.state = newWar(sites.length);
    this.owners = this.state.sites.map(owner);
  }

  team(id: string): Team | undefined {
    return this.state.teams[id];
  }

  /** Host step: returns site owner flips. */
  update(dt: number, players: { id: string; pos: THREE.Vector3; alive: boolean }[]): { site: number; team: number }[] {
    for (const p of players) assignTeam(this.state, p.id);
    const presence = this.sites.map((s): [number, number] => {
      const c: [number, number] = [0, 0];
      for (const p of players) {
        if (!p.alive) continue;
        const t = this.state.teams[p.id];
        if (t !== undefined && Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < CAPTURE_RADIUS) c[t]++;
      }
      return c;
    });
    const flips = stepWar(this.state, presence, dt);
    this.owners = this.state.sites.map(owner);
    return flips;
  }

  kill(by: string): void {
    scoreKill(this.state, by);
  }

  /** Client: take the host's state; returns owner flips since the last one. */
  apply(raw: unknown): { site: number; team: number }[] {
    const w = parseWar(raw);
    if (!w) return [];
    this.state = w;
    const now = w.sites.map(owner);
    const flips = now.map((o, i) => ({ site: i, team: o })).filter((f) => f.team >= 0 && f.team !== this.owners[f.site]);
    this.owners = now;
    return flips;
  }

  ownerOf(i: number): number {
    return this.owners[i] ?? -1;
  }
}

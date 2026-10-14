import { canStrike, hunterOf, newWanted, parseWanted, ranking, scoreKill, stepWanted, syncRoster, type KillHow, type KillKind, type WantedState } from '../../shared/wanted';

/**
 * Wanted controller (README §14.9b). On the host it keeps the contract ring
 * in step with who is in the room, runs the clock and scores kills; every
 * client mirrors the host's state from the world snapshot and notices when
 * its own contract changes.
 */
export class Wanted {
  state: WantedState = newWanted();
  private seenRound = -1;
  private seenTarget: string | null = null;

  targetOf(id: string): string | null {
    return this.state.targets[id] ?? null;
  }

  hunterOf(id: string): string | null {
    return hunterOf(this.state, id);
  }

  canStrike(a: string, b: string): boolean {
    return canStrike(this.state, a, b);
  }

  get over(): boolean {
    return this.state.winner !== '';
  }

  /** Host step: keep the ring valid and run the clock. Returns true when the match just ended. */
  update(dt: number, ids: string[]): boolean {
    syncRoster(this.state, ids);
    return ids.length >= 2 ? stepWanted(this.state, dt) : false;
  }

  /** Host: a reported kill. */
  kill(killer: string, victim: string, how: KillHow, incognito: boolean, ids: string[]): { kind: KillKind; points: number } {
    return scoreKill(this.state, killer, victim, how, incognito, ids);
  }

  /** Client: take the host's state. */
  apply(raw: unknown): void {
    const w = parseWanted(raw);
    if (w) this.state = w;
  }

  /** Did my contract change since the last call? Returns the new target id (or null when unchanged). */
  newContract(me: string): string | null {
    const t = this.targetOf(me);
    if (this.state.round === this.seenRound && t === this.seenTarget) return null;
    this.seenRound = this.state.round;
    const changed = t !== this.seenTarget;
    this.seenTarget = t;
    return changed ? t : null;
  }

  ranking(): [string, number][] {
    return ranking(this.state);
  }
}

/**
 * Co-op fort raids (Phase 10, X10). Beside the war horn outside every fort
 * still held against you stands a planning table with a map of the fort.
 * Everyone in the party (up to four) votes on the plan there:
 *
 * - **Silent:** you go in at the change of the watch. The garrison is slower
 *   to notice you, and a fort taken before anyone rings the bell pays double.
 *   If the bell rings anyway, the plan is blown and you fight it out.
 * - **Loud:** a powder charge blows the gate at the signal and the bell rings
 *   at once, but the road behind the fort is cut (no reinforcements) and the
 *   party fights with its blood up. Take the fort fast for half again.
 *
 * The majority decides (a tie goes silent). Once every player has voted the
 * table counts down and the raid begins. Pure rules shared by the game and tests.
 */
export type Plan = 'silent' | 'loud';

export const RAIDPLAN = {
  /** Stand within this of the table to vote (m); the table stands this far to the side of the war horn. */
  reach: 3,
  side: 4.5,
  /** Seconds between the last vote and the raid beginning. */
  countdown: 5,
  max: 4,
  silent: {
    /** How quickly the garrison notices you while the plan holds. */
    watch: 0.6,
    /** Reward multiplier if the bell never rings. */
    pay: 2,
  },
  loud: {
    /** Your damage while the raid is on. */
    damage: 1.15,
    /** Take the fort within this many seconds for the bonus. */
    within: 180,
    pay: 1.5,
  },
} as const;

/** The plan the votes choose: the majority, a tie going silent. */
export function tally(votes: Plan[]): { plan: Plan; loud: number; silent: number } {
  const loud = votes.filter((v) => v === 'loud').length;
  const silent = votes.length - loud;
  return { plan: loud > silent ? 'loud' : 'silent', loud, silent };
}

/** Has everyone voted? `players` counts the whole party. */
export function allVoted(votes: number, players: number): boolean {
  return players > 0 && votes >= Math.min(players, RAIDPLAN.max);
}

/** How much a taken fort's reward is multiplied by, for the plan and how it went. */
export function planPay(plan: Plan, bellRang: boolean, seconds: number): number {
  if (plan === 'silent') return bellRang ? 1 : RAIDPLAN.silent.pay;
  return seconds <= RAIDPLAN.loud.within ? RAIDPLAN.loud.pay : 1;
}

export function isPlan(v: unknown): v is Plan {
  return v === 'silent' || v === 'loud';
}

/** Text the planning table shows (translated with the content). */
export const RAIDPLAN_TEXT = [
  'Silent', 'Loud', 'Plan the raid', 'Vote', 'waiting for', 'The raid begins in', 'The raid begins!',
  'Silent plan: in at the change of the watch — take the fort before the bell rings for double the reward',
  'Loud plan: the gate is blown, the road behind is cut — take the fort fast for half again',
  'The plan is blown — fight it out!', 'The plan held', 'Taken fast', 'Raid bonus',
] as const;
